import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─── Schema ──────────────────────────────────────────────────────────────────

export const AgentDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  displayName: z.string().min(1),
  description: z.string(),
  systemPrompt: z.string().min(1),
  tools: z.array(z.string()).default([]),
  model: z.string().optional(),
  icon: z.string().optional(),
  category: z.string().optional(),
  maxIterations: z.number().int().positive().default(10),
  custom: z.boolean().default(false),
});

export type AgentDefinition = z.infer<typeof AgentDefinitionSchema>;

// Auto-infer category from agent id when not explicitly set
const CATEGORY_MAP: Record<string, string> = {
  coder: "implementation",
  debugger: "quality",
  planner: "planning",
  researcher: "research",
  writer: "documentation",
  reviewer: "quality",
  tester: "testing",
  designer: "design",
  "security-auditor": "security",
  "data-analyst": "analysis",
};

function inferCategory(id: string, category?: string): string {
  if (category) return category;
  return CATEGORY_MAP[id] || "implementation";
}

// ─── Paths ───────────────────────────────────────────────────────────────────

// At runtime with tsx: __dirname = .../server/src
// Built JS:            __dirname = .../server/dist
// agents/ directory is always at .../server/agents/
const BUILTIN_AGENTS_DIR = path.resolve(__dirname, "../agents");
const CUSTOM_AGENTS_DIR = path.resolve(__dirname, "../agents/custom");

// ─── Registry ────────────────────────────────────────────────────────────────

const registry = new Map<string, AgentDefinition>();
let changeListeners: Array<(agents: AgentDefinition[]) => void> = [];

/** Subscribe to roster changes (e.g. custom agent added/removed) */
export function onAgentRosterChange(cb: (agents: AgentDefinition[]) => void) {
  changeListeners.push(cb);
  return () => {
    changeListeners = changeListeners.filter((l) => l !== cb);
  };
}

function notifyChange() {
  const all = listAgents();
  for (const cb of changeListeners) cb(all);
}

// ─── Loader ──────────────────────────────────────────────────────────────────

function loadAgentFile(filePath: string, custom = false): AgentDefinition | null {
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    const parsed = AgentDefinitionSchema.parse({ ...raw, custom });
    // Auto-infer category if not provided
    parsed.category = inferCategory(parsed.id, parsed.category);
    // Normalize icon name to lowercase kebab-case for frontend mapping
    if (parsed.icon) {
      parsed.icon = parsed.icon.replace(/([A-Z])/g, (m, p1, offset) => (offset > 0 ? "-" : "") + p1.toLowerCase());
    }
    return parsed;
  } catch (err) {
    console.warn(`[AgentRegistry] Failed to load ${filePath}:`, err);
    return null;
  }
}

function loadDirectory(dir: string, custom = false) {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
  for (const file of files) {
    const def = loadAgentFile(path.join(dir, file), custom);
    if (def) {
      registry.set(def.id, def);
    }
  }
}

// ─── Hot-reload watcher ───────────────────────────────────────────────────────

let watcher: fs.FSWatcher | null = null;

function startCustomAgentWatcher() {
  if (!fs.existsSync(CUSTOM_AGENTS_DIR)) return;
  if (watcher) watcher.close();

  watcher = fs.watch(CUSTOM_AGENTS_DIR, { persistent: false }, (event, filename) => {
    if (!filename?.endsWith(".json")) return;
    console.log(`[AgentRegistry] Detected ${event} on ${filename} — reloading custom agents`);
    reloadCustomAgents();
  });
}

function reloadCustomAgents() {
  // Remove all existing custom agents
  for (const [id, def] of registry.entries()) {
    if (def.custom) registry.delete(id);
  }
  // Re-load from disk
  loadDirectory(CUSTOM_AGENTS_DIR, true);
  notifyChange();
}

// ─── Public API ──────────────────────────────────────────────────────────────

/** Initialize the registry. Call once at server startup. */
export function initAgentRegistry() {
  registry.clear();

  // Ensure directories exist
  fs.mkdirSync(BUILTIN_AGENTS_DIR, { recursive: true });
  fs.mkdirSync(CUSTOM_AGENTS_DIR, { recursive: true });

  // Load built-in agents first, then custom (can override built-ins)
  loadDirectory(BUILTIN_AGENTS_DIR, false);
  loadDirectory(CUSTOM_AGENTS_DIR, true);

  // Start hot-reload watcher for custom agents
  startCustomAgentWatcher();

  console.log(
    `[AgentRegistry] Loaded ${registry.size} agent(s): ${[...registry.keys()].join(", ")}`
  );
}

/** Get a single agent definition by ID. Returns undefined if not found. */
export function getAgent(id: string): AgentDefinition | undefined {
  return registry.get(id);
}

/** List all registered agents (built-in + custom), sorted: built-in first, then custom. */
export function listAgents(): AgentDefinition[] {
  return [...registry.values()].sort((a, b) => {
    if (a.custom !== b.custom) return a.custom ? 1 : -1;
    return a.id.localeCompare(b.id);
  });
}

/** List just the valid routing targets (all agent IDs). */
export function listAgentIds(): string[] {
  return listAgents().map((a) => a.id);
}

/**
 * Register a new custom agent definition at runtime.
 * Also persists it to disk so it survives restarts.
 */
export function registerAgent(def: Omit<AgentDefinition, "custom">): AgentDefinition {
  const full: AgentDefinition = AgentDefinitionSchema.parse({ ...def, custom: true });

  if (!fs.existsSync(CUSTOM_AGENTS_DIR)) {
    fs.mkdirSync(CUSTOM_AGENTS_DIR, { recursive: true });
  }

  // Write to disk (silently overwrite if same id)
  const filePath = path.join(CUSTOM_AGENTS_DIR, `${full.id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(full, null, 2));

  registry.set(full.id, full);
  notifyChange();
  return full;
}

/**
 * Remove a custom agent by ID.
 * Built-in agents cannot be removed (returns false).
 */
export function removeAgent(id: string): boolean {
  const def = registry.get(id);
  if (!def) return false;
  if (!def.custom) return false; // Cannot remove built-ins

  registry.delete(id);

  const filePath = path.join(CUSTOM_AGENTS_DIR, `${id}.json`);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  notifyChange();
  return true;
}
