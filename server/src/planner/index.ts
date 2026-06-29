import { ModelRouter } from "../model-router.js";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface PlanTask {
  id: string;
  title: string;
  description: string;
  order: number;
  agentId?: string;
  status: "pending" | "running" | "review" | "done" | "failed";
  result?: string;
  reviewPass1?: boolean;
  reviewPass2?: boolean;
  reviewNotes?: string;
}

export interface Plan {
  id: string;
  sessionId?: string;
  prompt: string;
  status: "draft" | "approved" | "executing" | "done" | "failed";
  tasks: PlanTask[];
  createdAt: string;
}

// ─── In-memory store ───────────────────────────────────────────────────────────

const plans = new Map<string, Plan>();

// ─── Generate Plan ─────────────────────────────────────────────────────────────

export async function generatePlan(
  spec: string,
  context?: string
): Promise<Plan> {
  const llm = await ModelRouter.resolve({ maxCostTier: "cheap", requiresToolCalling: false });

  const systemPrompt = `You are Cortex's Planning Agent. Decompose the user's specification into 5-15 atomic, independently executable tasks.

Each task must include:
- title: A concise 3-8 word summary
- description: 2-3 sentences detailing what to implement
- agentId: One of [coder, tester, designer, researcher, writer, debugger, reviewer]
- acceptance_criteria: 1-2 specific verifiable criteria

Output a JSON array of task objects:
[{"title":"...","description":"...","agentId":"coder","acceptance_criteria":"..."}]

Focus on concrete implementation steps. Each task should produce a reviewable artifact (file, test, document).`;

  const response = await llm.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage(`Specification:\n${spec}\n${context ? `\nContext:\n${context}` : ""}`),
  ]);

  const raw = typeof response.content === "string" ? response.content : "";
  const jsonMatch = raw.match(/\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error("Failed to parse plan from LLM output");

  const rawTasks = JSON.parse(jsonMatch[0]);
  const planId = `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const tasks: PlanTask[] = rawTasks.map((t: any, i: number) => ({
    id: `task-${planId}-${i + 1}`,
    title: t.title ?? `Task ${i + 1}`,
    description: t.description ?? "",
    order: i + 1,
    agentId: t.agentId ?? "coder",
    status: "pending" as const,
  }));

  const plan: Plan = {
    id: planId,
    prompt: spec,
    status: "draft",
    tasks,
    createdAt: new Date().toISOString(),
  };

  plans.set(planId, plan);
  return plan;
}

// ─── Plan CRUD ─────────────────────────────────────────────────────────────────

export function getPlan(planId: string): Plan | undefined {
  return plans.get(planId);
}

export function listPlans(): Plan[] {
  return Array.from(plans.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function approvePlan(planId: string): Plan | null {
  const plan = plans.get(planId);
  if (!plan) return null;
  plan.status = "approved";
  return plan;
}

export function updateTaskStatus(
  planId: string,
  taskId: string,
  status: PlanTask["status"],
  result?: string,
  reviewPass1?: boolean,
  reviewPass2?: boolean
): PlanTask | null {
  const plan = plans.get(planId);
  if (!plan) return null;
  const task = plan.tasks.find((t) => t.id === taskId);
  if (!task) return null;
  task.status = status;
  if (result) task.result = result;
  if (reviewPass1 !== undefined) task.reviewPass1 = reviewPass1;
  if (reviewPass2 !== undefined) task.reviewPass2 = reviewPass2;
  return task;
}

export function deletePlan(planId: string): boolean {
  return plans.delete(planId);
}
