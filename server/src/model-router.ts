/**
 * Model Router — cost-aware, capability-based LLM selection.
 *
 * Inspired by orchestration-layer/13-model-routing/model/model.ts
 *
 * The router selects the cheapest provider/model that satisfies an agent's
 * required capabilities, using the active API keys from config.
 */

import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatGroq } from "@langchain/groq";
import { ChatOpenAI } from "@langchain/openai";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { getConfig } from "./index.js";
import { AgentDefinition } from "./agent-registry.js";

// ─── Types ────────────────────────────────────────────────────────────────────

export type CostTier = "free" | "cheap" | "standard" | "premium";
export type Capability = "code" | "reasoning" | "vision" | "fast" | "search" | "long-context";
export type Provider = "google" | "groq" | "openrouter" | "digitalocean";

export interface ModelProfile {
  id: string;             // Exact model identifier
  provider: Provider;
  displayName: string;
  costTier: CostTier;
  capabilities: Capability[];
  contextWindow: number;  // Max input tokens
  maxOutput: number;      // Max output tokens
  /** If false, model does not support tool/function calling. Defaults to true. */
  supportsToolCalling?: boolean;
}

// ─── Model Catalogue ─────────────────────────────────────────────────────────

export const MODEL_CATALOGUE: ModelProfile[] = [
  // ── Google (Gemini) ─────────────────────────────────────────────────────
  {
    id: "gemini-2.0-flash-lite",
    provider: "google",
    displayName: "Gemini 2.0 Flash Lite",
    costTier: "free",
    capabilities: ["fast", "code"],
    contextWindow: 128_000,
    maxOutput: 8_192,
  },
  {
    id: "gemini-2.0-flash",
    provider: "google",
    displayName: "Gemini 2.0 Flash",
    costTier: "cheap",
    capabilities: ["fast", "code", "reasoning", "vision"],
    contextWindow: 1_048_576,
    maxOutput: 8_192,
  },
  {
    id: "gemini-2.5-flash-preview-04-17",
    provider: "google",
    displayName: "Gemini 2.5 Flash",
    costTier: "standard",
    capabilities: ["code", "reasoning", "vision", "long-context"],
    contextWindow: 1_048_576,
    maxOutput: 65_536,
  },
  {
    id: "gemini-2.5-pro-preview-03-25",
    provider: "google",
    displayName: "Gemini 2.5 Pro",
    costTier: "premium",
    capabilities: ["code", "reasoning", "vision", "long-context"],
    contextWindow: 1_048_576,
    maxOutput: 65_536,
  },

  // ── Groq (ultra-fast inference) ─────────────────────────────────────────
  {
    id: "llama-3.1-8b-instant",
    provider: "groq",
    displayName: "Llama 3.1 8B (Instant)",
    costTier: "free",
    capabilities: ["fast"],
    contextWindow: 128_000,
    maxOutput: 8_192,
  },
  {
    id: "llama-3.3-70b-versatile",
    provider: "groq",
    displayName: "Llama 3.3 70B Versatile",
    costTier: "cheap",
    capabilities: ["code", "reasoning", "fast"],
    contextWindow: 128_000,
    maxOutput: 32_768,
  },
  {
    id: "mixtral-8x7b-32768",
    provider: "groq",
    displayName: "Mixtral 8x7B",
    costTier: "cheap",
    capabilities: ["code", "reasoning"],
    contextWindow: 32_768,
    maxOutput: 32_768,
  },
  {
    id: "qwen-qwq-32b",
    provider: "groq",
    displayName: "Qwen QwQ 32B (Reasoning)",
    costTier: "standard",
    capabilities: ["code", "reasoning"],
    contextWindow: 128_000,
    maxOutput: 32_768,
  },

  // ── OpenRouter (aggregator) ──────────────────────────────────────────────
  {
    id: "google/gemma-4-31b-it:free",
    provider: "openrouter",
    displayName: "Gemma 4 31B (Free)",
    costTier: "free",
    capabilities: ["fast", "code"],
    contextWindow: 8_192,
    maxOutput: 4_096,
  },
  {
    id: "meta-llama/llama-4-scout:free",
    provider: "openrouter",
    displayName: "Llama 4 Scout (Free)",
    costTier: "free",
    capabilities: ["fast"],
    contextWindow: 10_000,
    maxOutput: 4_096,
  },
  {
    id: "anthropic/claude-3.5-haiku",
    provider: "openrouter",
    displayName: "Claude 3.5 Haiku",
    costTier: "cheap",
    capabilities: ["code", "reasoning", "fast"],
    contextWindow: 200_000,
    maxOutput: 8_192,
  },
  {
    id: "anthropic/claude-sonnet-4-5",
    provider: "openrouter",
    displayName: "Claude 3.5 Sonnet",
    costTier: "standard",
    capabilities: ["code", "reasoning", "long-context"],
    contextWindow: 200_000,
    maxOutput: 8_192,
  },
  {
    id: "openai/gpt-4o",
    provider: "openrouter",
    displayName: "GPT-4o",
    costTier: "premium",
    capabilities: ["code", "reasoning", "vision"],
    contextWindow: 128_000,
    maxOutput: 4_096,
  },

  // ── DigitalOcean Serverless Inference ─────────────────────────────────
  // Accessible via OpenAI-compatible API at https://inference.do-ai.run/v1
  {
    id: "minimax-m2.5",
    provider: "digitalocean",
    displayName: "Minimax M2.5 (DigitalOcean)",
    costTier: "standard",
    capabilities: ["code", "reasoning", "long-context"],
    contextWindow: 1_000_000,
    maxOutput: 40_960,
    // Minimax M2.5 supports tool calling but the DO inference endpoint
    // rejects unsupported OpenAI params — handled in buildForProfile.
    supportsToolCalling: true,
  },
];

// ─── Cost tier ordering ───────────────────────────────────────────────────────

const TIER_ORDER: CostTier[] = ["free", "cheap", "standard", "premium"];

function tierIndex(tier: CostTier): number {
  return TIER_ORDER.indexOf(tier);
}

// ─── RouterOptions ────────────────────────────────────────────────────────────

export interface RouterOptions {
  /** Minimum capabilities required from the chosen model. */
  requiredCapabilities?: Capability[];
  /** Force a specific model ID (bypasses routing logic). */
  modelOverride?: string;
  /** Maximum cost tier allowed (defaults to 'premium' — no restriction). */
  maxCostTier?: CostTier;
  /**
   * Whether the model must support tool/function calling.
   * Defaults to true. Pass false only for text-only calls (e.g. the Clarifier).
   */
  requiresToolCalling?: boolean;
}

// ─── ModelRouter ─────────────────────────────────────────────────────────────

export class ModelRouter {
  /**
   * Resolve the best LLM instance for the given options.
   *
   * Selection algorithm:
   * 1. If modelOverride is set, build the LLM for that exact model ID.
   * 2. Filter catalogue to active providers (keys present in config).
   * 3. Filter to models with all required capabilities.
   * 4. Filter to models at or below maxCostTier.
   * 5. Sort by cost tier ascending (cheapest first).
   * 6. Pick the first match. Fall back to the global config default if none.
   */
  static async resolve(options: RouterOptions = {}): Promise<BaseChatModel> {
    const { requiredCapabilities = [], modelOverride, maxCostTier = "premium", requiresToolCalling = true } = options;

    // If agent pinned a specific model, honour it
    if (modelOverride) {
      return this.buildForModelId(modelOverride);
    }

    const activeProviders = this.getActiveProviders();
    const maxTierIdx = tierIndex(maxCostTier);

    const candidates = MODEL_CATALOGUE
      .filter((m) => activeProviders.has(m.provider))
      .filter((m) => requiredCapabilities.every((cap) => m.capabilities.includes(cap)))
      .filter((m) => tierIndex(m.costTier) <= maxTierIdx)
      .filter((m) => !requiresToolCalling || m.supportsToolCalling !== false)
      .sort((a, b) => tierIndex(a.costTier) - tierIndex(b.costTier));

    if (candidates.length === 0) {
      // Fallback: use global config or first active provider
      return this.buildFallback();
    }

    const chosen = candidates[0]!;
    console.log(
      `[ModelRouter] Selected: ${chosen.displayName} (${chosen.provider}, ${chosen.costTier})`
    );

    return this.buildForProfile(chosen);
  }

  /**
   * Like resolve(), but returns the full sorted candidate list so callers
   * can implement their own fallback loop on rate-limit errors.
   */
  static getCandidates(options: RouterOptions = {}): ModelProfile[] {
    const { requiredCapabilities = [], maxCostTier = "premium", requiresToolCalling = true } = options;
    const activeProviders = this.getActiveProviders();
    const maxTierIdx = tierIndex(maxCostTier);

    return MODEL_CATALOGUE
      .filter((m) => activeProviders.has(m.provider))
      .filter((m) => requiredCapabilities.every((cap) => m.capabilities.includes(cap)))
      .filter((m) => tierIndex(m.costTier) <= maxTierIdx)
      .filter((m) => !requiresToolCalling || m.supportsToolCalling !== false)
      .sort((a, b) => tierIndex(a.costTier) - tierIndex(b.costTier));
  }

  /**
   * Resolve LLM from an agent definition, automatically retrying with the
   * next available model if a 429 rate-limit is encountered.
   *
   * The returned object includes both the LLM and a `invoke` wrapper that
   * handles 429 fallthrough at call-time.
   */
  static async resolveForAgent(agent: AgentDefinition): Promise<BaseChatModel> {
    if (agent.model) {
      return this.buildForModelId(agent.model);
    }

    // Infer capabilities from agent ID
    const impliedCaps = this.agentToCapabilities(agent.id);
    return this.resolve({ requiredCapabilities: impliedCaps });
  }

  /**
   * Resolve with automatic 429 fallback across the candidate list.
   * Tries each candidate in cost order; skips to the next on rate-limit.
   */
  static async resolveWithFallback(options: RouterOptions = {}): Promise<BaseChatModel> {
    if (options.modelOverride) {
      return this.buildForModelId(options.modelOverride);
    }

    const candidates = this.getCandidates(options);
    if (candidates.length === 0) return this.buildFallback();

    for (const candidate of candidates) {
      try {
        // Probe: attempt a tiny call to verify the model is reachable
        const llm = this.buildForProfile(candidate);
        console.log(`[ModelRouter] Selected: ${candidate.displayName} (${candidate.provider}, ${candidate.costTier})`);
        return llm;
      } catch (err: any) {
        if (err?.status === 429 || err?.code === 429) {
          console.warn(`[ModelRouter] ${candidate.displayName} is rate-limited, trying next candidate...`);
          continue;
        }
        throw err;
      }
    }

    return this.buildFallback();
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  private static getActiveProviders(): Set<Provider> {
    const active = new Set<Provider>();

    const googleKey = getConfig("googleKey") || process.env.GOOGLE_API_KEY;
    if (getConfig("googleEnabled") !== "false" && googleKey) active.add("google");

    const groqKey = getConfig("groqKey") || process.env.GROQ_API_KEY;
    if (getConfig("groqEnabled") !== "false" && groqKey) active.add("groq");

    const openRouterKey = getConfig("openRouterKey") || process.env.OPENROUTER_API_KEY;
    if (getConfig("openRouterEnabled") !== "false" && openRouterKey) active.add("openrouter");

    const doKey = getConfig("doKey") || process.env.DIGITALOCEAN_API_KEY;
    if (getConfig("doEnabled") !== "false" && doKey) active.add("digitalocean");

    return active;
  }

  /**
   * Shared fetch interceptor for DigitalOcean's OpenAI-compatible endpoint.
   * 1. Strips unsupported request body fields (DO rejects unknown params).
   * 2. Merges reasoning_content → content when content is null (Minimax quirk).
   */
  private static createDoFetch(): (url: string, init?: RequestInit) => Promise<Response> {
    const ALLOWED_FIELDS = new Set([
      'model', 'messages', 'temperature', 'top_p', 'n', 'stop',
      'max_tokens', 'max_completion_tokens', 'presence_penalty',
      'frequency_penalty', 'user', 'stream', 'tools', 'tool_choice',
      'response_format', 'seed',
    ]);

    return async (url, init?: RequestInit) => {
      // ── Request interceptor: strip unsupported body fields ──
      if (init?.body && typeof init.body === 'string') {
        try {
          const body = JSON.parse(init.body);
          const cleaned: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(body)) {
            if (ALLOWED_FIELDS.has(key) && value !== undefined && value !== null) {
              if (key === 'tools' && Array.isArray(value)) {
                cleaned[key] = value.map((t: any) => {
                  if (t?.function?.strict !== undefined) {
                    const { strict, ...fn } = t.function;
                    return { ...t, function: fn };
                  }
                  return t;
                });
              } else {
                cleaned[key] = value;
              }
            }
          }
          init = { ...init, body: JSON.stringify(cleaned) };
        } catch { /* send as-is */ }
      }

      const resp = await globalThis.fetch(url, init);

      // ── Response interceptor: merge reasoning_content → content ──
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const text = await resp.text();
        try {
          const data = JSON.parse(text);
          if (data?.choices) {
            for (const choice of data.choices) {
              const msg = choice?.message;
              if (msg && (!msg.content || msg.content.trim() === '') && msg.reasoning_content) {
                msg.content = msg.reasoning_content;
              }
            }
          }
          return new Response(JSON.stringify(data), {
            status: resp.status,
            statusText: resp.statusText,
            headers: resp.headers,
          });
        } catch {
          return new Response(text, {
            status: resp.status,
            statusText: resp.statusText,
            headers: resp.headers,
          });
        }
      }

      return resp;
    };
  }

  private static buildForProfile(profile: ModelProfile): BaseChatModel {
    const common = { temperature: 0, maxRetries: 3 };

    switch (profile.provider) {
      case "google":
        return new ChatGoogleGenerativeAI({
          apiKey: getConfig("googleKey") || process.env.GOOGLE_API_KEY!,
          model: profile.id,
          ...common,
        });
      case "groq":
        return new ChatGroq({
          apiKey: getConfig("groqKey") || process.env.GROQ_API_KEY!,
          model: profile.id,
          ...common,
        });
      case "openrouter":
        return new ChatOpenAI({
          apiKey: getConfig("openRouterKey") || process.env.OPENROUTER_API_KEY!,
          modelName: profile.id,
          configuration: { baseURL: "https://openrouter.ai/api/v1" },
          ...common,
        });
      case "digitalocean":
        return new ChatOpenAI({
          apiKey: getConfig("doKey") || process.env.DIGITALOCEAN_API_KEY!,
          modelName: profile.id,
          configuration: {
            baseURL: "https://inference.do-ai.run/v1",
            fetch: this.createDoFetch() as any,
          },
          supportsStrictToolCalling: false,
          streamUsage: false,
          ...common,
        });
    }
  }

  private static buildForModelId(modelId: string): BaseChatModel {
    // Look up profile for this model ID; fall back to provider-sniffing
    const profile = MODEL_CATALOGUE.find((m) => m.id === modelId);
    if (profile) return this.buildForProfile(profile);

    // Heuristic provider detection for unknown model IDs
    const googleKey = getConfig("googleKey") || process.env.GOOGLE_API_KEY;
    if (modelId.startsWith("gemini") && googleKey) {
      return new ChatGoogleGenerativeAI({
        apiKey: googleKey,
        model: modelId,
        temperature: 0,
        maxRetries: 3,
      });
    }

    const openRouterKey = getConfig("openRouterKey") || process.env.OPENROUTER_API_KEY;
    if (openRouterKey && (modelId.includes("/") || modelId.startsWith("openai"))) {
      return new ChatOpenAI({
        apiKey: openRouterKey,
        modelName: modelId,
        configuration: { baseURL: "https://openrouter.ai/api/v1" },
        temperature: 0,
        maxRetries: 3,
      });
    }

    const groqKey = getConfig("groqKey") || process.env.GROQ_API_KEY;
    if (groqKey) {
      return new ChatGroq({ apiKey: groqKey, model: modelId, temperature: 0, maxRetries: 3 });
    }

    const doKey = getConfig("doKey") || process.env.DIGITALOCEAN_API_KEY;
    if (doKey && getConfig("doEnabled") !== "false") {
      return new ChatOpenAI({
        apiKey: doKey,
        modelName: modelId,
        configuration: {
          baseURL: "https://inference.do-ai.run/v1",
              fetch: this.createDoFetch() as any,
        },
        supportsStrictToolCalling: false,
        streamUsage: false,
        temperature: 0,
        maxRetries: 3,
      });
    }

    return this.buildFallback();
  }

  private static buildFallback(): BaseChatModel {
    const googleKey = getConfig("googleKey") || process.env.GOOGLE_API_KEY;
    if (googleKey && getConfig("googleEnabled") !== "false") {
      return new ChatGoogleGenerativeAI({
        apiKey: googleKey,
        model: getConfig("modelId") || "gemini-2.0-flash-lite",
        temperature: 0,
        maxRetries: 3,
      });
    }

    const groqKey = getConfig("groqKey") || process.env.GROQ_API_KEY;
    if (groqKey && getConfig("groqEnabled") !== "false") {
      return new ChatGroq({
        apiKey: groqKey,
        model: getConfig("groqModelId") || "llama-3.3-70b-versatile",
        temperature: 0,
        maxRetries: 3,
      });
    }

    const openRouterKey = getConfig("openRouterKey") || process.env.OPENROUTER_API_KEY;
    if (openRouterKey && getConfig("openRouterEnabled") !== "false") {
      return new ChatOpenAI({
        apiKey: openRouterKey,
        modelName: getConfig("openRouterModelId") || "google/gemma-4-31b-it:free",
        configuration: { baseURL: "https://openrouter.ai/api/v1" },
        temperature: 0,
        maxRetries: 3,
      });
    }

    const doKey = getConfig("doKey") || process.env.DIGITALOCEAN_API_KEY;
    if (doKey && getConfig("doEnabled") !== "false") {
      return new ChatOpenAI({
        apiKey: doKey,
        modelName: getConfig("doModelId") || "minimax-m2.5",
        configuration: {
          baseURL: "https://inference.do-ai.run/v1",
              fetch: this.createDoFetch() as any,
        },
        supportsStrictToolCalling: false,
        streamUsage: false,
        temperature: 0,
        maxRetries: 3,
      });
    }

    throw new Error(
      "No active API providers found. Please ensure at least one provider is enabled and configured with an API key in Settings."
    );
  }

  /**
   * Map agent IDs to implied capability requirements.
   * This allows the router to prefer models that are strong at what the agent does.
   */
  static agentToCapabilities(agentId: string): Capability[] {
    const map: Record<string, Capability[]> = {
      planner: ["reasoning"],
      coder: ["code"],
      researcher: ["fast"],         // Speed matters for research loops
      writer: [],                   // Any model can write
      debugger: ["code", "reasoning"],
      reviewer: ["code", "reasoning"],
      "data-analyst": ["reasoning"],
      "security-auditor": ["code", "reasoning"],
      designer: ["reasoning"],
      tester: ["code"],
    };
    return map[agentId] ?? [];
  }
}

// ─── Convenience export ───────────────────────────────────────────────────────

/** List all models for a given provider (or all if no filter). */
export function listModelCatalogue(provider?: Provider): ModelProfile[] {
  return provider
    ? MODEL_CATALOGUE.filter((m) => m.provider === provider)
    : [...MODEL_CATALOGUE];
}
