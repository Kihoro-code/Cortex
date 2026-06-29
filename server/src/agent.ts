import { StateGraph, Annotation } from "@langchain/langgraph";
import { getConfig, getActiveTools } from "./index.js";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatGroq } from "@langchain/groq";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";
import { HumanMessage, SystemMessage, ToolMessage, BaseMessage } from "@langchain/core/messages";
import { RunnableConfig } from "@langchain/core/runnables";
import { getAgent, listAgents, AgentDefinition } from "./agent-registry.js";
import { ModelRouter } from "./model-router.js";
import { permissionEngine, classifyToolAction, withPermission } from "./permissions.js";
import { fireEvent } from "./hooks.js";

/**
 * Thin wrapper kept for backwards-compat — coordinator/worker call this
 * for decompose/synthesize queries without an agent definition.
 * The model router will pick the best active provider automatically.
 */
export async function getLLM(modelOverride?: string) {
  return ModelRouter.resolve({ modelOverride });
}



// ─── Generic Agent Executor ───────────────────────────────────────────────────

/**
 * Extract reasoning/thinking content from an LLM response.
 * Digital Ocean/Minimax and some other models put thinking in additional_kwargs.
 */
function extractReasoning(response: any): string | null {
  const ak = response?.additional_kwargs;
  const rc = ak?.reasoning_content ?? response?.reasoning_content;
  if (typeof rc === "string" && rc.trim()) {
    console.log("[Cortex] extracted reasoning_content (" + rc.length + " chars)");
    return rc.trim();
  }
  if (rc === undefined) {
    console.log("[Cortex] reasoning_content absent from response — model did not produce thinking");
  }
  return null;
}

export async function executeAgent(
  agentDef: AgentDefinition,
  userPrompt: string,
  config?: RunnableConfig
) {
  // Live progress callback — if provided, emit each message as it happens
  const onProgress: ((msg: string) => void) | undefined =
    (config as any)?.configurable?.onProgress;
  // Use the model router to pick the best model for this agent's capabilities.
  // resolveWithFallback will skip 429-rate-limited candidates automatically.
  const impliedCaps = ModelRouter.agentToCapabilities(agentDef.id);
  const llm = await ModelRouter.resolveWithFallback({ requiredCapabilities: impliedCaps, modelOverride: agentDef.model });
  const allTools = await getActiveTools();
  const llmWithTools = allTools.length > 0 ? llm.bindTools(allTools) : llm;

  const messages: BaseMessage[] = [
    new SystemMessage(agentDef.systemPrompt),
    new HumanMessage(userPrompt),
  ];

  const executedTools: Array<{
    name: string;
    input: unknown;
    output: string;
    duration: number;
    status: string;
  }> = [];
  const chatMessages: string[] = [];
  let totalTokens = 0;

  const role = agentDef.displayName;
  const emit = (msg: string) => {
    chatMessages.push(msg);
    onProgress?.(msg);
  };
  emit(`[${role}] Thinking...`);

  // — Hook: before:agent_start
  fireEvent('before:agent_start', { agentId: agentDef.id });

  let response = await llmWithTools.invoke(messages, { signal: config?.signal });
  if (response.usage_metadata?.total_tokens) {
    totalTokens += response.usage_metadata.total_tokens;
  }

  // If the model responded with text only (no tool calls), nudge it to use tools.
  // Minimax M2.5 sometimes forgets it has tools available.
  if (!response.tool_calls || response.tool_calls.length === 0) {
    // Emit and store the text-only response as a progress message
    if (typeof response.content === "string" && response.content.trim()) {
      emit(`[${role}] ${response.content}`);
    }
    messages.push(response);
    messages.push(new HumanMessage(
      "You have filesystem tools available: read_file, write_file, edit_file, list_directory, search_files. " +
      "Use them NOW to complete the task. Do NOT output code in chat text — use write_file to create real files. " +
      "Do not ask for permission — just start building."
    ));
    response = await llmWithTools.invoke(messages, { signal: config?.signal });
    if (response.usage_metadata?.total_tokens) {
      totalTokens += response.usage_metadata.total_tokens;
    }
  }

  // Emit reasoning/thinking content if the model provides it
  const reasoning0 = extractReasoning(response);
  if (reasoning0) emit(`[thinking] ${reasoning0}`);
  messages.push(response);

  // Tool-call loop — capped at the agent's maxIterations
  let iterations = 0;
  const maxIter = agentDef.maxIterations ?? 10;

  while (response.tool_calls && response.tool_calls.length > 0 && iterations < maxIter) {
    iterations++;
    emit(`[${role}] Executing ${response.tool_calls.length} tool(s)...`);

    for (const tc of response.tool_calls) {
      const startTime = Date.now();
      let output = "";
      let status = "completed";

      // Emit tool call start in real-time (truncate args for display)
      const argsPreview = JSON.stringify(tc.args).slice(0, 100);
      emit(`[${role}] Tool: ${tc.name} ${argsPreview}`);

      // — Hook: before:tool_call
      fireEvent('before:tool_call', { agentId: agentDef.id, toolName: tc.name, data: tc.args });

      try {
        const tool = allTools.find((t) => t.name === tc.name);
        if (tool) {
          // — Permission check (auto-allow reads, prompt writes)
          const action = classifyToolAction(tc.name);
          const target = (tc.args as any)?.path ?? (tc.args as any)?.command ?? tc.name;

          output = await withPermission(
            { action, tool: tc.name, target, agentId: agentDef.id },
            () => (tool as any).invoke(tc.args)
          );
        } else {
          output = `Error: Tool ${tc.name} not found.`;
          status = "error";
        }
      } catch (err) {
        output = `Error: ${err}`;
        status = "error";
      }

      const duration = Date.now() - startTime;

      // — Hook: after:tool_call
      fireEvent('after:tool_call', {
        agentId: agentDef.id,
        toolName: tc.name,
        data: { output: output.slice(0, 200), status, duration },
      });

      executedTools.push({
        name: tc.name,
        input: tc.args,
        output: typeof output === "string" ? output : JSON.stringify(output),
        duration,
        status,
      });

      messages.push(
        new ToolMessage({ tool_call_id: tc.id!, content: output, name: tc.name })
      );
    }

    // Short delay to avoid hitting rate limits (429)
    await sleep(2000, config?.signal);
    response = await llmWithTools.invoke(messages, { signal: config?.signal });
    if (response.usage_metadata?.total_tokens) {
      totalTokens += response.usage_metadata.total_tokens;
    }
    const reasoningN = extractReasoning(response);
    if (reasoningN) emit(`[thinking] ${reasoningN}`);
    messages.push(response);
  }

  if (typeof response.content === "string" && response.content.trim()) {
    emit(`[${role}] ${response.content}`);
  }

  // — Hook: after:agent_complete
  fireEvent('after:agent_complete', { agentId: agentDef.id, data: { tokens: totalTokens } });

  return { messages: chatMessages, toolCalls: executedTools, tokens: totalTokens };
}

// ─── Graph State ──────────────────────────────────────────────────────────────

export const GraphState = Annotation.Root({
  messages: Annotation<string[]>({
    reducer: (x, y) => x.concat(y),
  }),
  activeAgent: Annotation<string>(),
  status: Annotation<string>(),
  toolCalls: Annotation<
    Array<{ name: string; input: Record<string, unknown>; output: string; duration: number; status: string }>
  >({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  tokens: Annotation<number>({
    reducer: (x, y) => x + y,
    default: () => 0,
  }),
});

// ─── Router Node ──────────────────────────────────────────────────────────────

const routerNode = async (state: typeof GraphState.State, config?: RunnableConfig) => {
  const lastMessage = state.messages[state.messages.length - 1] ?? "";
  const prompt = typeof lastMessage === "string" ? lastMessage : "";

  // Build conversation context from previous messages (exclude the current prompt)
  const previousMessages = state.messages.slice(0, -1);
  const conversationContext = previousMessages.length > 0
    ? `\n\n<conversation_history>\n${previousMessages.slice(-6).join("\n")}\n</conversation_history>`
    : "";

  const llm = await getLLM();

  // Build routing options from the live agent registry,
  // excluding special-purpose agents (clarifier, probe) that run inside other flows
  const allAgents = listAgents();
  const routeableAgents = allAgents.filter(
    (a) => a.id !== "clarifier" && a.id !== "probe"
  );
  const agentList = routeableAgents;
  const agentIds = agentList.map((a) => a.id);
  const agentDescriptions = agentList
    .map((a) => `- '${a.id}': ${a.description}`)
    .join("\n");

  let result: { target: string; reasoning: string };
  let tokens = 0;

  try {
    const rawResult = await llm.invoke(
      [
        new SystemMessage(
          `You are Cortex's central routing agent. Analyze the user's input and select the most appropriate agent.\n\nAvailable agents:\n${agentDescriptions}\n\nOutput a single JSON object with this EXACT schema:\n{"target": "<agent_id>", "reasoning": "<brief explanation>"}\n\nDo NOT wrap the JSON in markdown code blocks. Do NOT add any text before or after the JSON. If unsure, default target to 'coder'.${conversationContext}`
        ),
        new HumanMessage(prompt),
      ],
      { signal: config?.signal }
    );

    if (rawResult.usage_metadata?.total_tokens) {
      tokens = rawResult.usage_metadata.total_tokens;
    }

    const text = typeof rawResult.content === "string" ? rawResult.content : "";

    // Multi-strategy JSON extraction
    let jsonStr: string | null = null;

    // Strategy 1: Strip markdown code fences then regex for JSON object
    const stripped = text.replace(/```(?:json)?\s*/g, "").replace(/```/g, "").trim();
    const match = stripped.match(/\{(?:[^{}]|(?:\{[^{}]*\}))*\}/s);
    if (match) jsonStr = match[0];

    // Strategy 2: Try to find any JSON-like structure in the raw text
    if (!jsonStr) {
      const altMatch = text.match(/\{[\s\S]*\}/);
      if (altMatch) jsonStr = altMatch[0];
    }

    // Strategy 3: Keyword fallback
    if (!jsonStr) {
      const lower = text.toLowerCase();
      if (lower.includes("planner")) {
        result = { target: "planner", reasoning: "Keyword match on 'planner'" };
      } else if (lower.includes("researcher")) {
        result = { target: "researcher", reasoning: "Keyword match on 'researcher'" };
      } else if (lower.includes("writer")) {
        result = { target: "writer", reasoning: "Keyword match on 'writer'" };
      } else {
        throw new Error(`No JSON or keywords found in: ${text.slice(0, 200)}`);
      }
    } else {
      result = JSON.parse(jsonStr);

      // Validate target is a known agent
      if (!agentIds.includes(result.target)) {
        console.warn(`[Router] Unknown target '${result.target}', defaulting to 'coder'`);
        result.target = "coder";
      }
    }
  } catch (err: any) {
    if (err.name === "AbortError" || err.message === "AbortError") throw err;
    console.error("[Router] Parse error, defaulting to coder:", err);
    result = { target: "coder", reasoning: "Failed to parse router output, defaulting to coder." };
  }

  return {
    activeAgent: result.target,
    status: "routing_complete",
    messages: [`[router] ${result.reasoning} → ${result.target}`],
    toolCalls: [
      {
        name: "route_decision",
        input: { prompt: prompt.slice(0, 100) },
        output: result.target,
        duration: 12,
        status: "completed",
      },
    ],
    tokens,
  };
};

// ─── Generic Agent Node Factory ───────────────────────────────────────────────

function makeAgentNode(agentId: string) {
  return async (state: typeof GraphState.State, config?: RunnableConfig) => {
    const agentDef = getAgent(agentId);

    if (!agentDef) {
      return {
        activeAgent: "__end__",
        status: "error",
        messages: [`[error] Agent '${agentId}' not found in registry.`],
        toolCalls: [],
        tokens: 0,
      };
    }

    // Build the full user prompt with conversation context
    const allUserMessages = state.messages.filter(
      (m) => typeof m === "string" && !m.startsWith("[")
    );
    const lastUserMsg = allUserMessages[allUserMessages.length - 1] ?? "unknown task";
    const previousContext = allUserMessages.slice(0, -1);
    const contextualPrompt = previousContext.length > 0
      ? `Previous conversation:\n${previousContext.slice(-5).join("\n")}\n\nCurrent request: ${lastUserMsg}`
      : lastUserMsg;

    const { messages, toolCalls, tokens } = await executeAgent(agentDef, contextualPrompt, config);
    return { activeAgent: "__end__", status: "done", messages, toolCalls, tokens };
  };
}

// ─── Routing Logic ────────────────────────────────────────────────────────────

const shouldContinue = (state: typeof GraphState.State) => {
  if (state.activeAgent === "__end__" || state.activeAgent === "none") {
    return "__end__";
  }
  // If router picked an agent not in the graph, default to coder
  if (!state.activeAgent || state.activeAgent === "clarifier" || state.activeAgent === "probe") {
    return "coder";
  }
  return state.activeAgent;
};

// ─── Graph Builder ────────────────────────────────────────────────────────────

/**
 * Builds the LangGraph workflow dynamically from the live agent registry.
 * Must be called AFTER initAgentRegistry() has populated the registry.
 */
export const buildGraph = () => {
  const agents = listAgents();
  // Exclude special-purpose agents that only run inside other flows
  const agentIds = agents
    .map((a) => a.id)
    .filter((id) => id !== "clarifier" && id !== "probe");

  const workflow = new StateGraph(GraphState).addNode("router", routerNode);

  // Dynamically add one node per registered agent
  for (const agentId of agentIds) {
    workflow.addNode(agentId, makeAgentNode(agentId));
  }

  // Entry point → router
  workflow.addEdge("__start__", "router");

  // Build conditional edges map: { agentId: agentId, ... }
  const edgeMap: Record<string, string> = { __end__: "__end__" };
  for (const agentId of agentIds) {
    edgeMap[agentId] = agentId;
  }

  workflow.addConditionalEdges("router", shouldContinue, edgeMap);

  // All agent nodes terminate the graph
  for (const agentId of agentIds) {
    workflow.addEdge(agentId, "__end__");
  }

  return workflow.compile();
};

// ─── Utility ──────────────────────────────────────────────────────────────────

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("AbortError"));
    const timer = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new Error("AbortError"));
      });
    }
  });
}
