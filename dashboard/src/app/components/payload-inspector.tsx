import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { useCortex } from "../socket";

const MONO = "'IBM Plex Mono', 'Geist Mono', monospace";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="p-0.5 text-zinc-600 hover:text-zinc-400 transition-colors"
    >
      {copied ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
    </button>
  );
}

function JsonBlock({ data, maxHeight = "none" }: { data: unknown; maxHeight?: string }) {
  const json = JSON.stringify(data, null, 2);
  return (
    <div className="relative group">
      <div className="absolute top-0.5 right-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
        <CopyButton text={json} />
      </div>
      <pre
        className="text-zinc-400 overflow-auto whitespace-pre"
        style={{ fontSize: "0.625rem", fontFamily: MONO, lineHeight: "1.5", maxHeight }}
      >
        {json}
      </pre>
    </div>
  );
}

type Tab = "progress" | "tools" | "checkpoints";

export function PayloadInspector() {
  const { progressMessages, toolCalls, checkpoints } = useCortex();
  const [tab, setTab] = useState<Tab>("tools");

  const isEmpty = progressMessages.length === 0 && toolCalls.length === 0 && checkpoints.length === 0;

  return (
    <div className="h-full flex flex-col">
      {/* Tabs */}
      <div className="flex border-b border-zinc-800/60">
        {([
          ["progress", "Agent Progress"],
          ["tools", "Tool Calls"],
          ["checkpoints", "Checkpoints"],
        ] as [Tab, string][]).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 border-b-[1.5px] transition-colors ${
              tab === key
                ? "border-emerald-500 text-zinc-200"
                : "border-transparent text-zinc-600 hover:text-zinc-400"
            }`}
            style={{ fontSize: "0.625rem", fontFamily: MONO, letterSpacing: "0.05em", textTransform: "uppercase" }}
          >
            {label}
            {key === "tools" && (
              <span className="ml-1.5 text-zinc-600">{toolCalls.length}</span>
            )}
            {key === "progress" && (
              <span className="ml-1.5 text-zinc-600">{progressMessages.length}</span>
            )}
            {key === "checkpoints" && (
              <span className="ml-1.5 text-zinc-600">{checkpoints.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {isEmpty && (
          <div className="flex items-center justify-center h-full">
            <span className="text-zinc-700" style={{ fontSize: "0.8125rem" }}>
              Run a task from the Orchestrator to see trace data here
            </span>
          </div>
        )}

        {tab === "progress" && progressMessages.length > 0 && (
          <div className="divide-y divide-zinc-800/40">
            {progressMessages.map((pm, i) => (
              <div key={i} className="p-2.5">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-zinc-600" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                    [{i}]
                  </span>
                  <span className="text-emerald-400" style={{ fontSize: "0.6875rem", fontFamily: MONO }}>
                    {pm.node}
                  </span>
                  <span className="text-zinc-600 ml-auto" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                    {new Date(pm.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <div className="pl-3 border-l border-zinc-800/50">
                  <pre className="text-zinc-400 whitespace-pre-wrap" style={{ fontSize: "0.6875rem", fontFamily: MONO, lineHeight: "1.6" }}>
                    {pm.message}
                  </pre>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "tools" && toolCalls.length > 0 && (
          <div className="divide-y divide-zinc-800/40">
            {toolCalls.map((tc, i) => (
              <div key={i} className="p-2.5">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-zinc-600" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                    [{i}]
                  </span>
                  <span className="text-emerald-400" style={{ fontSize: "0.6875rem", fontFamily: MONO }}>
                    {tc.tool}
                  </span>
                  <span
                    className={`px-1 py-0 rounded ${
                      tc.status === "completed" ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500"
                    }`}
                    style={{ fontSize: "0.5625rem", fontFamily: MONO }}
                  >
                    {tc.status}
                  </span>
                  <span className="text-zinc-600" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                    via {tc.node}
                  </span>
                  <span className="text-zinc-600 ml-auto" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                    {tc.duration}ms
                  </span>
                </div>
                <div className="pl-3 border-l border-zinc-800/50">
                  <span className="text-zinc-600 block mb-0.5" style={{ fontSize: "0.5625rem", fontFamily: MONO, textTransform: "uppercase" }}>
                    input
                  </span>
                  <JsonBlock data={tc.input} />
                  <span className="text-zinc-600 block mb-0.5 mt-1" style={{ fontSize: "0.5625rem", fontFamily: MONO, textTransform: "uppercase" }}>
                    output
                  </span>
                  <pre className="text-zinc-400" style={{ fontSize: "0.625rem", fontFamily: MONO }}>
                    {tc.output}
                  </pre>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "checkpoints" && checkpoints.length > 0 && (
          <div className="divide-y divide-zinc-800/40">
            {checkpoints.map((cp, i) => (
              <div key={cp.id} className="p-2.5">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-zinc-600" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                    [{i}]
                  </span>
                  <span className="text-zinc-300" style={{ fontSize: "0.6875rem", fontFamily: MONO }}>
                    {cp.name}
                  </span>
                  <span
                    className={`px-1 py-0 rounded ${
                      cp.status === "success"
                        ? "bg-emerald-500/10 text-emerald-500"
                        : cp.status === "error"
                        ? "bg-red-500/10 text-red-500"
                        : cp.status === "warning"
                        ? "bg-amber-500/10 text-amber-500"
                        : "bg-zinc-700/20 text-zinc-500"
                    }`}
                    style={{ fontSize: "0.5625rem", fontFamily: MONO }}
                  >
                    {cp.status}
                  </span>
                  <span className="text-zinc-600 ml-auto" style={{ fontSize: "0.5625rem", fontFamily: MONO }}>
                    {cp.duration} · {cp.tokens > 0 ? `${cp.tokens} tkn` : "—"}
                  </span>
                </div>
                {cp.data && (
                  <div className="pl-3 border-l border-zinc-800/50">
                    <JsonBlock data={cp.data} maxHeight="80px" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
