import { PlanTask } from "./index.js";
import { getLLM } from "../agent.js";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";

interface ReviewResult {
  pass: boolean;
  issues: string[];
}

const reviewSchema = z.object({
  pass: z.boolean(),
  issues: z.array(z.string()),
});

// ─── Stage 1: Spec Compliance ──────────────────────────────────────────────────

export async function reviewSpecCompliance(
  task: PlanTask,
  output: string
): Promise<ReviewResult> {
  const llm = await getLLM("gemini-2.0-flash-lite");

  const systemPrompt = `You are Cortex's Compliance Reviewer. Compare the implementation output against the task specification.

Check if:
1. All acceptance criteria are met
2. The output addresses every requirement in the description
3. The implementation is complete (no placeholder or TODO stubs)

Respond with JSON: {"pass": true/false, "issues": ["issue description", ...]}`;

  try {
    const response = await llm.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(
        `Task: "${task.title}"\nDescription: ${task.description}\n\nOutput:\n${output.slice(0, 4000)}`
      ),
    ]);

    const raw = typeof response.content === "string" ? response.content : "";
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { pass: true, issues: [] };

    const parsed = JSON.parse(jsonMatch[0]);
    return {
      pass: parsed.pass ?? true,
      issues: parsed.issues ?? [],
    };
  } catch {
    return { pass: true, issues: [] };
  }
}

// ─── Stage 2: Code Quality ─────────────────────────────────────────────────────

export async function reviewCodeQuality(
  task: PlanTask,
  output: string
): Promise<ReviewResult> {
  const llm = await getLLM("gemini-2.0-flash-lite");

  const systemPrompt = `You are Cortex's Code Quality Reviewer. Evaluate the implementation for:

1. Code style and consistency
2. Error handling completeness
3. Security issues (injection, exposure)
4. Performance considerations
5. Testability

Respond with JSON: {"pass": true/false, "issues": ["issue description", ...]}`;

  try {
    const response = await llm.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(
        `Task: "${task.title}"\n\nOutput:\n${output.slice(0, 4000)}`
      ),
    ]);

    const raw = typeof response.content === "string" ? response.content : "";
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { pass: true, issues: [] };

    const parsed = JSON.parse(jsonMatch[0]);
    return {
      pass: parsed.pass ?? true,
      issues: parsed.issues ?? [],
    };
  } catch {
    return { pass: true, issues: [] };
  }
}
