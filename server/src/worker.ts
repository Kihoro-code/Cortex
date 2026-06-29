/**
 * Worker — wraps a single agent invocation with isolated state, lifecycle tracking,
 * and progress reporting back to the coordinator.
 */

import { buildGraph } from "./agent.js";
import { getAgent } from "./agent-registry.js";

export type WorkerStatus = "pending" | "running" | "completed" | "failed" | "stopped";

export interface WorkerState {
  workerId: string;
  agentId: string;
  taskId: string;        // The parent task this worker belongs to
  description: string;   // Human-readable description of what this worker is doing
  status: WorkerStatus;
  startTime: number;
  endTime?: number;
  tokens: number;
  toolCallCount: number;
  result?: string;       // Final output text from the worker
  error?: string;
}

export type WorkerProgressCallback = (workerId: string, message: string, data?: unknown) => void;
export type WorkerCompleteCallback = (state: WorkerState) => void;

export interface WorkerOptions {
  workerId: string;
  agentId: string;
  taskId: string;
  description: string;
  prompt: string;
  onProgress?: WorkerProgressCallback;
  onComplete?: WorkerCompleteCallback;
}

export class Worker {
  public readonly state: WorkerState;
  private abortController: AbortController;
  private options: WorkerOptions;

  constructor(options: WorkerOptions) {
    this.options = options;
    this.abortController = new AbortController();
    this.state = {
      workerId: options.workerId,
      agentId: options.agentId,
      taskId: options.taskId,
      description: options.description,
      status: "pending",
      startTime: Date.now(),
      tokens: 0,
      toolCallCount: 0,
    };
  }

  /** Start the worker's agent graph asynchronously. Returns the populated WorkerState. */
  async run(): Promise<WorkerState> {
    const agent = getAgent(this.options.agentId);
    if (!agent) {
      this.state.status = "failed";
      this.state.error = `Agent '${this.options.agentId}' not found in registry`;
      this.state.endTime = Date.now();
      this.options.onComplete?.(this.state);
      return this.state;
    }

    this.state.status = "running";
    this.options.onProgress?.(
      this.state.workerId,
      `[${agent.displayName}] Starting — ${this.options.description}`
    );

    try {
      const graph = buildGraph();

      const stream = await graph.stream(
        { messages: [this.options.prompt], toolCalls: [], tokens: 0 },
        {
          configurable: { thread_id: `worker-${this.state.workerId}` },
          signal: this.abortController.signal,
        }
      );

      const resultMessages: string[] = [];

      for await (const chunk of stream) {
        if (this.abortController.signal.aborted) break;

        for (const [nodeName, nodeData] of Object.entries(chunk as Record<string, any>)) {
          if (!nodeData) continue;

          // Accumulate tokens
          if (nodeData.tokens) this.state.tokens += nodeData.tokens;

          // Accumulate tool call count
          if (nodeData.toolCalls?.length) {
            this.state.toolCallCount += nodeData.toolCalls.length;
          }

          // Forward progress messages
          if (Array.isArray(nodeData.messages)) {
            for (const msg of nodeData.messages) {
              resultMessages.push(msg);
              this.options.onProgress?.(this.state.workerId, msg, { node: nodeName });
            }
          }

          // Forward tool call events
          if (Array.isArray(nodeData.toolCalls)) {
            for (const tc of nodeData.toolCalls) {
              this.options.onProgress?.(
                this.state.workerId,
                `[tool:${tc.name}] ${tc.status}`,
                { toolCall: tc }
              );
            }
          }
        }
      }

      // Extract final text result (last non-system message)
      this.state.result = resultMessages
        .filter((m) => !m.startsWith("[") || m.includes("] "))
        .pop() ?? "";

      this.state.status = "completed";
    } catch (err: any) {
      if (err.name === "AbortError" || err.message === "AbortError") {
        this.state.status = "stopped";
        this.state.error = "Worker was stopped by request";
      } else {
        this.state.status = "failed";
        this.state.error = String(err);
      }
    } finally {
      this.state.endTime = Date.now();
      this.options.onComplete?.(this.state);
    }

    return this.state;
  }

  /** Stop this worker mid-execution. */
  stop() {
    if (this.state.status === "running" || this.state.status === "pending") {
      this.abortController.abort();
      this.state.status = "stopped";
    }
  }

  get duration(): number {
    return (this.state.endTime ?? Date.now()) - this.state.startTime;
  }
}
