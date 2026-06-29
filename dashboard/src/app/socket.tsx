import { io, Socket } from "socket.io-client";
import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from "react";

// ─── Socket Instance ─────────────────────────────────────────────

const BACKEND_URL = "http://localhost:3001";

export const socket: Socket = io(BACKEND_URL, {
  autoConnect: true,
  reconnection: true,
  reconnectionDelay: 2000,
  reconnectionAttempts: Infinity,
});

// ─── Types ───────────────────────────────────────────────────────

export interface TraceCheckpoint {
  id: string;
  name: string;
  status: "success" | "warning" | "error" | "pending";
  timestamp: string;
  duration: string;
  depth: number;
  tokens: number;
  data?: unknown;
}

export interface ToolCall {
  node: string;
  tool: string;
  input: Record<string, unknown>;
  output: string;
  duration: number;
  status: string;
  timestamp: number;
}

export interface AgentProgress {
  node: string;
  message: string;
  timestamp: number;
}

export interface RunStats {
  totalLatency: number;
  llmCalls: number;
  toolCalls: number;
  totalTokens: number;
  errors: number;
  warnings: number;
  checkpoints: number;
}

// Phase 1: Dynamic agent from registry
export interface AgentInfo {
  id: string;
  displayName: string;
  description: string;
  icon: string;
  category: string;
  model?: string;
  maxIterations: number;
  custom: boolean;
}

// Phase 2: Coordinator / Worker state
export interface WorkerState {
  workerId: string;
  agentId: string;
  taskId: string;
  description: string;
  status: "pending" | "running" | "completed" | "failed" | "stopped";
  startTime: number;
  endTime?: number;
  tokens: number;
  toolCallCount: number;
  result?: string;
  error?: string;
}

export interface CoordinatorEvent {
  type: string;
  taskId: string;
  workerId?: string;
  agentId?: string;
  message: string;
  data?: unknown;
  timestamp: number;
}

// Phase 4: Permission request
export interface PermissionRequest {
  id: string;
  action: string;
  tool: string;
  target: string;
  agentId: string;
  workerId?: string;
  description?: string;
  timestamp: number;
}

export interface PermissionRule {
  action: string;
  pattern: string;
  decision: string;
  persistent: boolean;
  addedAt: number;
}

// Phase 5: Hook definition
export interface HookDefinition {
  id: string;
  name: string;
  description?: string;
  event: string;
  action: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

// Phase 6: Telemetry
export interface TelemetryEvent {
  id: string;
  sessionId: string;
  timestamp: number;
  event: string;
  agentId?: string;
  workerId?: string;
  data: Record<string, unknown>;
  duration?: number;
  tokens?: number;
  status?: string;
}

export interface TraceMeta {
  taskId: string;
  filePath: string;
  createdAt: number;
  eventCount: number;
  summary?: {
    totalDuration: number;
    totalTokens: number;
    agentsUsed: string[];
    toolsCalled: number;
    errors: number;
    eventCount: number;
  };
}

// ─── Clarify Mode Types ──────────────────────────────────────────────

export type ClarifyQuestionType = "pick_one" | "pick_many" | "confirm" | "ask_text";

export interface ClarifyQuestion {
  id: string;
  type: ClarifyQuestionType;
  question: string;
  options?: string[];
  placeholder?: string;
  context?: string;
}

export interface ClarifyQAPair {
  question: ClarifyQuestion;
  answer: unknown;
}

export interface ClarifySummary {
  taskId: string;
  originalPrompt: string;
  pairs: ClarifyQAPair[];
  enrichedPrompt: string;
  useCoordinator: boolean;
}

// ─── Store ───────────────────────────────────────────────────────

export interface CortexState {
  connected: boolean;
  agents: AgentInfo[];
  isRunning: boolean;
  activeAgent: string | null;

  // Orchestrator
  progressMessages: AgentProgress[];

  // Debugger
  traceHistory: TraceCheckpoint[];
  checkpoints: TraceCheckpoint[];
  toolCalls: ToolCall[];
  stats: RunStats | null;

  // Phase 2: Workers
  workers: WorkerState[];
  coordinatorEvents: CoordinatorEvent[];

  // Phase 4: Permissions
  pendingPermissions: PermissionRequest[];
  permissionRules: PermissionRule[];

  // Phase 5: Hooks
  hooks: HookDefinition[];

  // Phase 6: Telemetry
  telemetryEvents: TelemetryEvent[];
  traceFiles: TraceMeta[];

  // Phase 8: Clarify Mode
  clarifyQuestions: ClarifyQuestion[];
  clarifySummary: ClarifySummary | null;
  isClarifying: boolean;

  // Actions
  runTask: (prompt: string, overrideTaskId?: string) => void;
  runCoordinator: (prompt: string, overrideTaskId?: string) => void;
  cancelTask: () => void;
  activeTaskId: string | null;
  setActiveTaskId: (id: string | null) => void;
  loadThreadMessages: (messages: string[]) => void;
  respondToPermission: (requestId: string, decision: "allow" | "deny", persist: boolean) => void;
  stopWorker: (workerId: string) => void;
  stopAllWorkers: () => void;
  coordinatorMode: boolean;
  setCoordinatorMode: (v: boolean) => void;
  // Clarify Mode actions
  startClarify: (prompt: string, useCoordinator?: boolean) => void;
  answerClarifyQuestion: (questionId: string, answer: unknown) => void;
  approveClarify: () => void;
  cancelClarify: () => void;
}

const defaultState: CortexState = {
  connected: false,
  agents: [],
  isRunning: false,
  activeAgent: null,
  progressMessages: [],
  traceHistory: [],
  checkpoints: [],
  toolCalls: [],
  stats: null,
  workers: [],
  coordinatorEvents: [],
  pendingPermissions: [],
  permissionRules: [],
  hooks: [],
  telemetryEvents: [],
  traceFiles: [],
  clarifyQuestions: [],
  clarifySummary: null,
  isClarifying: false,
  runTask: () => {},
  runCoordinator: () => {},
  cancelTask: () => {},
  activeTaskId: null,
  setActiveTaskId: () => {},
  loadThreadMessages: () => {},
  respondToPermission: () => {},
  stopWorker: () => {},
  stopAllWorkers: () => {},
  coordinatorMode: false,
  setCoordinatorMode: () => {},
  startClarify: () => {},
  answerClarifyQuestion: () => {},
  approveClarify: () => {},
  cancelClarify: () => {},
};

const CortexContext = createContext<CortexState>(defaultState);

export function CortexProvider({ children }: { children: ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [activeAgent, setActiveAgent] = useState<string | null>(null);
  const [progressMessages, setProgressMessages] = useState<AgentProgress[]>([]);
  const [traceHistory, setTraceHistory] = useState<TraceCheckpoint[]>([]);
  const [checkpoints, setCheckpoints] = useState<TraceCheckpoint[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [stats, setStats] = useState<RunStats | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [coordinatorMode, setCoordinatorMode] = useState(false);

  // Phase 2
  const [workers, setWorkers] = useState<WorkerState[]>([]);
  const [coordinatorEvents, setCoordinatorEvents] = useState<CoordinatorEvent[]>([]);

  // Phase 4
  const [pendingPermissions, setPendingPermissions] = useState<PermissionRequest[]>([]);
  const [permissionRules, setPermissionRules] = useState<PermissionRule[]>([]);

  // Phase 5
  const [hooks, setHooks] = useState<HookDefinition[]>([]);

  // Phase 6
  const [telemetryEvents, setTelemetryEvents] = useState<TelemetryEvent[]>([]);
  const [traceFiles, setTraceFiles] = useState<TraceMeta[]>([]);

  // Phase 8: Clarify Mode
  const [clarifyQuestions, setClarifyQuestions] = useState<ClarifyQuestion[]>([]);
  const [clarifySummary, setClarifySummary] = useState<ClarifySummary | null>(null);
  const [isClarifying, setIsClarifying] = useState(false);
  const clarifyTaskIdRef = useRef<string | null>(null);
  const clarifyCoordinatorRef = useRef(false);

  useEffect(() => {
    // Connection events
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("connection:status", (data: { connected: boolean; agents: AgentInfo[] }) => {
      setConnected(data.connected);
      setAgents(data.agents);
    });

    // Dynamic agent roster updates (Phase 1)
    socket.on("agents:updated", (data: AgentInfo[]) => {
      setAgents(data);
    });

    // Agent lifecycle
    socket.on("agent:started", (data: { activeAgent: string }) => {
      setIsRunning(true);
      setActiveAgent(data.activeAgent);
    });

    socket.on("agent:progress", (data: AgentProgress) => {
      setProgressMessages((prev) => [...prev, data]);
    });

    socket.on("agent:tool_call", (data: ToolCall) => {
      setToolCalls((prev) => [...prev, data]);
    });

    socket.on("agent:complete", () => {
      setIsRunning(false);
      setActiveAgent(null);
    });

    socket.on("agent:error", (data: { error: string; taskId: string }) => {
      setProgressMessages((prev) => [
        ...prev,
        { node: "system", message: `[Error] ${data.error}`, timestamp: Date.now() },
      ]);
      setIsRunning(false);
      setActiveAgent(null);
    });

    // Debugger trace
    socket.on("trace:history", (data: TraceCheckpoint[]) => {
      setTraceHistory(data);
      setCheckpoints(data);
    });

    socket.on("trace:checkpoint", (data: TraceCheckpoint) => {
      setTraceHistory((prev) => [...prev, data]);
      setCheckpoints((prev) => [...prev, data]);
    });

    // Stats
    socket.on("stats:update", (data: RunStats) => {
      setStats(data);
    });

    // ─── Phase 2: Coordinator/Worker events ────────────────────────

    socket.on("workers:snapshot", (data: WorkerState[]) => {
      setWorkers(data);
    });

    const coordinatorTypes = [
      "coordinator:started", "coordinator:plan", "coordinator:worker_spawned",
      "coordinator:worker_progress", "coordinator:worker_complete",
      "coordinator:synthesizing", "coordinator:done", "coordinator:error",
    ];
    for (const type of coordinatorTypes) {
      socket.on(type, (data: CoordinatorEvent) => {
        setCoordinatorEvents((prev) => [...prev, data]);
      });
    }

    // ─── Phase 4: Permission events ─────────────────────────────────

    socket.on("permission:request", (data: PermissionRequest) => {
      setPendingPermissions((prev) => [...prev, data]);
    });

    socket.on("permissions:rules", (data: PermissionRule[]) => {
      setPermissionRules(data);
    });

    socket.on("permissions:rules_updated", (data: PermissionRule[]) => {
      setPermissionRules(data);
    });

    // ─── Phase 5: Hook events ───────────────────────────────────────

    socket.on("hooks:list", (data: HookDefinition[]) => {
      setHooks(data);
    });

    socket.on("hook:notification", (data: { message: string; level: string }) => {
      // We can show these as toast notifications via sonner or similar
      console.log(`[Hook Notification:${data.level}] ${data.message}`);
    });

    // ─── Phase 6: Telemetry events ───────────────────────────────────

    socket.on("telemetry:event", (data: TelemetryEvent) => {
      setTelemetryEvents((prev) => [...prev.slice(-200), data]); // Keep last 200
    });

    socket.on("telemetry:traces", (data: TraceMeta[]) => {
      setTraceFiles(data);
    });

    // ─── Phase 8: Clarify Mode events ────────────────────────────────

    socket.on("clarify:question", (q: ClarifyQuestion) => {
      setClarifyQuestions((prev) => [...prev, q]);
      setIsClarifying(true);
    });

    socket.on("clarify:summary", (s: ClarifySummary) => {
      setClarifySummary(s);
      setClarifyQuestions([]);
    });

    // Fallback: clarifier failed, run task directly
    socket.on("clarify:fallback", (payload: { taskId: string }) => {
      setIsClarifying(false);
      setClarifyQuestions([]);
      setClarifySummary(null);
      // re-trigger run with original prompt stored in ref
      // The chat panel will handle this via a fallback message
    });

    return () => {
      socket.off("connect");
      socket.off("disconnect");
      socket.off("connection:status");
      socket.off("agents:updated");
      socket.off("agent:started");
      socket.off("agent:progress");
      socket.off("agent:tool_call");
      socket.off("agent:complete");
      socket.off("agent:error");
      socket.off("trace:history");
      socket.off("trace:checkpoint");
      socket.off("stats:update");
      socket.off("workers:snapshot");
      for (const type of coordinatorTypes) socket.off(type);
      socket.off("permission:request");
      socket.off("permissions:rules");
      socket.off("permissions:rules_updated");
      socket.off("hooks:list");
      socket.off("hook:notification");
      socket.off("telemetry:event");
      socket.off("telemetry:traces");
      socket.off("clarify:question");
      socket.off("clarify:summary");
      socket.off("clarify:fallback");
    };
  }, []);

  const loadThreadMessages = useCallback((messages: string[]) => {
    setProgressMessages(messages.map((m, i) => ({ node: 'history', message: m, timestamp: Date.now() - 1000 + i })));
    setTraceHistory([]);
    setCheckpoints([]);
    setToolCalls([]);
    setStats(null);
    setWorkers([]);
    setCoordinatorEvents([]);
    setTelemetryEvents([]);
  }, []);

  const runTask = useCallback((prompt: string, overrideTaskId?: string) => {
    const idToUse = overrideTaskId || activeTaskId || Date.now().toString();
    if (!overrideTaskId && !activeTaskId) setActiveTaskId(idToUse);
    setIsRunning(true);
    setActiveAgent("router");
    setProgressMessages([]);
    setWorkers([]);
    setCoordinatorEvents([]);
    setTelemetryEvents([]);
    socket.emit("run_task", { taskId: idToUse, prompt });
  }, [activeTaskId]);

  const runCoordinator = useCallback((prompt: string, overrideTaskId?: string) => {
    const idToUse = overrideTaskId || activeTaskId || Date.now().toString();
    if (!overrideTaskId && !activeTaskId) setActiveTaskId(idToUse);
    setIsRunning(true);
    setActiveAgent("coordinator");
    setProgressMessages([]);
    setWorkers([]);
    setCoordinatorEvents([]);
    setTelemetryEvents([]);
    socket.emit("coordinator:run", { taskId: idToUse, prompt });
  }, [activeTaskId]);

  const cancelTask = useCallback(() => {
    if (activeTaskId) {
      socket.emit("cancel_task", { taskId: activeTaskId });
      socket.emit("coordinator:stop", { taskId: activeTaskId });
    }
  }, [activeTaskId]);

  const respondToPermission = useCallback((requestId: string, decision: "allow" | "deny", persist: boolean) => {
    socket.emit("permission:response", { requestId, decision, persist });
    setPendingPermissions((prev) => prev.filter((p) => p.id !== requestId));
  }, []);

  const stopWorker = useCallback((workerId: string) => {
    if (activeTaskId) {
      socket.emit("coordinator:stop_worker", { taskId: activeTaskId, workerId });
    }
  }, [activeTaskId]);

  const stopAllWorkers = useCallback(() => {
    if (activeTaskId) {
      socket.emit("coordinator:stop", { taskId: activeTaskId });
    }
  }, [activeTaskId]);

  // ─── Clarify Mode Actions ───────────────────────────────────────

  const startClarify = useCallback((prompt: string, useCoordinator = false) => {
    const taskId = activeTaskId || Date.now().toString();
    if (!activeTaskId) setActiveTaskId(taskId);
    clarifyTaskIdRef.current = taskId;
    clarifyCoordinatorRef.current = useCoordinator;
    setClarifyQuestions([]);
    setClarifySummary(null);
    setIsClarifying(true);
    socket.emit("clarify:start", { taskId, prompt, useCoordinator });
  }, [activeTaskId]);

  const answerClarifyQuestion = useCallback((questionId: string, answer: unknown) => {
    const taskId = clarifyTaskIdRef.current;
    if (!taskId) return;
    socket.emit("clarify:answer", { taskId, questionId, answer });
  }, []);

  const approveClarify = useCallback(() => {
    if (!clarifySummary) return;
    const { taskId, enrichedPrompt, useCoordinator } = clarifySummary;

    // Tell server to clean up the clarify session
    socket.emit("clarify:approve", { taskId });

    // Reset clarify UI state
    setClarifySummary(null);
    setClarifyQuestions([]);
    setIsClarifying(false);
    setIsRunning(true);
    setActiveAgent(useCoordinator ? "coordinator" : "router");
    setProgressMessages([]);
    setWorkers([]);
    setCoordinatorEvents([]);
    setTelemetryEvents([]);

    // Directly kick off the task with the enriched prompt
    if (useCoordinator) {
      socket.emit("coordinator:run", { taskId, prompt: enrichedPrompt });
    } else {
      socket.emit("run_task", { taskId, prompt: enrichedPrompt });
    }
  }, [clarifySummary]);

  const cancelClarify = useCallback(() => {
    const taskId = clarifyTaskIdRef.current;
    if (taskId) socket.emit("clarify:cancel", { taskId });
    setClarifyQuestions([]);
    setClarifySummary(null);
    setIsClarifying(false);
    clarifyTaskIdRef.current = null;
  }, []);

  return (
    <CortexContext.Provider
      value={{
        connected, agents, isRunning, activeAgent,
        progressMessages, traceHistory, checkpoints, toolCalls, stats,
        workers, coordinatorEvents,
        pendingPermissions, permissionRules,
        hooks,
        telemetryEvents, traceFiles,
        clarifyQuestions, clarifySummary, isClarifying,
        runTask, runCoordinator, cancelTask,
        activeTaskId, setActiveTaskId, loadThreadMessages,
        respondToPermission, stopWorker, stopAllWorkers,
        coordinatorMode, setCoordinatorMode,
        startClarify, answerClarifyQuestion, approveClarify, cancelClarify,
      }}
    >
      {children}
    </CortexContext.Provider>
  );
}

export function useCortex() {
  return useContext(CortexContext);
}
