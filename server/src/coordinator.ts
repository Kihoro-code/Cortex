/**
 * Coordinator — orchestrates parallel worker agents.
 *
 * The coordinator receives a high-level task, uses the Planner agent to
 * decompose it into sub-tasks, fans those out as concurrent Worker instances,
 * monitors their progress, and synthesizes a final response.
 *
 * Inspired by orchestration-layer/07-orchestration-core/coordinatorMode.ts
 */

import { nanoid } from "nanoid";
import { getLLM } from "./agent.js";
import { listAgents } from "./agent-registry.js";
import { Worker, WorkerState, WorkerProgressCallback } from "./worker.js";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { getConfig } from "./index.js";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CoordinatorTask {
  id: string;
  description: string;
  agentId: string;
  prompt: string;
}

export interface CoordinatorResult {
  taskId: string;
  workers: WorkerState[];
  synthesis: string;
  totalTokens: number;
  totalDuration: number;
}

export type CoordinatorEventType =
  | "coordinator:started"
  | "coordinator:plan"
  | "coordinator:worker_spawned"
  | "coordinator:worker_progress"
  | "coordinator:worker_complete"
  | "coordinator:synthesizing"
  | "coordinator:done"
  | "coordinator:error";

export interface CoordinatorEvent {
  type: CoordinatorEventType;
  taskId: string;
  workerId?: string;
  agentId?: string;
  message: string;
  data?: unknown;
  timestamp: number;
}

export type CoordinatorEventCallback = (event: CoordinatorEvent) => void;

// ─── Coordinator ──────────────────────────────────────────────────────────────

export class Coordinator {
  private taskId: string;
  private workers = new Map<string, Worker>();
  private emit: CoordinatorEventCallback;
  private maxWorkers: number;

  constructor(taskId: string, onEvent: CoordinatorEventCallback) {
    this.taskId = taskId;
    this.emit = onEvent;
    this.maxWorkers = parseInt(getConfig("maxWorkers") ?? "5") || 5;
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Run the full coordinator pipeline:
   * 1. Decompose the prompt into sub-tasks (via LLM)
   * 2. Fan out workers concurrently (up to maxWorkers)
   * 3. Synthesize results
   */
  async run(userPrompt: string): Promise<CoordinatorResult> {
    const start = Date.now();

    this.emit({
      type: "coordinator:started",
      taskId: this.taskId,
      message: "Coordinator started — decomposing task...",
      timestamp: Date.now(),
    });

    // Step 1: Decompose
    let tasks: CoordinatorTask[];
    try {
      tasks = await this.decompose(userPrompt);
    } catch (err: any) {
      // If decomposition fails, fall back to a single-agent run
      console.warn("[Coordinator] Decomposition failed, falling back to single agent:", err);
      tasks = [
        {
          id: nanoid(8),
          description: userPrompt,
          agentId: "coder",
          prompt: userPrompt,
        },
      ];
    }

    this.emit({
      type: "coordinator:plan",
      taskId: this.taskId,
      message: `Plan: ${tasks.length} worker(s) — ${tasks.map((t) => `${t.agentId}(${t.description.slice(0, 40)})`).join(", ")}`,
      data: { tasks },
      timestamp: Date.now(),
    });

    // Step 2: Fan out workers (respect maxWorkers limit)
    const workerStates = await this.runWorkerBatch(tasks);

    // Step 3: Synthesize
    this.emit({
      type: "coordinator:synthesizing",
      taskId: this.taskId,
      message: "Synthesizing worker results...",
      timestamp: Date.now(),
    });

    const synthesis = await this.synthesize(userPrompt, workerStates);
    const totalTokens = workerStates.reduce((s, w) => s + w.tokens, 0);
    const totalDuration = Date.now() - start;

    this.emit({
      type: "coordinator:done",
      taskId: this.taskId,
      message: synthesis,
      data: { workerStates, totalTokens, totalDuration },
      timestamp: Date.now(),
    });

    return { taskId: this.taskId, workers: workerStates, synthesis, totalTokens, totalDuration };
  }

  /** Spawn a single worker for a specific sub-task. */
  spawnWorker(agentId: string, prompt: string, description: string): Worker {
    const workerId = nanoid(8);
    const progressCb: WorkerProgressCallback = (wId, message, data) => {
      this.emit({
        type: "coordinator:worker_progress",
        taskId: this.taskId,
        workerId: wId,
        agentId,
        message,
        data,
        timestamp: Date.now(),
      });
    };

    const worker = new Worker({
      workerId,
      agentId,
      taskId: this.taskId,
      description,
      prompt,
      onProgress: progressCb,
      onComplete: (state) => {
        this.emit({
          type: "coordinator:worker_complete",
          taskId: this.taskId,
          workerId: state.workerId,
          agentId: state.agentId,
          message: state.status === "completed"
            ? `Worker completed — ${state.result?.slice(0, 100)}`
            : `Worker ${state.status}: ${state.error ?? ""}`,
          data: { state },
          timestamp: Date.now(),
        });
      },
    });

    this.workers.set(workerId, worker);
    this.emit({
      type: "coordinator:worker_spawned",
      taskId: this.taskId,
      workerId,
      agentId,
      message: `Worker spawned — agent:${agentId} — ${description}`,
      timestamp: Date.now(),
    });

    return worker;
  }

  /** Stop a specific worker by ID. */
  stopWorker(workerId: string): boolean {
    const worker = this.workers.get(workerId);
    if (!worker) return false;
    worker.stop();
    return true;
  }

  /** Stop all active workers. */
  stopAll() {
    for (const worker of this.workers.values()) {
      worker.stop();
    }
  }

  /** List all worker states. */
  getWorkers(): WorkerState[] {
    return [...this.workers.values()].map((w) => w.state);
  }

  // ─── Private ───────────────────────────────────────────────────────────────

  /** Ask the LLM to decompose the user prompt into discrete sub-tasks with agent assignments. */
  private async decompose(userPrompt: string): Promise<CoordinatorTask[]> {
    const llm = await getLLM();
    const agents = listAgents();

    const agentMenu = agents
      .map((a) => `- "${a.id}": ${a.description}`)
      .join("\n");

    const systemPrompt = `You are a task coordinator for an AI orchestration system.
Given a user request, break it into concrete, independent sub-tasks that can run in parallel.
For each sub-task, assign the most appropriate agent from the list below.

Available agents:
${agentMenu}

Rules:
- Decompose ONLY when sub-tasks are genuinely independent (can run in parallel without blocking each other).
- If the task is simple and self-contained, return a single sub-task.
- Maximum ${this.maxWorkers} sub-tasks.
- Each sub-task's "prompt" must be fully self-contained (the worker can't see the other tasks).
- Output ONLY a JSON array, no markdown wrappers.

Output format:
[
  { "description": "Brief description (≤60 chars)", "agentId": "agent-id", "prompt": "Full standalone prompt for this sub-task" },
  ...
]`;

    const response = await llm.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(userPrompt),
    ]);

    const text = typeof response.content === "string" ? response.content : "";
    const match = text.match(/\[[\s\S]*\]/);
    if (!match) throw new Error(`No JSON array found in decomposition response: ${text}`);

    const raw: Array<{ description: string; agentId: string; prompt: string }> =
      JSON.parse(match[0]);

    // Validate and fill IDs
    const validAgentIds = new Set(agents.map((a) => a.id));
    return raw
      .slice(0, this.maxWorkers)
      .map((t) => ({
        id: nanoid(8),
        description: t.description ?? "Unnamed task",
        agentId: validAgentIds.has(t.agentId) ? t.agentId : "coder",
        prompt: t.prompt ?? userPrompt,
      }));
  }

  /** Run a batch of tasks, respecting the maxWorkers concurrency limit. */
  private async runWorkerBatch(tasks: CoordinatorTask[]): Promise<WorkerState[]> {
    const results: WorkerState[] = [];

    // Process in chunks of maxWorkers
    for (let i = 0; i < tasks.length; i += this.maxWorkers) {
      const batch = tasks.slice(i, i + this.maxWorkers);
      const batchWorkers = batch.map((task) =>
        this.spawnWorker(task.agentId, task.prompt, task.description)
      );
      // Run batch concurrently
      const batchResults = await Promise.all(batchWorkers.map((w) => w.run()));
      results.push(...batchResults);
    }

    return results;
  }

  /** Synthesize all worker results into a coherent final response. */
  private async synthesize(
    originalPrompt: string,
    workerStates: WorkerState[]
  ): Promise<string> {
    // If only one worker, just return its result directly
    if (workerStates.length === 1 && workerStates[0]?.result) {
      return workerStates[0].result;
    }

    const workersCompleted = workerStates.filter((w) => w.status === "completed");
    if (workersCompleted.length === 0) {
      return "All workers failed to produce results.";
    }

    const llm = await getLLM();

    const workerSummaries = workersCompleted
      .map(
        (w, i) =>
          `--- Worker ${i + 1}: ${w.agentId} (${w.description}) ---\n${w.result ?? "(no output)"}`
      )
      .join("\n\n");

    const response = await llm.invoke([
      new SystemMessage(
        `You are the coordinator synthesizing results from multiple AI agents.
Given the original user request and the outputs from each worker agent, produce a single, coherent, well-structured response.

Rules:
- Integrate all relevant findings. Don't repeat the same information twice.
- Resolve any contradictions between workers, choosing the most specific/correct answer.
- Format your response using Markdown for readability.
- Be direct — this is the final answer the user sees.`
      ),
      new HumanMessage(
        `Original request:\n${originalPrompt}\n\nWorker outputs:\n${workerSummaries}`
      ),
    ]);

    return typeof response.content === "string"
      ? response.content
      : "Synthesis failed — see individual worker outputs.";
  }
}

// ─── Active coordinator registry ─────────────────────────────────────────────

// Maps taskId → Coordinator (for stop/status queries from HTTP/socket routes)
export const activeCoordinators = new Map<string, Coordinator>();
