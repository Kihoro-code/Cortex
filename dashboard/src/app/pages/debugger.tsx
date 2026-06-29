import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Clock, Cpu, Zap, AlertTriangle, FileJson, Trash2,
  ChevronRight, Activity, BarChart3,
} from "lucide-react";
import { useCortex, type TraceMeta, type TelemetryEvent, type TraceCheckpoint } from "../socket";

// ─── Trace File Browser ──────────────────────────────────────────

function TraceFileBrowser({ traces, onSelect }: { traces: TraceMeta[]; onSelect: (taskId: string) => void }) {
  const [deleting, setDeleting] = useState<string | null>(null);

  const handleDelete = async (taskId: string) => {
    setDeleting(taskId);
    try {
      await fetch(`http://localhost:3001/api/traces/${taskId}`, { method: "DELETE" });
    } catch {}
    setDeleting(null);
  };

  if (traces.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <FileJson size={24} className="text-zinc-700 mx-auto mb-2" />
          <p className="text-zinc-600" style={{ fontSize: "0.6875rem" }}>No trace history</p>
          <p className="text-zinc-700 mt-0.5" style={{ fontSize: "0.5625rem" }}>Run a task to generate traces</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1 p-2">
      {traces.map((t) => (
        <motion.button
          key={t.taskId}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          onClick={() => onSelect(t.taskId)}
          className="w-full text-left p-2.5 rounded-xl bg-zinc-900/50 border border-white/[0.04] hover:border-white/[0.1] transition-all group"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-zinc-300 truncate" style={{ fontSize: "0.6875rem", fontFamily: "'Geist Mono', monospace" }}>
              {t.taskId.length > 20 ? t.taskId.slice(0, 20) + "…" : t.taskId}
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); handleDelete(t.taskId); }}
              className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-rose-400 transition-all"
              disabled={deleting === t.taskId}
            >
              <Trash2 size={10} />
            </button>
          </div>
          <div className="flex items-center gap-3" style={{ fontSize: "0.5625rem" }}>
            <span className="text-zinc-600">
              {new Date(t.createdAt).toLocaleTimeString()}
            </span>
            <span className="text-zinc-600">{t.eventCount} events</span>
            {t.summary && (
              <>
                <span className="text-zinc-500">{t.summary.totalTokens.toLocaleString()} tok</span>
                <span className="text-zinc-500">{t.summary.totalDuration}ms</span>
                {t.summary.errors > 0 && (
                  <span className="text-rose-500">{t.summary.errors} err</span>
                )}
              </>
            )}
          </div>
        </motion.button>
      ))}
    </div>
  );
}

// ─── Telemetry Timeline ──────────────────────────────────────────

function TelemetryTimeline({ events }: { events: TelemetryEvent[] }) {
  const statusColors: Record<string, string> = {
    success: "#10b981",
    error: "#ef4444",
    warning: "#f59e0b",
    info: "#3b82f6",
  };

  if (events.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <Activity size={24} className="text-zinc-700 mx-auto mb-2" />
          <p className="text-zinc-600" style={{ fontSize: "0.6875rem" }}>No telemetry events yet</p>
          <p className="text-zinc-700 mt-0.5" style={{ fontSize: "0.5625rem" }}>Events stream during task execution</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-0.5 p-2 overflow-y-auto">
      <AnimatePresence initial={false}>
        {events.slice(-50).map((evt) => {
          const c = statusColors[evt.status || "info"] || "#3b82f6";
          return (
            <motion.div
              key={evt.id}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.15 }}
              className="flex items-start gap-2 py-1.5 px-2 rounded-lg hover:bg-zinc-800/30 transition-colors group"
            >
              <div className="w-1 h-1 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: c }} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-300 truncate" style={{ fontSize: "0.625rem", fontFamily: "'Geist Mono', monospace" }}>
                    {evt.event}
                  </span>
                  {evt.agentId && (
                    <span className="text-zinc-600" style={{ fontSize: "0.5625rem" }}>
                      {evt.agentId}
                    </span>
                  )}
                  {evt.duration !== undefined && (
                    <span className="text-zinc-600" style={{ fontSize: "0.5rem" }}>
                      {evt.duration}ms
                    </span>
                  )}
                  {evt.tokens !== undefined && evt.tokens > 0 && (
                    <span className="text-zinc-600" style={{ fontSize: "0.5rem" }}>
                      {evt.tokens} tok
                    </span>
                  )}
                </div>
              </div>
              <span className="text-zinc-700 shrink-0" style={{ fontSize: "0.5rem" }}>
                {new Date(evt.timestamp).toLocaleTimeString()}
              </span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

// ─── Checkpoint Tree ─────────────────────────────────────────────

function CheckpointTree({ checkpoints }: { checkpoints: TraceCheckpoint[] }) {
  const statusColors: Record<string, string> = {
    success: "#10b981",
    warning: "#f59e0b",
    error: "#ef4444",
    pending: "#a1a1aa",
  };

  if (checkpoints.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <BarChart3 size={24} className="text-zinc-700 mx-auto mb-2" />
          <p className="text-zinc-600" style={{ fontSize: "0.6875rem" }}>No checkpoints</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-0.5 p-2 overflow-y-auto">
      {checkpoints.map((cp) => {
        const c = statusColors[cp.status] || "#a1a1aa";
        return (
          <div
            key={cp.id}
            className="flex items-center gap-2 py-1.5 px-2 rounded-lg hover:bg-zinc-800/30 transition-colors"
            style={{ paddingLeft: `${(cp.depth || 0) * 12 + 8}px` }}
          >
            {(cp.depth || 0) > 0 && (
              <ChevronRight size={8} className="text-zinc-700" />
            )}
            <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: c }} />
            <span className="text-zinc-300 truncate flex-1" style={{ fontSize: "0.625rem", fontFamily: "'Geist Mono', monospace" }}>
              {cp.name}
            </span>
            <span className="text-zinc-600 shrink-0" style={{ fontSize: "0.5rem" }}>
              {cp.duration}
            </span>
            {cp.tokens > 0 && (
              <span className="text-zinc-600 shrink-0" style={{ fontSize: "0.5rem" }}>
                {cp.tokens} tok
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Stats Summary ───────────────────────────────────────────────

function StatsSummary() {
  const { stats, telemetryEvents } = useCortex();
  const recentTokens = telemetryEvents.reduce((s, e) => s + (e.tokens ?? 0), 0);

  const items = [
    { label: "LLM Calls", value: stats?.llmCalls ?? 0, icon: <Cpu size={11} /> },
    { label: "Tool Invocations", value: stats?.toolCalls ?? 0, icon: <Zap size={11} /> },
    { label: "Total Tokens", value: stats?.totalTokens ?? recentTokens, icon: <Activity size={11} /> },
    { label: "Errors", value: stats?.errors ?? 0, icon: <AlertTriangle size={11} />, isError: true },
    { label: "Duration", value: stats?.totalLatency ? `${stats.totalLatency}ms` : "—", icon: <Clock size={11} /> },
  ];

  return (
    <div className="grid grid-cols-5 gap-2 p-3">
      {items.map((item) => (
        <div key={item.label} className="rounded-xl bg-zinc-900/60 border border-white/[0.04] px-3 py-2.5 text-center">
          <div className="flex items-center justify-center gap-1.5 mb-1">
            <span className={item.isError ? "text-rose-500" : "text-zinc-500"}>{item.icon}</span>
          </div>
          <span
            className={`block ${item.isError && (item.value as number) > 0 ? "text-rose-400" : "text-zinc-200"}`}
            style={{ fontSize: "0.875rem", fontFamily: "'Geist Mono', monospace" }}
          >
            {typeof item.value === "number" ? item.value.toLocaleString() : item.value}
          </span>
          <span className="text-zinc-600 block uppercase tracking-wider" style={{ fontSize: "0.4375rem" }}>
            {item.label}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────

type Tab = "checkpoints" | "telemetry" | "history";

export function DebuggerPage() {
  const { checkpoints, telemetryEvents, traceFiles } = useCortex();
  const [activeTab, setActiveTab] = useState<Tab>("telemetry");
  const [selectedTrace, setSelectedTrace] = useState<string | null>(null);
  const [loadedEvents, setLoadedEvents] = useState<TelemetryEvent[]>([]);

  const handleTraceSelect = async (taskId: string) => {
    setSelectedTrace(taskId);
    try {
      const res = await fetch(`http://localhost:3001/api/traces/${taskId}`);
      const data = await res.json();
      setLoadedEvents((data.events || []) as TelemetryEvent[]);
      setActiveTab("telemetry");
    } catch {
      setLoadedEvents([]);
    }
  };

  const displayEvents = selectedTrace ? loadedEvents : telemetryEvents;

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "telemetry", label: "TELEMETRY", count: displayEvents.length },
    { id: "checkpoints", label: "CHECKPOINTS", count: checkpoints.length },
    { id: "history", label: "HISTORY", count: traceFiles.length },
  ];

  return (
    <div className="flex-1 flex flex-col overflow-hidden" style={{ fontFamily: "'Satoshi', sans-serif" }}>
      {/* Stats bar */}
      <StatsSummary />

      {/* Tab bar */}
      <div className="px-3 flex items-center gap-1 border-b border-white/[0.04]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => { setActiveTab(tab.id); if (tab.id !== "history") setSelectedTrace(null); }}
            className={`px-3 py-2 rounded-t-lg border-b-2 transition-colors ${
              activeTab === tab.id
                ? "border-blue-500 text-zinc-200"
                : "border-transparent text-zinc-600 hover:text-zinc-400"
            }`}
            style={{ fontSize: "0.5625rem", fontFamily: "'Geist Mono', monospace", letterSpacing: "0.06em" }}
          >
            {tab.label}
            {tab.count > 0 && (
              <span className="ml-1.5 text-zinc-600">({tab.count})</span>
            )}
          </button>
        ))}
        {selectedTrace && (
          <div className="ml-auto flex items-center gap-1.5">
            <span className="text-zinc-500" style={{ fontSize: "0.5625rem", fontFamily: "'Geist Mono', monospace" }}>
              viewing: {selectedTrace.slice(0, 12)}…
            </span>
            <button
              onClick={() => { setSelectedTrace(null); setLoadedEvents([]); }}
              className="text-zinc-600 hover:text-zinc-300 transition-colors"
              style={{ fontSize: "0.5625rem" }}
            >
              ✕ close
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === "telemetry" && <TelemetryTimeline events={displayEvents} />}
        {activeTab === "checkpoints" && <CheckpointTree checkpoints={checkpoints} />}
        {activeTab === "history" && <TraceFileBrowser traces={traceFiles} onSelect={handleTraceSelect} />}
      </div>
    </div>
  );
}
