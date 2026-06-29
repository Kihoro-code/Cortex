import { CheckCircle2, AlertTriangle, XCircle, Clock, ChevronRight } from "lucide-react";
import { useCortex, type TraceCheckpoint } from "../socket";
import { useState } from "react";

const statusIcon = (s: TraceCheckpoint["status"]) => {
  switch (s) {
    case "success": return <CheckCircle2 size={10} className="text-emerald-500 shrink-0" />;
    case "warning": return <AlertTriangle size={10} className="text-amber-500 shrink-0" />;
    case "error": return <XCircle size={10} className="text-red-500 shrink-0" />;
    case "pending": return <Clock size={10} className="text-zinc-500 shrink-0 animate-pulse" />;
  }
};

interface Props {
  selected: string;
  onSelect: (id: string) => void;
}

export function CheckpointSidebar({ selected, onSelect }: Props) {
  const { checkpoints } = useCortex();
  const [sortBy, setSortBy] = useState<"time" | "status">("time");

  const sorted = [...checkpoints].sort((a, b) => {
    if (sortBy === "status") {
      const order = { error: 0, warning: 1, pending: 2, success: 3 };
      return order[a.status] - order[b.status];
    }
    return 0;
  });

  return (
    <div className="h-full flex flex-col bg-zinc-950 border-r border-zinc-800/60">
      {/* Header */}
      <div className="px-2.5 py-1.5 border-b border-zinc-800/60 flex items-center justify-between">
        <span className="text-zinc-500" style={{ fontSize: "0.625rem", fontFamily: "var(--font-mono)", letterSpacing: "0.08em", textTransform: "uppercase" }}>
          Execution Graph
        </span>
        <div className="flex gap-0.5">
          {(["time", "status"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSortBy(s)}
              className={`px-1.5 py-0.5 rounded text-zinc-500 hover:text-zinc-300 transition-colors ${sortBy === s ? "bg-zinc-800/80 text-zinc-300" : ""}`}
              style={{ fontSize: "0.5625rem", fontFamily: "var(--font-mono)", textTransform: "uppercase" }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Count */}
      <div className="px-2.5 py-1 border-b border-zinc-800/40 flex items-center gap-1.5">
        <span className="text-zinc-600" style={{ fontSize: "0.5625rem", fontFamily: "var(--font-mono)" }}>
          {checkpoints.length} checkpoints
        </span>
        <span className="text-emerald-600" style={{ fontSize: "0.5625rem", fontFamily: "var(--font-mono)" }}>
          {checkpoints.filter((c) => c.status === "success").length} ok
        </span>
        <span className="text-red-600" style={{ fontSize: "0.5625rem", fontFamily: "var(--font-mono)" }}>
          {checkpoints.filter((c) => c.status === "error").length} err
        </span>
      </div>

      {/* Empty state */}
      {checkpoints.length === 0 && (
        <div className="flex-1 flex items-center justify-center">
          <span className="text-zinc-700" style={{ fontSize: "0.75rem" }}>
            Run a task to see trace data
          </span>
        </div>
      )}

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {sorted.map((cp) => (
          <button
            key={cp.id}
            onClick={() => onSelect(cp.id)}
            className={`w-full text-left px-2.5 py-1 border-b border-zinc-800/30 flex items-center gap-1.5 hover:bg-zinc-900/60 transition-colors ${
              selected === cp.id ? "bg-zinc-900/80 border-l-2 border-l-emerald-500" : "border-l-2 border-l-transparent"
            }`}
          >
            <div style={{ paddingLeft: `${cp.depth * 8}px` }} className="flex items-center gap-1.5 min-w-0 flex-1">
              {statusIcon(cp.status)}
              <span
                className={`truncate ${selected === cp.id ? "text-zinc-200" : "text-zinc-400"}`}
                style={{ fontSize: "0.6875rem", fontFamily: "var(--font-mono)" }}
              >
                {cp.name}
              </span>
            </div>
            <span className="text-zinc-600 shrink-0" style={{ fontSize: "0.5625rem", fontFamily: "var(--font-mono)" }}>
              {cp.duration}
            </span>
            {selected === cp.id && <ChevronRight size={8} className="text-zinc-600 shrink-0" />}
          </button>
        ))}
      </div>
    </div>
  );
}
