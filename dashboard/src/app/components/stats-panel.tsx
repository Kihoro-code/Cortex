import { motion } from "motion/react";
import { useCortex } from "../socket";

const MONO = "'IBM Plex Mono', 'Geist Mono', monospace";

export function StatsPanel() {
  const { stats, checkpoints, toolCalls, isRunning } = useCortex();

  const totalTokens = stats?.totalTokens ?? checkpoints.reduce((sum, c) => sum + c.tokens, 0);
  const llmCalls = stats?.llmCalls ?? checkpoints.filter((c) => c.name.includes(".message")).length;
  const tcCount = stats?.toolCalls ?? toolCalls.length;
  const errors = stats?.errors ?? checkpoints.filter((c) => c.status === "error").length;
  const warnings = stats?.warnings ?? checkpoints.filter((c) => c.status === "warning").length;
  const totalLatency = stats?.totalLatency ?? 0;

  const metrics = [
    { label: "Total Latency", value: totalLatency > 0 ? `${totalLatency.toLocaleString()}ms` : "—", sub: isRunning ? "in progress" : "complete", status: isRunning ? "warn" : "normal" as const },
    { label: "LLM Calls", value: String(llmCalls), sub: totalLatency > 0 && llmCalls > 0 ? `avg ${Math.round(totalLatency / llmCalls)}ms` : "—", status: "normal" as const },
    { label: "Total Tokens", value: totalTokens > 1000 ? `${(totalTokens / 1000).toFixed(1)}k` : String(totalTokens), sub: "all agents", status: "normal" as const },
    { label: "Tool Calls", value: String(tcCount), sub: `${warnings > 0 ? warnings + " warn" : "all ok"}`, status: warnings > 0 ? "warn" : "normal" as const },
    { label: "Checkpoints", value: String(checkpoints.length), sub: `${checkpoints.filter(c => c.status === "success").length} ok`, status: "good" as const },
    { label: "Errors", value: String(errors), sub: errors > 0 ? "needs attention" : "clean", status: errors > 0 ? "warn" : "good" as const },
  ];

  const isEmpty = checkpoints.length === 0 && !stats;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-2.5 py-1.5 border-b border-zinc-800/60 flex items-center justify-between">
        <span
          className="text-zinc-500"
          style={{ fontSize: "0.625rem", fontFamily: MONO, letterSpacing: "0.08em", textTransform: "uppercase" }}
        >
          Run Stats
        </span>
        <span className="text-zinc-600" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
          {isRunning ? "⏳ running" : checkpoints.length > 0 ? "✓ complete" : "idle"}
        </span>
      </div>

      {isEmpty ? (
        <div className="flex-1 flex items-center justify-center">
          <span className="text-zinc-700" style={{ fontSize: "0.75rem" }}>
            No stats yet — run a task first
          </span>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {/* Metrics Grid */}
          <div className="grid grid-cols-2 divide-x divide-zinc-800/40">
            {metrics.map((m, i) => (
              <div
                key={m.label}
                className={`px-2.5 py-2 ${i >= 2 ? "border-t border-zinc-800/40" : ""}`}
              >
                <div
                  className="text-zinc-600 mb-0.5"
                  style={{ fontSize: "0.5625rem", fontFamily: MONO, textTransform: "uppercase", letterSpacing: "0.06em" }}
                >
                  {m.label}
                </div>
                <div
                  className={`${
                    m.status === "good"
                      ? "text-emerald-400"
                      : m.status === "warn"
                      ? "text-amber-400"
                      : "text-zinc-100"
                  }`}
                  style={{ fontSize: "1.125rem", fontFamily: MONO, lineHeight: "1.2" }}
                >
                  {m.value}
                </div>
                {m.sub && (
                  <div className="text-zinc-600 mt-0.5" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                    {m.sub}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Execution Timeline */}
          {checkpoints.length > 0 && (
            <div className="px-2.5 py-2 border-t border-zinc-800/40">
              <div
                className="text-zinc-600 mb-1.5"
                style={{ fontSize: "0.5625rem", fontFamily: MONO, textTransform: "uppercase", letterSpacing: "0.08em" }}
              >
                Execution Timeline
              </div>
              <div className="flex gap-px h-3 rounded-sm overflow-hidden">
                {checkpoints.map((cp, i) => {
                  const dur = parseInt(cp.duration) || 1;
                  const totalDur = checkpoints.reduce((s, c) => s + (parseInt(c.duration) || 1), 0);
                  const pct = Math.max((dur / totalDur) * 100, 2);
                  const color =
                    cp.status === "error"
                      ? "bg-red-600"
                      : cp.status === "warning"
                      ? "bg-amber-600"
                      : cp.name.startsWith("tool.")
                      ? "bg-zinc-600"
                      : "bg-emerald-600";

                  return (
                    <motion.div
                      key={cp.id}
                      className={`${color} h-full`}
                      style={{ width: `${pct}%` }}
                      title={`${cp.name}: ${cp.duration}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.3, delay: i * 0.03 }}
                    />
                  );
                })}
              </div>
              <div className="flex justify-between mt-1">
                <span className="text-zinc-700" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
                  0ms
                </span>
                <span className="text-zinc-700" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
                  {totalLatency > 0 ? `${totalLatency.toLocaleString()}ms` : "—"}
                </span>
              </div>
            </div>
          )}

          {/* Token Breakdown by checkpoint */}
          {checkpoints.filter(c => c.tokens > 0).length > 0 && (
            <div className="px-2.5 py-2 border-t border-zinc-800/40">
              <div
                className="text-zinc-600 mb-1"
                style={{ fontSize: "0.5625rem", fontFamily: MONO, textTransform: "uppercase", letterSpacing: "0.08em" }}
              >
                Token Breakdown
              </div>
              {checkpoints
                .filter((c) => c.tokens > 0)
                .slice(0, 8)
                .map((cp) => {
                  const pct = totalTokens > 0 ? Math.round((cp.tokens / totalTokens) * 100) : 0;
                  return (
                    <div key={cp.id} className="flex items-center gap-2 py-0.5">
                      <span className="text-zinc-600 w-28 shrink-0 truncate" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                        {cp.name}
                      </span>
                      <div className="flex-1 h-1 bg-zinc-900 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-600/60 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-zinc-500 w-10 text-right shrink-0" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                        {cp.tokens.toLocaleString()}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
