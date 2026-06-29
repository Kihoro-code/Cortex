/**
 * Hook System — pre/post tool triggers and lifecycle event bus.
 *
 * All modules (agent, coordinator, worker) fire events into the central EventBus.
 * HookManager subscribes to those events and executes matching hook actions.
 *
 * Supported hook events:
 *   before:tool_call, after:tool_call
 *   before:agent_start, after:agent_complete
 *   on:file_change, on:error, on:task_start, on:task_complete
 *
 * Supported hook actions:
 *   log    — write to console + telemetry
 *   notify — Socket.io notification to dashboard
 *   webhook — HTTP POST to external URL
 *   run_agent — trigger another agent sub-task
 *
 * Inspired by orchestration-layer/15-hooks-triggers/hooks/
 */

import { EventEmitter } from "events";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─── Types ────────────────────────────────────────────────────────────────────

export const HOOK_EVENTS = [
  "before:tool_call",
  "after:tool_call",
  "before:agent_start",
  "after:agent_complete",
  "on:file_change",
  "on:error",
  "on:task_start",
  "on:task_complete",
] as const;

export type HookEvent = (typeof HOOK_EVENTS)[number];

export const HOOK_ACTIONS = ["log", "notify", "webhook", "run_agent"] as const;
export type HookAction = (typeof HOOK_ACTIONS)[number];

export const HookDefinitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  event: z.enum(HOOK_EVENTS as [HookEvent, ...HookEvent[]]),
  action: z.enum(HOOK_ACTIONS as [HookAction, ...HookAction[]]),
  enabled: z.boolean().default(true),
  config: z.record(z.unknown()).default({}),
});

export type HookDefinition = z.infer<typeof HookDefinitionSchema>;

export interface HookContext {
  event: HookEvent;
  taskId?: string;
  agentId?: string;
  workerId?: string;
  toolName?: string;
  data?: unknown;
  timestamp: number;
}

// ─── Central Event Bus ────────────────────────────────────────────────────────

/**
 * The global event bus. All modules import and use this to emit lifecycle events.
 *
 * Usage:
 *   import { eventBus } from './hooks.js';
 *   eventBus.emit('after:tool_call', { agentId: 'coder', toolName: 'write_file', ... });
 */
export const eventBus = new EventEmitter();
eventBus.setMaxListeners(50); // We'll have many hooks subscribed

// ─── Hooks persistence file ───────────────────────────────────────────────────

const HOOKS_FILE = path.resolve(__dirname, "../hooks.json");

// ─── Hook Manager ─────────────────────────────────────────────────────────────

class HookManager {
  private hooks: HookDefinition[] = [];
  private notifyFn: ((event: string, data: unknown) => void) | null = null;

  // ─── Init ──────────────────────────────────────────────────────────────────

  /** Initialize the hook manager — load persisted hooks and attach event listeners. */
  init(notifyFn?: (event: string, data: unknown) => void) {
    if (notifyFn) this.notifyFn = notifyFn;
    this.loadFromDisk();
    this.attachListeners();
    console.log(`[Hooks] Loaded ${this.hooks.length} hook(s)`);
  }

  // ─── CRUD ──────────────────────────────────────────────────────────────────

  list(): HookDefinition[] {
    return [...this.hooks];
  }

  get(id: string): HookDefinition | undefined {
    return this.hooks.find((h) => h.id === id);
  }

  add(raw: Omit<HookDefinition, "id"> & { id?: string }): HookDefinition {
    const hook = HookDefinitionSchema.parse({
      ...raw,
      id: raw.id ?? `hook-${Date.now()}`,
    });
    this.hooks.push(hook);
    this.saveToDisk();
    return hook;
  }

  update(id: string, updates: Partial<Omit<HookDefinition, "id">>): HookDefinition | null {
    const idx = this.hooks.findIndex((h) => h.id === id);
    if (idx === -1) return null;
    this.hooks[idx] = HookDefinitionSchema.parse({ ...this.hooks[idx], ...updates });
    this.saveToDisk();
    return this.hooks[idx]!;
  }

  remove(id: string): boolean {
    const idx = this.hooks.findIndex((h) => h.id === id);
    if (idx === -1) return false;
    this.hooks.splice(idx, 1);
    this.saveToDisk();
    return true;
  }

  toggle(id: string, enabled: boolean): HookDefinition | null {
    return this.update(id, { enabled });
  }

  // ─── Execution ─────────────────────────────────────────────────────────────

  private async executeHook(hook: HookDefinition, ctx: HookContext) {
    if (!hook.enabled) return;

    try {
      switch (hook.action) {
        case "log":
          await this.actionLog(hook, ctx);
          break;
        case "notify":
          await this.actionNotify(hook, ctx);
          break;
        case "webhook":
          await this.actionWebhook(hook, ctx);
          break;
        case "run_agent":
          await this.actionRunAgent(hook, ctx);
          break;
      }
    } catch (err) {
      console.error(`[Hooks] Error executing hook '${hook.id}' (${hook.action}):`, err);
    }
  }

  // ─── Actions ───────────────────────────────────────────────────────────────

  private async actionLog(hook: HookDefinition, ctx: HookContext) {
    const msg = `[Hook:${hook.name}] ${ctx.event} — agent:${ctx.agentId ?? "?"} tool:${ctx.toolName ?? "?"}`;
    console.log(msg);

    // Also emit so telemetry can pick it up
    eventBus.emit("hook:log", { hook: hook.id, msg, ctx });
    eventBus.emit("hook:executed", { hookId: hook.id, hookName: hook.name, action: hook.action, ctx });
  }

  private async actionNotify(hook: HookDefinition, ctx: HookContext) {
    const message =
      (hook.config.message as string) ??
      `Hook triggered: ${ctx.event} — ${ctx.agentId ?? ""}`;
    const level = (hook.config.level as string) ?? "info";

    if (this.notifyFn) {
      this.notifyFn("hook:notification", { hookId: hook.id, message, level, ctx });
    }
  }

  private async actionWebhook(hook: HookDefinition, ctx: HookContext) {
    const url = hook.config.url as string;
    if (!url) {
      console.warn(`[Hooks] Webhook hook '${hook.id}' has no URL configured`);
      return;
    }

    const payload = {
      event: ctx.event,
      agentId: ctx.agentId,
      taskId: ctx.taskId,
      toolName: ctx.toolName,
      data: hook.config.includeData ? ctx.data : undefined,
      timestamp: ctx.timestamp,
    };

    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
  }

  private async actionRunAgent(hook: HookDefinition, ctx: HookContext) {
    const agentId = hook.config.agentId as string;
    const promptTemplate = (hook.config.prompt as string) ?? "Run a follow-up analysis.";

    if (!agentId) {
      console.warn(`[Hooks] run_agent hook '${hook.id}' has no agentId configured`);
      return;
    }

    // Emit a synthetic task event that the coordinator/index.ts can handle
    const prompt = promptTemplate.replace("{{event}}", ctx.event).replace("{{agent}}", ctx.agentId ?? "");
    eventBus.emit("hook:run_agent", { agentId, prompt, taskId: ctx.taskId, triggeredBy: hook.id });
    console.log(`[Hooks] Triggering agent '${agentId}' via hook '${hook.id}'`);
  }

  // ─── Listener attachment ───────────────────────────────────────────────────

  private attachListeners() {
    for (const event of HOOK_EVENTS) {
      eventBus.on(event, (ctx: HookContext) => {
        const matching = this.hooks.filter((h) => h.event === event && h.enabled);
        for (const hook of matching) {
          // Fire-and-forget — hooks don't block the agent
          void this.executeHook(hook, ctx);
        }
      });
    }
  }

  // ─── Persistence ───────────────────────────────────────────────────────────

  private loadFromDisk() {
    if (!fs.existsSync(HOOKS_FILE)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(HOOKS_FILE, "utf-8"));
      if (Array.isArray(raw)) {
        this.hooks = raw
          .map((h) => {
            try {
              return HookDefinitionSchema.parse(h);
            } catch {
              return null;
            }
          })
          .filter(Boolean) as HookDefinition[];
      }
    } catch (err) {
      console.error("[Hooks] Failed to load hooks.json:", err);
    }
  }

  private saveToDisk() {
    try {
      fs.writeFileSync(HOOKS_FILE, JSON.stringify(this.hooks, null, 2));
    } catch (err) {
      console.error("[Hooks] Failed to save hooks.json:", err);
    }
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const hookManager = new HookManager();

// ─── Convenience emitter ──────────────────────────────────────────────────────

/**
 * Fire a lifecycle event into the event bus.
 * Import this wherever you want to trigger hooks.
 *
 * Usage:
 *   import { fireEvent } from './hooks.js';
 *   fireEvent('after:tool_call', { agentId: 'coder', toolName: 'write_file', taskId });
 */
export function fireEvent(event: HookEvent, ctx: Omit<HookContext, "event" | "timestamp">) {
  eventBus.emit(event, { ...ctx, event, timestamp: Date.now() } satisfies HookContext);
}
