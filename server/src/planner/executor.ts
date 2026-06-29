import { Plan, PlanTask, updateTaskStatus } from "./index.js";
import { executeAgent, getLLM } from "../agent.js";
import { reviewSpecCompliance, reviewCodeQuality } from "./reviewer.js";
import { getAgent } from "../agent-registry.js";

// ─── Execution callbacks (injected by index.ts for socket events) ──────────────

type PlanEventCallback = (event: string, data: unknown) => void;
let onEvent: PlanEventCallback = () => {};

export function setPlanEventCallback(cb: PlanEventCallback): void {
  onEvent = cb;
}

// ─── Execute Plan ──────────────────────────────────────────────────────────────

export async function executePlan(plan: Plan): Promise<Plan> {
  plan.status = "executing";
  onEvent("plan:started", { planId: plan.id });

  for (const task of plan.tasks) {
    // Update status
    updateTaskStatus(plan.id, task.id, "running");
    onEvent("plan:task_started", { planId: plan.id, task });

    try {
      const agentDef = getAgent(task.agentId ?? "coder");
      if (!agentDef) {
        throw new Error(`Agent ${task.agentId} not found`);
      }

      // Execute task with a fresh agent context
      const { messages, toolCalls, tokens } = await executeAgent(
        agentDef,
        `Task: ${task.title}\n\nDescription: ${task.description}\n\nImplement this task completely. Output only the final deliverable.`
      );

      const result = messages.join("\n");
      onEvent("plan:task_completed", { planId: plan.id, task: { ...task, result } });

      // Stage 1: Spec compliance review
      updateTaskStatus(plan.id, task.id, "review");
      const review1 = await reviewSpecCompliance(task, result);
      updateTaskStatus(plan.id, task.id, "review", result, review1.pass);

      if (!review1.pass) {
        onEvent("plan:review_result", {
          planId: plan.id,
          task,
          stage: 1,
          passed: false,
          issues: review1.issues,
        });
        updateTaskStatus(plan.id, task.id, "failed", result);
        continue;
      }

      // Stage 2: Code quality review
      const review2 = await reviewCodeQuality(task, result);
      updateTaskStatus(plan.id, task.id, "review", result, review1.pass, review2.pass);

      if (!review2.pass) {
        onEvent("plan:review_result", {
          planId: plan.id,
          task,
          stage: 2,
          passed: false,
          issues: review2.issues,
        });
        updateTaskStatus(plan.id, task.id, "failed", result);
        continue;
      }

      // Task passed both reviews
      updateTaskStatus(plan.id, task.id, "done", result, true, true);
      onEvent("plan:review_result", {
        planId: plan.id,
        task,
        stage: 2,
        passed: true,
        issues: [],
      });
    } catch (err: any) {
      updateTaskStatus(plan.id, task.id, "failed", `Error: ${err.message}`);
      onEvent("plan:task_failed", { planId: plan.id, task, error: err.message });
    }
  }

  // Determine final status
  const allDone = plan.tasks.every((t) => t.status === "done");
  plan.status = allDone ? "done" : "failed";

  onEvent("plan:completed", { planId: plan.id, status: plan.status });
  return plan;
}
