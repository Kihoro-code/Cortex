/**
 * Permission Engine — read-auto-approve, write-prompt policy.
 *
 * Default policy:
 *  - Read operations (file read, directory list, web search) → auto-allow
 *  - Write operations (file write, file edit, bash) → prompt user via Socket.io
 *  - Paths outside allowedPaths → auto-deny
 *  - User can grant persistent "allow always" rules at runtime
 *
 * Inspired by orchestration-layer/16-permissions-security/permissions/
 */

import path from "path";
import { EventEmitter } from "events";
import { getConfig } from "./index.js";

// ─── Types ────────────────────────────────────────────────────────────────────

export type PermissionAction = "read" | "write" | "execute" | "web_request";
export type PermissionDecision = "allow" | "deny" | "prompt";

export interface PermissionRequest {
  id: string;                // Unique request ID (used to correlate prompt/response)
  action: PermissionAction;
  tool: string;              // e.g. "write_file", "bash"
  target: string;            // e.g. "/Users/me/file.ts" or "https://example.com"
  agentId: string;
  workerId?: string;
  description?: string;      // Human-readable description of what the tool will do
  timestamp: number;
}

export interface PermissionRule {
  action: PermissionAction;
  pattern: string;           // Glob-like prefix or exact path
  decision: PermissionDecision;
  persistent: boolean;       // If true, saved across sessions
  addedAt: number;
}

export interface PermissionResponse {
  requestId: string;
  decision: "allow" | "deny";
  persist: boolean;          // If true, add a persistent "allow always" rule
}

// ─── Tool classification ──────────────────────────────────────────────────────

/** Tools that are always safe to execute without prompting. */
const AUTO_ALLOW_TOOLS = new Set([
  "read_file",
  "list_directory",
  "get_file_info",
  "directory_tree",
  "search_files",
  "tavily_web_search",
  "web_search",
  "web_fetch",
  "retrieve_memory",
  "search_memory",
  "read_graph",
]);

/** Tools that require user approval before executing. */
const PROMPT_TOOLS = new Set([
  "write_file",
  "create_file",
  "edit_file",
  "delete_file",
  "move_file",
  "copy_file",
  "create_directory",
  "bash",
  "run_terminal_cmd",
  "execute_command",
  "create_entities",
  "create_relations",
  "delete_entities",
  "delete_observations",
]);

// ─── Permission Engine ────────────────────────────────────────────────────────

class PermissionEngine extends EventEmitter {
  /** In-memory rule store (loaded + runtime-added rules). */
  private rules: PermissionRule[] = [];

  /** Pending prompts waiting for dashboard response: requestId → resolve fn. */
  private pending = new Map<
    string,
    { resolve: (decision: "allow" | "deny") => void; timer: NodeJS.Timeout; request: PermissionRequest }
  >();

  /** Default prompt timeout: 120 seconds. */
  private promptTimeoutMs = 120_000;

  constructor() {
    super();
    this.loadDefaultRules();
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Check if a tool execution is permitted.
   *
   * Returns immediately for auto-allow/deny decisions.
   * For prompts, emits `permission:request` and awaits a `resolvePermission()` call
   * from the dashboard (via Socket.io), with a timeout fallback to "deny".
   */
  async check(request: PermissionRequest): Promise<"allow" | "deny"> {
    const decision = this.evaluate(request);

    if (decision === "allow") return "allow";
    if (decision === "deny") {
      console.log(`[Permissions] Auto-deny: ${request.tool} → ${request.target}`);
      return "deny";
    }

    // Prompt — emit event and wait for dashboard response
    console.log(`[Permissions] Prompting for: ${request.tool} → ${request.target}`);
    this.emit("permission:request", request);

    return this.waitForDecision(request);
  }

  /**
   * Resolve a pending permission prompt.
   * Called when the dashboard emits `permission:response`.
   */
  resolve(response: PermissionResponse) {
    const entry = this.pending.get(response.requestId);
    if (!entry) {
      console.warn(`[Permissions] No pending entry for requestId ${response.requestId} — may have timed out`);
      return;
    }

    clearTimeout(entry.timer);
    this.pending.delete(response.requestId);

    if (response.persist && response.decision === "allow") {
      // Use the original request's target for the persistent rule pattern.
      // For file paths, allow the entire directory so edits to sibling files also pass.
      const target = entry.request.target;
      const dir = target.includes("/") ? target.substring(0, target.lastIndexOf("/")) : target;
      const pattern = target.startsWith("/") || target.startsWith("./") ? dir + "/*" : target;
      this.addPersistentAllow(entry.request.action, pattern);
    }

    this.emit("permission:resolved", response);
    entry.resolve(response.decision);
  }

  /**
   * Add a permission rule at runtime or on startup.
   */
  addRule(rule: PermissionRule) {
    // Avoid duplicate persistent rules
    const exists = this.rules.some(
      (r) => r.action === rule.action && r.pattern === rule.pattern && r.persistent
    );
    if (!exists) {
      this.rules.unshift(rule); // higher-priority rules first
    }
  }

  /**
   * Add a persistent allow rule for a specific path prefix.
   * Used by "Allow Always" in the permission dialog.
   */
  addPersistentAllow(action: PermissionAction, pathPrefix: string) {
    this.addRule({
      action,
      pattern: pathPrefix,
      decision: "allow",
      persistent: true,
      addedAt: Date.now(),
    });
    this.emit("rules:updated", this.listRules());
  }

  /** Remove a rule by pattern + action. */
  removeRule(action: PermissionAction, pattern: string) {
    this.rules = this.rules.filter(
      (r) => !(r.action === action && r.pattern === pattern)
    );
    this.emit("rules:updated", this.listRules());
  }

  /** List all current permission rules. */
  listRules(): PermissionRule[] {
    return [...this.rules];
  }

  /** List all pending permission requests. */
  listPending(): PermissionRequest[] {
    return [...this.pending.keys()].map((id) => ({ id } as PermissionRequest));
  }

  // ─── Private ────────────────────────────────────────────────────────────────

  private evaluate(request: PermissionRequest): PermissionDecision {
    // 1. Check user-defined rules first (highest priority)
    for (const rule of this.rules) {
      if (rule.action !== request.action) continue;
      if (this.matchesPattern(request.target, rule.pattern)) {
        return rule.decision;
      }
    }

    // 2. Path guard — deny anything outside allowedPaths
    if (this.isOutsideAllowedPaths(request.target)) {
      return "deny";
    }

    // 3. Auto-approve known safe tools
    if (AUTO_ALLOW_TOOLS.has(request.tool)) {
      return "allow";
    }

    // 4. Prompt for known write/execute tools
    if (PROMPT_TOOLS.has(request.tool)) {
      return "prompt";
    }

    // 5. Default: allow unknown tools (permissive for local-first use)
    return "allow";
  }

  private matchesPattern(target: string, pattern: string): boolean {
    // Normalize both to forward slashes
    const t = target.replace(/\\/g, "/");
    const p = pattern.replace(/\\/g, "/");

    // Exact match
    if (t === p) return true;
    // Prefix match (directory containment)
    if (t.startsWith(p.endsWith("/") ? p : p + "/")) return true;
    // Glob: wildcard at end
    if (p.endsWith("*") && t.startsWith(p.slice(0, -1))) return true;

    return false;
  }

  private isOutsideAllowedPaths(target: string): boolean {
    // Only check file paths (not URLs)
    if (target.startsWith("http://") || target.startsWith("https://")) return false;

    const configPaths = getConfig("allowedPaths");
    if (!configPaths) return false;

    const allowed = configPaths
      .split(",")
      .map((p) => path.resolve(p.trim()));

    const resolvedTarget = path.resolve(target);
    return !allowed.some((a) => resolvedTarget.startsWith(a));
  }

  private waitForDecision(request: PermissionRequest): Promise<"allow" | "deny"> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(request.id);
        console.log(`[Permissions] Prompt timed out for ${request.id} — defaulting to deny`);
        resolve("deny");
      }, this.promptTimeoutMs);

      this.pending.set(request.id, { resolve, timer, request });
    });
  }

  private loadDefaultRules() {
    // No default persistent rules — policy is entirely tool-classification-based
    // Users add rules via "Allow Always" in the permission dialog
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const permissionEngine = new PermissionEngine();

// ─── Tool Wrapper ─────────────────────────────────────────────────────────────

/**
 * Wrap a tool invocation with a permission check.
 *
 * Usage:
 *   const output = await withPermission({ tool: "write_file", target: filePath, action: "write", agentId }, () => tool.invoke(args));
 */
export async function withPermission(
  opts: Omit<PermissionRequest, "id" | "timestamp">,
  fn: () => Promise<string>
): Promise<string> {
  const request: PermissionRequest = {
    ...opts,
    id: `perm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
  };

  const decision = await permissionEngine.check(request);

  if (decision === "deny") {
    return `[Permission denied] The ${opts.action} operation on '${opts.target}' was not approved.`;
  }

  return fn();
}

/** Classify a tool name into a PermissionAction. */
export function classifyToolAction(toolName: string): PermissionAction {
  if (AUTO_ALLOW_TOOLS.has(toolName)) return "read";
  if (toolName.includes("bash") || toolName.includes("command") || toolName.includes("terminal")) {
    return "execute";
  }
  if (toolName.startsWith("http") || toolName.includes("web") || toolName.includes("search")) {
    return "web_request";
  }
  return "write";
}
