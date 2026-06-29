import { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Cpu, Activity, FileEdit, Search, Globe, Shield, BarChart3,
  Bug, Palette, TestTube2, Puzzle, Users, Zap, Code2, BarChart2,
  Map, Eye, ShieldAlert, FileText,
} from "lucide-react";
import { useNavigate } from "react-router";
import { useCortex, type AgentInfo, type WorkerState } from "../socket";

// ─── Icon mapping ─────────────────────────────────────────────────
// Keys are lowercase-kebab versions of Lucide component names
// (the agent-registry normalizes PascalCase → kebab-case)

const ICON_MAP: Record<string, React.ReactNode> = {
  "cpu": <Cpu size={14} />,
  "activity": <Activity size={14} />,
  "file-edit": <FileEdit size={14} />,
  "search": <Search size={14} />,
  "globe": <Globe size={14} />,
  "shield": <Shield size={14} />,
  "shield-alert": <ShieldAlert size={14} />,
  "bar-chart": <BarChart3 size={14} />,
  "bar-chart2": <BarChart2 size={14} />,
  "bar-chart3": <BarChart3 size={14} />,
  "bug": <Bug size={14} />,
  "palette": <Palette size={14} />,
  "test-tube2": <TestTube2 size={14} />,
  "test-tube": <TestTube2 size={14} />,
  "puzzle": <Puzzle size={14} />,
  "users": <Users size={14} />,
  "zap": <Zap size={14} />,
  "code2": <Code2 size={14} />,
  "map": <Map size={14} />,
  "eye": <Eye size={14} />,
  "file-text": <FileText size={14} />,
};

function getIcon(iconName: string): React.ReactNode {
  return ICON_MAP[iconName] || <Cpu size={14} />;
}

// ─── Category color mapping ──────────────────────────────────────

const CATEGORY_COLORS: Record<string, string> = {
  orchestration: "#6366f1",
  planning: "#8b5cf6",
  implementation: "#3b82f6",
  research: "#06b6d4",
  documentation: "#10b981",
  quality: "#f59e0b",
  analysis: "#ec4899",
  security: "#ef4444",
  design: "#a855f7",
  testing: "#14b8a6",
};

function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] || "#3b82f6";
}

// ─── Terminal Output ─────────────────────────────────────────────

function TerminalOutput({ logs, isActive, color }: { logs: string[]; isActive: boolean; color: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const displayLogs = logs.slice(-5);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div
      ref={containerRef}
      className="mt-2 overflow-hidden space-y-0.5"
      style={{ fontFamily: "'Geist Mono', 'SF Mono', 'Fira Code', monospace", fontSize: "0.625rem" }}
    >
      {displayLogs.length === 0 && (
        <div className="text-zinc-700 flex items-center gap-1.5">
          <span className="text-zinc-700/40 select-none">$</span>
          <span>awaiting task...</span>
        </div>
      )}
      {displayLogs.map((line, idx) => (
        <div key={idx} className="flex items-start gap-1.5 leading-relaxed">
          <span style={{ color: `${color}40` }} className="select-none">$</span>
          <span className={`${idx === displayLogs.length - 1 && isActive ? "text-zinc-300" : "text-zinc-600"}`}>
            {line.length > 80 ? line.slice(0, 80) + "…" : line}
            {idx === displayLogs.length - 1 && isActive && (
              <motion.span
                animate={{ opacity: [1, 0] }}
                transition={{ duration: 0.8, repeat: Infinity }}
                className="inline-block w-1.5 h-3 ml-0.5 align-middle"
                style={{ backgroundColor: color }}
              />
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Agent Card ──────────────────────────────────────────────────

interface AgentCardProps {
  agent: AgentInfo;
  status: "active" | "processing" | "idle";
  logs: string[];
  tokens: number;
  latency: string;
}

function AgentCardComponent({ agent, status, logs, tokens, latency }: AgentCardProps) {
  const isActive = status === "active" || status === "processing";
  const navigate = useNavigate();
  const color = getCategoryColor(agent.category);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.96 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="relative group"
    >
      <div className="h-full rounded-2xl bg-zinc-900/70 border border-white/[0.06] p-3.5 flex flex-col overflow-hidden backdrop-blur-sm relative hover:border-white/[0.12] transition-colors duration-300">
        {/* Active shimmer */}
        {isActive && (
          <motion.div
            className="absolute inset-0 rounded-2xl pointer-events-none"
            animate={{
              boxShadow: [
                `inset 0 0 0 1px ${color}00`,
                `inset 0 0 0 1px ${color}30`,
                `inset 0 0 0 1px ${color}00`,
              ],
            }}
            transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
          />
        )}

        {/* Header */}
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <span style={{ color }}>{getIcon(agent.icon)}</span>
            <span className="text-zinc-500 uppercase tracking-wider" style={{ fontSize: "0.5625rem" }}>
              {agent.category}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div
              className="w-1.5 h-1.5 rounded-full transition-all duration-500"
              style={{
                backgroundColor: isActive ? color : "#52525b",
                boxShadow: isActive ? `0 0 8px ${color}60` : "none",
              }}
            />
            <span className="text-zinc-600" style={{ fontSize: "0.5625rem" }}>
              {status}
            </span>
          </div>
        </div>

        <h3
          className="text-zinc-200 mb-1.5 truncate"
          style={{ fontFamily: "'Geist Mono', monospace", fontSize: "0.75rem" }}
        >
          {agent.displayName}
        </h3>

        <p className="text-zinc-600 mb-2 line-clamp-1" style={{ fontSize: "0.5625rem", lineHeight: "1.4" }}>
          {agent.description}
        </p>

        {/* Stats row */}
        <div className="flex gap-4 mb-1">
          <div>
            <span className="text-zinc-600 block uppercase tracking-wider" style={{ fontSize: "0.5rem" }}>
              Tokens
            </span>
            <span className="text-zinc-400" style={{ fontSize: "0.6875rem", fontFamily: "'Geist Mono', monospace" }}>
              {tokens > 0 ? tokens.toLocaleString() : "—"}
            </span>
          </div>
          <div>
            <span className="text-zinc-600 block uppercase tracking-wider" style={{ fontSize: "0.5rem" }}>
              Latency
            </span>
            <span className="text-zinc-400" style={{ fontSize: "0.6875rem", fontFamily: "'Geist Mono', monospace" }}>
              {latency}
            </span>
          </div>
          {agent.custom && (
            <div className="ml-auto">
              <span className="px-1.5 py-0.5 rounded text-[0.5rem] bg-violet-500/10 text-violet-400 border border-violet-500/20 uppercase tracking-wider">
                Custom
              </span>
            </div>
          )}
        </div>

        {/* Terminal */}
        <div className="flex-1 min-h-0">
          <TerminalOutput logs={logs} isActive={isActive} color={color} />
        </div>

        {/* Debug link */}
        <button
          onClick={() => navigate("/debug")}
          className="mt-2 w-full text-center py-1 rounded-lg border border-white/[0.04] text-zinc-600 hover:text-zinc-300 hover:border-white/[0.12] transition-all duration-200 opacity-0 group-hover:opacity-100"
          style={{ fontSize: "0.5rem", fontFamily: "'Geist Mono', monospace", letterSpacing: "0.06em" }}
        >
          INSPECT TRACE →
        </button>
      </div>
    </motion.div>
  );
}

// ─── Worker Pill ─────────────────────────────────────────────────

function WorkerPill({ worker, onStop }: { worker: WorkerState; onStop: () => void }) {
  const statusColors: Record<string, string> = {
    pending: "#a1a1aa",
    running: "#3b82f6",
    completed: "#10b981",
    failed: "#ef4444",
    stopped: "#f59e0b",
  };
  const c = statusColors[worker.status] || "#a1a1aa";

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-900/80 border border-white/[0.06]"
    >
      <div
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: c, boxShadow: worker.status === "running" ? `0 0 8px ${c}60` : "none" }}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-zinc-300 truncate" style={{ fontSize: "0.6875rem", fontFamily: "'Geist Mono', monospace" }}>
            {worker.agentId}
          </span>
          <span className="text-zinc-600" style={{ fontSize: "0.5625rem" }}>
            {worker.description.slice(0, 40)}{worker.description.length > 40 ? "…" : ""}
          </span>
        </div>
        <div className="flex items-center gap-3 mt-0.5" style={{ fontSize: "0.5rem" }}>
          <span className="text-zinc-500">{worker.tokens.toLocaleString()} tok</span>
          <span className="text-zinc-500">{worker.toolCallCount} tools</span>
          {worker.endTime && (
            <span className="text-zinc-500">{worker.endTime - worker.startTime}ms</span>
          )}
        </div>
      </div>
      {worker.status === "running" && (
        <button
          onClick={onStop}
          className="text-zinc-500 hover:text-rose-400 transition-colors"
          style={{ fontSize: "0.5625rem" }}
        >
          ■
        </button>
      )}
    </motion.div>
  );
}

// ─── Main Component ──────────────────────────────────────────────

export function BentoVisualizer() {
  const { activeAgent, progressMessages, isRunning, toolCalls, traceHistory, agents, workers, stopWorker } = useCortex();
  const [agentLogs, setAgentLogs] = useState<Record<string, string[]>>({});
  const [agentTokens, setAgentTokens] = useState<Record<string, number>>({});
  const [agentLatency, setAgentLatency] = useState<Record<string, string>>({});

  // Build status map
  const agentStatuses = useMemo(() => {
    const map: Record<string, "active" | "processing" | "idle"> = {};
    for (const a of agents) {
      if (a.id === activeAgent) map[a.id] = "active";
      else if (isRunning && agentLogs[a.id]?.length) map[a.id] = "processing";
      else map[a.id] = "idle";
    }
    return map;
  }, [agents, activeAgent, isRunning, agentLogs]);

  // Feed progress messages to the right agent log
  useEffect(() => {
    if (progressMessages.length === 0) return;
    const latest = progressMessages[progressMessages.length - 1];
    if (!latest) return;

    setAgentLogs((prev) => ({
      ...prev,
      [latest.node]: [...(prev[latest.node] || []), latest.message].slice(-10),
    }));
  }, [progressMessages.length]);

  // Feed tool calls to the right agent log
  useEffect(() => {
    if (toolCalls.length === 0) return;
    const latest = toolCalls[toolCalls.length - 1];
    if (!latest) return;

    setAgentLogs((prev) => ({
      ...prev,
      [latest.node]: [
        ...(prev[latest.node] || []),
        `⚡ ${latest.tool} → ${latest.output.substring(0, 50)}${latest.output.length > 50 ? "…" : ""} (${latest.duration}ms)`,
      ].slice(-10),
    }));
    setAgentLatency((prev) => ({ ...prev, [latest.node]: `${latest.duration}ms` }));
  }, [toolCalls.length]);

  // Update tokens from traces
  useEffect(() => {
    if (traceHistory.length === 0) return;
    const latest = traceHistory[traceHistory.length - 1];
    if (latest.name.endsWith(".message") || latest.name.startsWith("tool.")) {
      const agentName = latest.name.split(".")[0];
      setAgentTokens((prev) => ({
        ...prev,
        [agentName]: (prev[agentName] || 0) + (latest.tokens || 0),
      }));
      if (latest.name.startsWith("tool.")) {
        setAgentLatency((prev) => ({ ...prev, [agentName]: latest.duration }));
      }
    }
  }, [traceHistory]);

  // Reset when a new task starts
  useEffect(() => {
    if (isRunning && (activeAgent === "router" || activeAgent === "coordinator")) {
      setAgentLogs({});
      setAgentTokens({});
      setAgentLatency({});
    }
  }, [isRunning, activeAgent]);

  const activeCount = Object.values(agentStatuses).filter((s) => s !== "idle").length;
  const hasWorkers = workers.length > 0;

  return (
    <div className="h-full flex flex-col" style={{ fontFamily: "'Satoshi', sans-serif" }}>
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="text-zinc-300 tracking-tight" style={{ fontSize: "0.8125rem" }}>
            Agent Grid
          </span>
          <span
            className={`${activeCount > 0 ? "text-blue-400 bg-blue-500/10" : "text-zinc-600 bg-zinc-800/50"} px-2 py-0.5 rounded-md transition-colors`}
            style={{ fontSize: "0.625rem", fontFamily: "'Geist Mono', monospace" }}
          >
            {agents.length} agents · {activeCount > 0 ? `${activeCount} active` : "idle"}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <div
            className={`w-1.5 h-1.5 rounded-full transition-all duration-500 ${
              isRunning
                ? "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.5)] animate-pulse"
                : "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.4)]"
            }`}
          />
          <span className="text-zinc-500" style={{ fontSize: "0.625rem" }}>
            {isRunning ? "Executing" : "Nominal"}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {/* Agent Grid — dynamic 4-column grid */}
        <AnimatePresence mode="popLayout">
          <div className="grid grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2.5">
            {agents.map((agent) => (
              <AgentCardComponent
                key={agent.id}
                agent={agent}
                status={agentStatuses[agent.id] || "idle"}
                logs={agentLogs[agent.id] || []}
                tokens={agentTokens[agent.id] || 0}
                latency={agentLatency[agent.id] || "—"}
              />
            ))}
          </div>
        </AnimatePresence>

        {/* Workers panel (shown during coordinator mode) */}
        {hasWorkers && (
          <div className="mt-4">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <div className="flex items-center gap-2">
                <Users size={12} className="text-violet-400" />
                <span className="text-zinc-400" style={{ fontSize: "0.6875rem" }}>
                  Active Workers
                </span>
                <span className="text-zinc-600 bg-zinc-800/60 px-1.5 py-0.5 rounded" style={{ fontSize: "0.5625rem" }}>
                  {workers.filter((w) => w.status === "running").length}/{workers.length}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <AnimatePresence>
                {workers.map((w) => (
                  <WorkerPill key={w.workerId} worker={w} onStop={() => stopWorker(w.workerId)} />
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Empty state */}
        {agents.length === 0 && (
          <div className="flex items-center justify-center h-48">
            <div className="text-center">
              <div className="w-10 h-10 rounded-xl bg-zinc-800/60 border border-white/[0.06] flex items-center justify-center mx-auto mb-3">
                <Cpu size={18} className="text-zinc-600" />
              </div>
              <p className="text-zinc-500" style={{ fontSize: "0.75rem" }}>
                Connecting to agent registry...
              </p>
              <p className="text-zinc-700 mt-1" style={{ fontSize: "0.625rem" }}>
                Ensure the backend is running on port 3001
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}