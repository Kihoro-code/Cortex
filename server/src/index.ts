import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { setMaxListeners, EventEmitter } from 'events';

// Suppress MaxListenersExceededWarning from LangChain tool call abort signals
setMaxListeners(100);
EventEmitter.defaultMaxListeners = 100;
import { buildGraph } from './agent.js';
import { initAgentRegistry, listAgents, getAgent, registerAgent, removeAgent, onAgentRosterChange } from './agent-registry.js';
import { Coordinator, activeCoordinators } from './coordinator.js';
import { listModelCatalogue } from './model-router.js';
import { nativeTools } from './tools.js';
import { permissionEngine, classifyToolAction } from './permissions.js';
import { hookManager, fireEvent, eventBus } from './hooks.js';
import { telemetry } from './telemetry.js';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { MCPConnector } from './mcp.js';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const app = express();
const server = http.createServer(app);

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:prisma/dev.db' });
const prisma = new PrismaClient({ adapter });

const io = new Server(server, {
  cors: {
    origin: '*', // In production, restrict to frontend URL
    methods: ['GET', 'POST']
  }
});

// Map to hold abort controllers for active tasks
const activeTasks = new Map<string, AbortController>();
// Track active sockets to prevent concurrent runs per client
const activeSockets = new Set<string>();

// ─── Clarify Mode Types & Session Store ──────────────────────────

interface ClarifyQuestion {
  id: string;
  type: 'pick_one' | 'pick_many' | 'confirm' | 'ask_text';
  question: string;
  options?: string[];
  placeholder?: string;
  context?: string;
}

interface ClarifySession {
  taskId: string;
  originalPrompt: string;
  questions: ClarifyQuestion[];
  answers: Map<string, unknown>;
  useCoordinator: boolean;
}

const clarifySessions = new Map<string, ClarifySession>();

app.use(cors());
app.use(express.json());

// ─── REST Endpoints ──────────────────────────────────────────────


app.get('/api/threads', async (_req, res) => {
  try {
    const threads = await prisma.thread.findMany({ orderBy: { updatedAt: 'desc' } });
    res.json(threads);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/health', (_req, res) => {
  const agents = listAgents().map(a => ({ id: a.id, displayName: a.displayName, custom: a.custom }));
  res.json({ status: 'ok', uptime: process.uptime(), agents });
});

// ─── Agent Registry REST Endpoints ───────────────────────────────────────────

app.get('/api/agents', (_req, res) => {
  res.json(listAgents());
});

app.get('/api/agents/:id', (req, res) => {
  const agent = getAgent(req.params.id);
  if (!agent) return res.status(404).json({ error: `Agent '${req.params.id}' not found` });
  res.json(agent);
});

app.post('/api/agents', (req, res) => {
  try {
    const registered = registerAgent(req.body);
    res.status(201).json(registered);
  } catch (err: any) {
    res.status(400).json({ error: String(err.message || err) });
  }
});

app.delete('/api/agents/:id', (req, res) => {
  const success = removeAgent(req.params.id);
  if (!success) {
    const agent = getAgent(req.params.id);
    if (!agent) return res.status(404).json({ error: `Agent '${req.params.id}' not found` });
    return res.status(403).json({ error: `Cannot remove built-in agent '${req.params.id}'` });
  }
  res.json({ ok: true, removed: req.params.id });
});

// ─── Workers REST Endpoint ────────────────────────────────────────────────────

app.get('/api/workers', (_req, res) => {
  const workers = [...activeCoordinators.values()].flatMap(c => c.getWorkers());
  res.json(workers);
});

// ─── Model Catalogue Endpoint ─────────────────────────────────────────────────

app.get('/api/models', (_req, res) => {
  res.json(listModelCatalogue());
});

// ─── Telemetry / Traces Endpoints ─────────────────────────────────────────────────

/** List all historical trace files (metadata only, no events). */
app.get('/api/traces', (_req, res) => {
  res.json(telemetry.listTraces());
});

/** Load full trace for a specific task. */
app.get('/api/traces/:taskId', (req, res) => {
  const trace = telemetry.getTrace(req.params.taskId);
  if (!trace) return res.status(404).json({ error: `Trace '${req.params.taskId}' not found` });
  res.json(trace);
});

/** Delete a trace file. */
app.delete('/api/traces/:taskId', (req, res) => {
  const deleted = telemetry.deleteTrace(req.params.taskId);
  if (!deleted) return res.status(404).json({ error: `Trace '${req.params.taskId}' not found` });
  res.json({ ok: true });
});

// ─── Permission Rules Endpoints ─────────────────────────────────────────────

app.get('/api/permissions/rules', (_req, res) => {
  res.json(permissionEngine.listRules());
});

app.post('/api/permissions/rules', (req, res) => {
  try {
    const { action, path: pathPrefix } = req.body;
    permissionEngine.addPersistentAllow(action, pathPrefix);
    res.json({ ok: true, rules: permissionEngine.listRules() });
  } catch (err: any) {
    res.status(400).json({ error: String(err.message || err) });
  }
});

app.delete('/api/permissions/rules', (req, res) => {
  const { action, pattern } = req.body;
  permissionEngine.removeRule(action, pattern);
  res.json({ ok: true, rules: permissionEngine.listRules() });
});

// ─── Hooks Endpoints ─────────────────────────────────────────────────────────────

app.get('/api/hooks', (_req, res) => {
  res.json(hookManager.list());
});

app.post('/api/hooks', (req, res) => {
  try {
    const hook = hookManager.add(req.body);
    res.status(201).json(hook);
  } catch (err: any) {
    res.status(400).json({ error: String(err.message || err) });
  }
});

app.put('/api/hooks/:id', (req, res) => {
  const updated = hookManager.update(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Hook not found' });
  res.json(updated);
});

app.delete('/api/hooks/:id', (req, res) => {
  const removed = hookManager.remove(req.params.id);
  if (!removed) return res.status(404).json({ error: 'Hook not found' });
  res.json({ ok: true });
});

app.patch('/api/hooks/:id/toggle', (req, res) => {
  const { enabled } = req.body;
  const updated = hookManager.toggle(req.params.id, enabled);
  if (!updated) return res.status(404).json({ error: 'Hook not found' });
  res.json(updated);
});

// Config storage (file-backed)
const CONFIG_FILE = path.join(__dirname, '../../config.json');

export const configStore = new Map<string, string>();

// Load initial config
if (fs.existsSync(CONFIG_FILE)) {
  try {
    const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    for (const [key, value] of Object.entries(data)) {
      if (typeof value === 'string') configStore.set(key, value);
    }
  } catch (e) {
    console.error("Failed to load config file", e);
  }
}

export function getConfig(key: string) { return configStore.get(key); }

function saveConfig() {
  const entries = Object.fromEntries(configStore.entries());
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(entries, null, 2));
}

app.get('/api/config', (_req, res) => {
  const entries = Object.fromEntries(configStore.entries());
  res.json(entries);
});

const ConfigSchema = z.object({
  displayName: z.string().optional(),
  modelId: z.string().optional(),
  groqModelId: z.string().optional(),
  openRouterModelId: z.string().optional(),
  maxTokens: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, { message: "maxTokens must be a positive number" }).optional(),
  timeout: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, { message: "timeout must be a positive number" }).optional(),
  googleKey: z.string().optional(),
  groqKey: z.string().optional(),
  openRouterKey: z.string().optional(),
  tavilyKey: z.string().optional(),
  doKey: z.string().optional(),
  googleEnabled: z.enum(["true", "false"]).optional(),
  groqEnabled: z.enum(["true", "false"]).optional(),
  openRouterEnabled: z.enum(["true", "false"]).optional(),
  doEnabled: z.enum(["true", "false"]).optional(),
  githubToken: z.string().optional(),
  linearToken: z.string().optional(),
  autoApprove: z.enum(["true", "false"]).optional(),
  allowedPaths: z.string().optional(),
  dbPath: z.string().optional(),
  maxWorkers: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, { message: "maxWorkers must be a positive number" }).optional(),
  coordinatorMode: z.enum(["true", "false"]).optional(),
  cacheExpiry: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, { message: "cacheExpiry must be a positive number" }).optional(),
  notifyErrors: z.enum(["true", "false"]).optional(),
  notifyComplete: z.enum(["true", "false"]).optional(),
  proxyUrl: z.string().url("proxyUrl must be a valid URL").optional().or(z.literal("")),
  corsOrigins: z.string().optional(),
  debugMode: z.enum(["true", "false"]).optional(),
  experimentalMode: z.enum(["true", "false"]).optional(),
}).strict();

app.post('/api/config', (req, res) => {
  const updates = req.body;
  if (typeof updates === 'object' && updates !== null) {
    try {
      // Validate using Zod schema
      const validUpdates = ConfigSchema.parse(updates);
      for (const [key, value] of Object.entries(validUpdates)) {
        if (value !== undefined) {
          configStore.set(key, value);
        }
      }
      saveConfig();
      res.json({ ok: true });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: err.issues.map((e: any) => e.message).join(", ") });
      } else {
        res.status(500).json({ error: String(err) });
      }
    }
  } else {
    res.status(400).json({ error: "Invalid payload format" });
  }
});

// MCP Server registry (in-memory)
interface MCPServerEntry {
  id: string;
  name: string;
  command: string;
  args: string[];
  status: 'connected' | 'disconnected' | 'error';
  tools: number;
  lastPing: string;
  description: string;
}

const mcpServers: MCPServerEntry[] = [];
export const mcpConnectors = new Map<string, MCPConnector>();

// Resolve the filesystem path to scope MCP access.
// Priority: allowedPaths config > workspace/ subdir > project root
function resolveFilesystemPath(): string {
  const configPaths = getConfig('allowedPaths');
  if (configPaths) {
    // Use the first listed path if multiple are comma-separated
    const first = configPaths.split(',')[0]?.trim();
    if (first) return first;
  }
  const workspaceDir = path.resolve(__dirname, '../../workspace');
  if (fs.existsSync(workspaceDir)) return workspaceDir;
  return path.resolve(__dirname, '../../');
}

// Automatically connect base tools on startup
const baseTools = [
  {
    name: 'filesystem',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-filesystem', resolveFilesystemPath()],
    description: 'Local filesystem access (scoped by allowedPaths config)',
  },
  {
    name: 'memory',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-memory'],
    description: 'Persistent knowledge graph memory',
  },
];

async function initializeBaseTools() {
  for (const tool of baseTools) {
    const entry: MCPServerEntry = {
      ...tool,
      id: `base-${tool.name}`,
      status: 'disconnected',
      tools: 0,
      lastPing: 'pending',
    };
    
    mcpServers.push(entry);
    
    try {
      console.log(`[MCP] Auto-connecting base server: ${entry.name}`);
      const connector = new MCPConnector(entry.name, entry.command, entry.args);
      await connector.connect();
      const tools = await connector.getLangChainTools();
      
      entry.status = 'connected';
      entry.tools = tools.length;
      entry.lastPing = 'connected';
      mcpConnectors.set(entry.id, connector);
    } catch (err) {
      console.error(`[MCP] Failed to auto-connect base server ${entry.name}:`, err);
      entry.status = 'error';
      entry.description = `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
}

// Fire and forget base tools initialization
initializeBaseTools();

export async function getActiveTools() {
  const tools = [];

  // Native LangChain tools (bash, web_fetch)
  tools.push(...nativeTools);

  for (const connector of mcpConnectors.values()) {
    try {
      const t = await connector.getLangChainTools();
      tools.push(...t);
    } catch (e) {
      console.error("Error fetching tools from connector", e);
    }
  }
  
  // Add Tavily Search Tool if API key is configured
  const tavilyKey = getConfig("tavilyKey") || process.env.TAVILY_API_KEY;
  if (tavilyKey) {
    const tavilySearchTool = tool(
      async ({ query, max_results = 5 }: { query: string; max_results?: number }) => {
        console.log(`[Tavily] Searching for: "${query}"`);
        try {
          const res = await fetch("https://api.tavily.com/search", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              api_key: tavilyKey,
              query,
              max_results,
            }),
          });
          
          if (!res.ok) {
            throw new Error(`Tavily search failed with status ${res.status}`);
          }
          
          const data = (await res.json()) as any;
          return JSON.stringify(data.results);
        } catch (error) {
          return `Error performing web search: ${error instanceof Error ? error.message : String(error)}`;
        }
      },
      {
        name: "tavily_web_search",
        description: "Search the web for recent information, news, and facts.",
        schema: z.object({
          query: z.string().describe("The search query to look up on the web."),
          max_results: z.number().optional().describe("Maximum number of results to return (default: 5)."),
        }),
      }
    );
    tools.push(tavilySearchTool);
  }

  return tools;
}

app.get('/api/servers', (_req, res) => {
  res.json(mcpServers);
});

app.post('/api/servers', async (req, res) => {
  const entry = req.body as MCPServerEntry;
  entry.id = `s-${Date.now()}`;
  entry.status = 'disconnected';
  entry.tools = 0;
  entry.lastPing = 'pending';
  
  // Push initially as disconnected/pending
  mcpServers.push(entry);
  io.emit('servers:updated', mcpServers);

  try {
    console.log(`[MCP] Connecting to new server: ${entry.name} (${entry.command} ${entry.args.join(' ')})`);
    const connector = new MCPConnector(entry.name, entry.command, entry.args);
    await connector.connect();
    const tools = await connector.getLangChainTools();
    
    // Update registry entry
    entry.status = 'connected';
    entry.tools = tools.length;
    entry.lastPing = 'connected';
    
    // Store connector instance
    mcpConnectors.set(entry.id, connector);
    
    io.emit('servers:updated', mcpServers);
    res.json(entry);
  } catch (error) {
    console.error(`[MCP] Failed to connect to server ${entry.name}:`, error);
    entry.status = 'error';
    entry.description = `Error: ${error instanceof Error ? error.message : String(error)}`;
    io.emit('servers:updated', mcpServers);
    res.status(500).json({ error: 'Failed to connect to MCP server', details: entry });
  }
});

app.delete('/api/servers/:id', async (req, res) => {
  const { id } = req.params;
  const idx = mcpServers.findIndex(s => s.id === id);
  if (idx === -1) return res.status(404).json({ error: 'not found' });
  
  // Disconnect the MCP connector if it's running
  const connector = mcpConnectors.get(id);
  if (connector) {
    try {
      console.log(`[MCP] Disconnecting server ${id}`);
      await connector.disconnect();
    } catch (err) {
      console.error(`[MCP] Error disconnecting server ${id}:`, err);
    }
    mcpConnectors.delete(id);
  }
  
  mcpServers.splice(idx, 1);
  io.emit('servers:updated', mcpServers);
  res.json({ ok: true });
});

// ─── WebSocket Layer ─────────────────────────────────────────────

// Track execution history for debugger
interface TraceEvent {
  id: string;
  name: string;
  status: 'success' | 'warning' | 'error' | 'pending';
  timestamp: string;
  duration: string;
  depth: number;
  tokens: number;
  data?: unknown;
}

const traceHistory: TraceEvent[] = [];
let traceCounter = 0;

/**
 * Attempts to extract clarify questions from the clarifier agent's output messages.
 * Returns null if the messages don't contain a valid JSON array of questions.
 */
function extractClarifyQuestions(messages: string[]): ClarifyQuestion[] | null {
  for (const msg of messages) {
    // Try to find JSON array in the message (the clarifier outputs "[...]")
    const stripped = msg
      .replace(/^\[clarifier\]\s*/i, '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    if (!stripped.startsWith('[')) continue;

    try {
      const parsed = JSON.parse(stripped);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Validate each element has the required shape
        const valid = parsed.every((q: any) =>
          typeof q === 'object' &&
          q !== null &&
          typeof q.id === 'string' &&
          ['pick_one', 'pick_many', 'confirm', 'ask_text'].includes(q.type) &&
          typeof q.question === 'string'
        );
        if (valid) return parsed as ClarifyQuestion[];
      }
    } catch {
      continue;
    }
  }
  return null;
}

function pushTrace(name: string, status: TraceEvent['status'], duration: number, depth: number, tokens: number, data?: unknown): TraceEvent {
  traceCounter++;
  const event: TraceEvent = {
    id: `cp-${String(traceCounter).padStart(3, '0')}`,
    name,
    status,
    timestamp: new Date().toISOString().split('T')[1]!.slice(0, 12),
    duration: `${duration}ms`,
    depth,
    tokens,
    data,
  };
  traceHistory.push(event);
  return event;
}

io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);

  // Send connection status with full agent info for the dynamic grid
  socket.emit('connection:status', {
    connected: true,
    agents: listAgents().map(a => ({
      id: a.id,
      displayName: a.displayName,
      description: a.description,
      icon: a.icon,
      category: a.category,
      model: a.model,
      maxIterations: a.maxIterations,
      custom: !!(a as any).custom,
    })),
  });

  // Send current workers snapshot if coordinator is active
  const workerSnapshot = [...activeCoordinators.values()].flatMap(c => c.getWorkers());
  if (workerSnapshot.length > 0) {
    socket.emit('workers:snapshot', workerSnapshot);
  }

  // Send existing trace history
  socket.emit('trace:history', traceHistory);

  socket.on('cancel_task', (payload: { taskId: string }) => {
    console.log(`[Socket] Cancelling task: ${payload.taskId}`);
    const controller = activeTasks.get(payload.taskId);
    if (controller) {
      controller.abort();
      activeTasks.delete(payload.taskId);
      socket.emit('agent:progress', {
        node: 'system',
        message: '[Error] Task was cancelled by user.',
        timestamp: Date.now(),
      });
      socket.emit('agent:error', { error: 'Task cancelled by user.', taskId: payload.taskId });
    }
  });

  socket.on('run_task', async (payload: { taskId: string; prompt: string }) => {
    if (activeSockets.has(socket.id)) {
      console.log(`[Socket] Task rejected: Socket ${socket.id} already has an active task.`);
      socket.emit('agent:error', { error: 'A task is already running for this connection.', taskId: payload.taskId });
      return;
    }
    
    activeSockets.add(socket.id);
    console.log(`[Socket] Starting task: ${payload.taskId} — "${payload.prompt}"`);

    // Reset trace for this run
    traceHistory.length = 0;
    traceCounter = 0;

    // — Telemetry: start session
    telemetry.startSession(payload.taskId);
    telemetry.emit(payload.taskId, 'task.started', { prompt: payload.prompt.slice(0, 200) }, { status: 'info' });

    const startTime = Date.now();
    const graph = buildGraph();
    const abortController = new AbortController();
    // LangGraph attaches one abort listener per concurrent tool call;
    // raise the limit to prevent spurious MaxListenersExceededWarning.
    setMaxListeners(50, abortController.signal);
    activeTasks.set(payload.taskId, abortController);

    // Declare currentState BEFORE try so it's in scope for finally
    let currentState: any = { messages: [], toolCalls: [], tokens: 0 };
    let clarifyPending = false;

    try {
      let thread = await prisma.thread.findUnique({ where: { id: payload.taskId } });

      if (thread) {
        if (thread.state) {
          try {
            currentState = JSON.parse(thread.state);
          } catch (e) {}
        }
        await prisma.thread.update({
          where: { id: payload.taskId },
          data: { updatedAt: new Date() }
        });
      } else {
        const title = payload.prompt.slice(0, 50) + (payload.prompt.length > 50 ? '...' : '');
        thread = await prisma.thread.create({
          data: {
            id: payload.taskId,
            title,
            state: JSON.stringify(currentState)
          }
        });
      }

      currentState.messages.push(payload.prompt);

      // Init checkpoint
      const initTrace = pushTrace('mcp.init', 'success', 3, 0, 0);
      socket.emit('trace:checkpoint', initTrace);

      socket.emit('agent:started', { activeAgent: 'router', taskId: payload.taskId });

      // — Hook: on:task_start
      fireEvent('on:task_start', { taskId: payload.taskId, data: { prompt: payload.prompt.slice(0, 100) } });

      const stream = await graph.stream(
        currentState,
        {
          configurable: {
            thread_id: payload.taskId,
            onProgress: (msg: string) => {
              socket.emit('agent:progress', {
                node: currentState.activeAgent || 'unknown',
                message: msg,
                timestamp: Date.now(),
              });
            },
          },
          signal: abortController.signal,
        }
      );

      for await (const chunk of stream) {
        // LangGraph chunks are keyed by node name: { router: { ... } } or { planner: { ... } }
        const nodeNames = Object.keys(chunk);
        for (const nodeName of nodeNames) {
          const nodeData = (chunk as any)[nodeName];
          if (!nodeData) continue;
          
          if (nodeData.messages) currentState.messages = currentState.messages.concat(nodeData.messages);
          if (nodeData.toolCalls) currentState.toolCalls = currentState.toolCalls.concat(nodeData.toolCalls);
          if (nodeData.tokens) currentState.tokens += nodeData.tokens;
          if (nodeData.activeAgent) currentState.activeAgent = nodeData.activeAgent;
          if (nodeData.status) currentState.status = nodeData.status;

          const elapsed = Date.now() - startTime;

          // Emit which agent is now active
          socket.emit('agent:started', {
            activeAgent: nodeName,
            taskId: payload.taskId,
          });

          // Emit each message as a progress update
          if (nodeData.messages && Array.isArray(nodeData.messages)) {

            // Special handling for clarifier node — emit interactive questions
            if (nodeName === 'clarifier') {
              const clarifyQuestions = extractClarifyQuestions(nodeData.messages);
              if (clarifyQuestions) {
                // Set up clarify session so answers can be collected
                clarifySessions.set(payload.taskId, {
                  taskId: payload.taskId,
                  originalPrompt: payload.prompt,
                  questions: clarifyQuestions,
                  answers: new Map(),
                  useCoordinator: false,
                });

                socket.emit('agent:progress', {
                  node: 'clarifier',
                  message: `[clarifier] Here are a few questions to help scope this task:`,
                  timestamp: Date.now(),
                });

                for (const q of clarifyQuestions) {
                  socket.emit('clarify:question', q);
                }

                // Set state to indicate clarification is needed — prevent task execution
                currentState.activeAgent = '__end_pending_clarify__';
                currentState.status = 'awaiting_clarification';
                clarifyPending = true;

                // Skip the raw JSON messages — already handled
                continue;
              }
            }

            for (const msg of nodeData.messages) {
              socket.emit('agent:progress', {
                node: nodeName,
                message: msg,
                timestamp: Date.now(),
              });

              // Create trace checkpoint for each message
              const trace = pushTrace(
                `${nodeName}.message`,
                'success',
                elapsed,
                nodeName === 'router' ? 1 : 2,
                nodeData.tokens || 0,
                { message: msg }
              );
              socket.emit('trace:checkpoint', trace);
            }
          }

          // Emit tool call data for the debugger
          if (nodeData.toolCalls && Array.isArray(nodeData.toolCalls)) {
            for (const tc of nodeData.toolCalls) {
              socket.emit('agent:tool_call', {
                node: nodeName,
                tool: tc.name,
                input: tc.input,
                output: tc.output,
                duration: tc.duration,
                status: tc.status,
                timestamp: Date.now(),
              });

              const trace = pushTrace(
                `tool.${tc.name}`,
                tc.status === 'completed' ? 'success' : 'warning',
                tc.duration,
                2,
                0,
                { input: tc.input, output: tc.output }
              );
              socket.emit('trace:checkpoint', trace);
            }
          }

          console.log(`[Graph] Node "${nodeName}" completed in ${elapsed}ms`);

          // \u2014 Telemetry: emit structured events
          telemetry.emit(payload.taskId, `agent.${nodeName}.completed`, {
            messages: nodeData.messages?.length ?? 0,
            toolCalls: nodeData.toolCalls?.length ?? 0,
          }, {
            agentId: nodeName,
            duration: elapsed,
            tokens: nodeData.tokens ?? 0,
            status: 'success',
          });

          // Emit individual tool call events to telemetry
          if (nodeData.toolCalls && Array.isArray(nodeData.toolCalls)) {
            for (const tc of nodeData.toolCalls) {
              telemetry.emit(payload.taskId, `tool.${tc.name}`, {
                input: tc.input,
                output: typeof tc.output === 'string' ? tc.output.slice(0, 300) : tc.output,
              }, {
                agentId: nodeName,
                duration: tc.duration,
                status: tc.status === 'completed' ? 'success' : 'error',
              });
            }
          }
        }
      }

      if (!clarifyPending) {
        const totalDuration = Date.now() - startTime;

        // Emit explicit completion message to the chat
        socket.emit('agent:progress', {
          node: '__end__',
          message: `[task complete] Duration ${(totalDuration / 1000).toFixed(1)}s · ${currentState.tokens} tokens`,
          timestamp: Date.now(),
        });

        // Final complete checkpoint
        const finalTrace = pushTrace('execution.complete', 'success', totalDuration, 0, 0);
        socket.emit('trace:checkpoint', finalTrace);

        socket.emit('agent:complete', {
          status: 'success',
          duration: totalDuration,
          taskId: payload.taskId,
        });

        // — Hook: on:task_complete
        fireEvent('on:task_complete', { taskId: payload.taskId, data: { duration: totalDuration } });

        await prisma.thread.update({
          where: { id: payload.taskId },
          data: { state: JSON.stringify(currentState) }
        });

        // Emit full stats for the stats panel
        socket.emit('stats:update', {
          llmCalls: traceHistory.filter(t => t.name.includes('.message')).length,
          toolCalls: traceHistory.filter(t => t.name.startsWith('tool.')).length,
          totalTokens: traceHistory.reduce((sum, t) => sum + t.tokens, 0),
          errors: traceHistory.filter(t => t.status === 'error').length,
          warnings: traceHistory.filter(t => t.status === 'warning').length,
          checkpoints: traceHistory.length,
        });
      }

    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log(`[Graph] Task ${payload.taskId} was cancelled.`);
        telemetry.emit(payload.taskId, 'task.cancelled', {}, { status: 'warning' });
        return;
      }
      console.error('[Graph] Error:', err);
      const errTrace = pushTrace('execution.error', 'error', Date.now() - startTime, 0, 0, { error: String(err) });
      socket.emit('trace:checkpoint', errTrace);
      socket.emit('agent:error', { error: String(err), taskId: payload.taskId });
      telemetry.emit(payload.taskId, 'task.error', { error: String(err) }, { status: 'error' });
      fireEvent('on:error', { taskId: payload.taskId, data: { error: String(err) } });
    } finally {
      // — Telemetry: end session
      const totalTok = (currentState as any)?.tokens ?? 0;
      telemetry.endSession(payload.taskId, { totalTokens: totalTok });
      activeTasks.delete(payload.taskId);
      // Keep socket active if clarification is pending (user still needs to answer)
      if (!clarifyPending) {
        activeSockets.delete(socket.id);
      }
    }
  });

  // ─── Coordinator Events ───────────────────────────────────────

  /**
   * coordinator:run — Run a task in coordinator mode (parallel workers).
   * The coordinator decomposes the prompt and fans out agents.
   */
  socket.on('coordinator:run', async (payload: { taskId: string; prompt: string }) => {
    if (activeSockets.has(socket.id)) {
      socket.emit('agent:error', { error: 'A task is already running for this connection.', taskId: payload.taskId });
      return;
    }

    activeSockets.add(socket.id);
    const abortController = new AbortController();
    setMaxListeners(50, abortController.signal);
    activeTasks.set(payload.taskId, abortController);

    const coordinator = new Coordinator(payload.taskId, (event) => {
      // Forward all coordinator events to the dashboard socket
      socket.emit(event.type, event);

      // Also emit agent:progress for the main chat panel
      if (event.type === 'coordinator:worker_progress' || event.type === 'coordinator:plan') {
        socket.emit('agent:progress', {
          node: event.agentId ?? 'coordinator',
          message: event.message,
          timestamp: event.timestamp,
        });
      }

      // Emit worker state snapshots for the worker panel
      socket.emit('workers:snapshot', coordinator.getWorkers());

      // Push coordinator events into trace history
      pushTrace(`coordinator.${event.type.split(':')[1]}`, 'success', Date.now() - startTime, 0, 0, { message: event.message });
    });

    activeCoordinators.set(payload.taskId, coordinator);
    const startTime = Date.now();
    traceHistory.length = 0;
    traceCounter = 0;

    // — Telemetry: start session
    telemetry.startSession(payload.taskId);
    telemetry.emit(payload.taskId, 'coordinator.started', { prompt: payload.prompt.slice(0, 200) }, { status: 'info' });

    // Save thread in DB
    try {
      const title = payload.prompt.slice(0, 50) + (payload.prompt.length > 50 ? '...' : '');
      await prisma.thread.upsert({
        where: { id: payload.taskId },
        create: { id: payload.taskId, title, state: JSON.stringify({ messages: [payload.prompt] }) },
        update: { updatedAt: new Date() },
      });
    } catch (e) {
      console.error('[Coordinator] DB error:', e);
    }

    socket.emit('agent:started', { activeAgent: 'coordinator', taskId: payload.taskId });

    try {
      const result = await coordinator.run(payload.prompt);

      const totalDuration = Date.now() - startTime;
      const finalTrace = pushTrace('coordinator.complete', 'success', totalDuration, 0, result.totalTokens);
      socket.emit('trace:checkpoint', finalTrace);

      // — Telemetry: emit per-worker results + overall completion
      for (const w of result.workers) {
        telemetry.emit(payload.taskId, `coordinator.worker.${w.status}`, {
          description: w.description,
          result: w.result?.slice(0, 300),
          toolCallCount: w.toolCallCount,
        }, { agentId: w.agentId, workerId: w.workerId, duration: w.endTime ? w.endTime - w.startTime : 0, tokens: w.tokens, status: w.status === 'completed' ? 'success' : 'error' });
      }
      telemetry.emit(payload.taskId, 'coordinator.complete', { synthesis: result.synthesis.slice(0, 300) }, { duration: totalDuration, tokens: result.totalTokens, status: 'success' });

      socket.emit('agent:complete', {
        status: 'success',
        duration: totalDuration,
        taskId: payload.taskId,
      });

      socket.emit('agent:progress', {
        node: 'coordinator',
        message: result.synthesis,
        timestamp: Date.now(),
      });

      socket.emit('stats:update', {
        llmCalls: result.workers.length,
        toolCalls: result.workers.reduce((s, w) => s + w.toolCallCount, 0),
        totalTokens: result.totalTokens,
        errors: result.workers.filter(w => w.status === 'failed').length,
        warnings: 0,
        checkpoints: traceHistory.length,
      });

      // Persist result to thread
      await prisma.thread.update({
        where: { id: payload.taskId },
        data: { state: JSON.stringify({ messages: [payload.prompt, result.synthesis], workers: result.workers }) }
      }).catch(() => {});

    } catch (err: any) {
      if (err.name !== 'AbortError') {
        socket.emit('agent:error', { error: String(err), taskId: payload.taskId });
        telemetry.emit(payload.taskId, 'coordinator.error', { error: String(err) }, { status: 'error' });
        fireEvent('on:error', { taskId: payload.taskId, data: { error: String(err) } });
      }
    } finally {
      // — Telemetry: end session
      telemetry.endSession(payload.taskId);
      activeTasks.delete(payload.taskId);
      activeCoordinators.delete(payload.taskId);
      activeSockets.delete(socket.id);
    }
  });

  /** Stop a specific worker inside the active coordinator. */
  socket.on('coordinator:stop_worker', (payload: { taskId: string; workerId: string }) => {
    const coordinator = activeCoordinators.get(payload.taskId);
    if (coordinator) {
      const stopped = coordinator.stopWorker(payload.workerId);
      socket.emit('workers:snapshot', coordinator.getWorkers());
      socket.emit('agent:progress', {
        node: 'coordinator',
        message: stopped ? `[coordinator] Worker ${payload.workerId} stopped.` : `Worker ${payload.workerId} not found.`,
        timestamp: Date.now(),
      });
    }
  });

  /** Stop the entire coordinator (and all its workers). */
  socket.on('coordinator:stop', (payload: { taskId: string }) => {
    const coordinator = activeCoordinators.get(payload.taskId);
    if (coordinator) {
      coordinator.stopAll();
      socket.emit('agent:progress', {
        node: 'coordinator',
        message: '[coordinator] All workers stopped.',
        timestamp: Date.now(),
      });
    }
    // Also trigger the existing cancel mechanism
    const controller = activeTasks.get(payload.taskId);
    if (controller) controller.abort();
  });

  socket.on('disconnect', () => {
    console.log(`[Socket] Client disconnected: ${socket.id}`);
    activeSockets.delete(socket.id);
  });

  // ─── Clarify Mode Handlers ────────────────────────────────────

  /**
   * clarify:start — User submitted a task with Clarify Mode active.
   * Runs the clarifier agent to generate structured questions.
   */
  socket.on('clarify:start', async (payload: { taskId: string; prompt: string; useCoordinator?: boolean }) => {
    console.log(`[Clarify] Starting clarification for task: ${payload.taskId}`);

    try {
      // Load clarifier agent definition
      const clarifierPath = path.resolve(__dirname, '../../agents/clarifier.json');
      const clarifierDef = JSON.parse(fs.readFileSync(clarifierPath, 'utf-8'));

      // Run a single LLM call using the cheapest available model
      const { ModelRouter } = await import('./model-router.js');
      const llm = await ModelRouter.resolve({ maxCostTier: 'cheap', requiresToolCalling: false });

      const { HumanMessage, SystemMessage } = await import('@langchain/core/messages');
      const response = await llm.invoke([
        new SystemMessage(clarifierDef.systemPrompt),
        new HumanMessage(`Generate clarification questions for this task:\n\n${payload.prompt}`),
      ]);

      const raw = typeof response.content === 'string'
        ? response.content
        : JSON.stringify(response.content);

      // Strip markdown code fences if the model wrapped the JSON
      const jsonStr = raw.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();

      let questions: ClarifyQuestion[];
      try {
        questions = JSON.parse(jsonStr);
        if (!Array.isArray(questions)) throw new Error('Not an array');
      } catch (parseErr) {
        console.warn('[Clarify] Failed to parse questions JSON, falling back to direct run_task:', parseErr);
        socket.emit('agent:progress', {
          node: 'clarifier',
          message: '[Clarify] Could not generate questions — running task directly.',
          timestamp: Date.now(),
        });
        // Fall back: fire run_task directly
        socket.emit('clarify:fallback', { taskId: payload.taskId });
        return;
      }

      // Store session
      clarifySessions.set(payload.taskId, {
        taskId: payload.taskId,
        originalPrompt: payload.prompt,
        questions,
        answers: new Map(),
        useCoordinator: payload.useCoordinator ?? false,
      });

      console.log(`[Clarify] Generated ${questions.length} questions for task ${payload.taskId}`);

      // Emit each question one by one
      for (const q of questions) {
        socket.emit('clarify:question', q);
      }

    } catch (err: any) {
      console.error('[Clarify] Error during clarification:', err);
      socket.emit('clarify:fallback', { taskId: payload.taskId });
    }
  });

  /**
   * clarify:answer — User answered one clarification question.
   */
  socket.on('clarify:answer', (payload: { taskId: string; questionId: string; answer: unknown }) => {
    const session = clarifySessions.get(payload.taskId);
    if (!session) return;

    session.answers.set(payload.questionId, payload.answer);
    console.log(`[Clarify] Answer received for ${payload.questionId} (${session.answers.size}/${session.questions.length})`);

    // All questions answered — compile and emit summary
    if (session.answers.size >= session.questions.length) {
      const pairs = session.questions.map(q => ({
        question: q,
        answer: session.answers.get(q.id),
      }));

      // Build enriched prompt
      const answerLines = pairs.map(({ question: q, answer: a }) => {
        const label = q.question.replace(/\?$/, '');
        const value = Array.isArray(a) ? (a as string[]).join(', ') : String(a);
        return `- ${label}: ${value}`;
      }).join('\n');

      const enrichedPrompt =
        `[Original Task]\n${session.originalPrompt}\n\n[Clarified Requirements]\n${answerLines}`;

      socket.emit('clarify:summary', {
        taskId: session.taskId,
        originalPrompt: session.originalPrompt,
        pairs,
        enrichedPrompt,
        useCoordinator: session.useCoordinator,
      });

      console.log(`[Clarify] Summary emitted for task ${payload.taskId}`);
    }
  });

  /**
   * clarify:approve — User approved the spec summary.
   * The client handles emitting run_task/coordinator:run directly.
   * Server only needs to clean up the in-memory session.
   */
  socket.on('clarify:approve', (payload: { taskId: string }) => {
    clarifySessions.delete(payload.taskId);
    console.log(`[Clarify] Session approved and cleaned up: ${payload.taskId}`);
  });

  /**
   * clarify:cancel — User cancelled the clarification flow.
   */
  socket.on('clarify:cancel', (payload: { taskId: string }) => {
    clarifySessions.delete(payload.taskId);
    console.log(`[Clarify] Cancelled for task: ${payload.taskId}`);
  });

  // ─── Permission Events ─────────────────────────────────────────

  /**
   * permission:response — Dashboard user approved/denied a write/execute operation.
   */
  socket.on('permission:response', (payload: { requestId: string; decision: 'allow' | 'deny'; persist: boolean }) => {
    permissionEngine.resolve({
      requestId: payload.requestId,
      decision: payload.decision,
      persist: payload.persist ?? false,
    });

    if (payload.persist && payload.decision === 'allow') {
      // Re-broadcast updated rules to all clients
      io.emit('permissions:rules_updated', permissionEngine.listRules());
    }
  });

  /** Send current permission rules on connection. */
  socket.emit('permissions:rules', permissionEngine.listRules());

  // ─── Hook Events ─────────────────────────────────────────────

  /** Send current hooks on connection. */
  socket.emit('hooks:list', hookManager.list());

  // Send telemetry trace list to populate Debugger history browser
  socket.emit('telemetry:traces', telemetry.listTraces());
  socket.emit('telemetry:dir', telemetry.getTracesDir());
});

const PORT = process.env.PORT || 3001;

// Initialise agent registry before the server starts accepting connections
initAgentRegistry();

// Initialise hook manager (loads hooks.json + attaches event bus listeners)
hookManager.init((eventName, data) => {
  io.emit(eventName, data);
});

// Initialise telemetry — broadcast each TraceEvent to dashboard in real-time
telemetry.init((traceEvent) => {
  io.emit('telemetry:event', traceEvent);
});

// Forward hook:run_agent events into the socket layer as agent progress messages
eventBus.on('hook:run_agent', ({ agentId, prompt, taskId, triggeredBy }: any) => {
  console.log(`[Hook] run_agent triggered: ${agentId} (from hook ${triggeredBy})`);
  io.emit('agent:progress', {
    node: 'hook',
    message: `[Hook] Triggered agent '${agentId}' — ${prompt.slice(0, 80)}`,
    timestamp: Date.now(),
  });
});

// Forward permission requests to all dashboard clients
permissionEngine.on('permission:request', (request) => {
  io.emit('permission:request', request);
});

permissionEngine.on('rules:updated', (rules) => {
  io.emit('permissions:rules_updated', rules);
});

// Broadcast agent roster changes to all connected dashboard clients
onAgentRosterChange((agents) => {
  io.emit('agents:updated', agents);
});

server.listen(PORT, () => {
  console.log(`[Cortex] Backend running on http://localhost:${PORT}`);
  console.log(`[Cortex] Health check: http://localhost:${PORT}/health`);
  console.log(`[Cortex] Agents loaded: ${listAgents().map(a => a.id).join(', ')}`);
});
