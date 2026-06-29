import re

with open("dashboard/src/app/components/chat-panel.tsx", "r") as f:
    content = f.read()

# Add thread typing
imports_old = """import { useState, useRef, useEffect } from "react";
import { ArrowUp, Loader2 } from "lucide-react";
import { useCortex } from "../socket";

interface Message {"""

imports_new = """import { useState, useRef, useEffect } from "react";
import { ArrowUp, Loader2 } from "lucide-react";
import { useCortex } from "../socket";

interface Thread {
  id: string;
  title: string;
  state: string | null;
}

interface Message {"""

content = content.replace(imports_old, imports_new)

# Add thread state and fetch
setup_old = """  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastProgressCountRef = useRef(0);

  useEffect(() => {"""

setup_new = """  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastProgressCountRef = useRef(0);
  const { activeTaskId, setActiveTaskId, loadThreadMessages } = useCortex();
  const [threads, setThreads] = useState<Thread[]>([]);

  useEffect(() => {
    fetch("http://localhost:3001/api/threads")
      .then(res => res.json())
      .then(data => setThreads(data))
      .catch(console.error);
  }, []);

  const handleThreadSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const threadId = e.target.value;
    if (!threadId) {
      setActiveTaskId(null);
      setMessages([{ id: "1", role: "assistant", content: "Cortex Orchestrator ready. Send a directive to begin.", timestamp: new Date() }]);
      return;
    }
    const thread = threads.find(t => t.id === threadId);
    if (thread) {
      setActiveTaskId(threadId);
      if (thread.state) {
        try {
          const state = JSON.parse(thread.state);
          const loadedMsgs = (state.messages || []).map((m: any, i: number) => ({
            id: `history-${i}`,
            role: typeof m === 'string' && m.startsWith('[') ? 'assistant' : 'user',
            content: typeof m === 'string' ? m : JSON.stringify(m),
            timestamp: new Date()
          }));
          setMessages(loadedMsgs.length > 0 ? loadedMsgs : [{ id: "1", role: "assistant", content: "Cortex Orchestrator ready.", timestamp: new Date() }]);
          // Update socket state for tool calls or trace if needed, just progress is enough
          loadThreadMessages(state.messages || []);
        } catch (err) {
          console.error(err);
        }
      }
    }
  };

  useEffect(() => {"""

content = content.replace(setup_old, setup_new)

# Add dropdown to UI
header_old = """      <div className="px-5 py-4 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-2 h-2 rounded-full ${
              connected
                ? isRunning
                  ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)] animate-pulse"
                  : "bg-[#3b82f6] shadow-[0_0_8px_rgba(59,130,246,0.5)]"
                : "bg-rose-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]"
            }`}
          />
          <span className="text-zinc-300 tracking-tight" style={{ fontSize: "0.8125rem" }}>
            {connected ? (isRunning ? "Processing..." : "Orchestrator") : "Disconnected"}
          </span>
        </div>
      </div>"""

header_new = """      <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-2 h-2 rounded-full ${
              connected
                ? isRunning
                  ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)] animate-pulse"
                  : "bg-[#3b82f6] shadow-[0_0_8px_rgba(59,130,246,0.5)]"
                : "bg-rose-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]"
            }`}
          />
          <span className="text-zinc-300 tracking-tight" style={{ fontSize: "0.8125rem" }}>
            {connected ? (isRunning ? "Processing..." : "Orchestrator") : "Disconnected"}
          </span>
        </div>
        <select
          value={activeTaskId || ""}
          onChange={handleThreadSelect}
          className="bg-zinc-900 border border-white/[0.08] text-zinc-300 rounded px-2 py-1 outline-none max-w-[200px] text-xs truncate"
        >
          <option value="">New Thread...</option>
          {threads.map(t => (
            <option key={t.id} value={t.id}>{t.title || "Untitled"}</option>
          ))}
        </select>
      </div>"""

content = content.replace(header_old, header_new)

with open("dashboard/src/app/components/chat-panel.tsx", "w") as f:
    f.write(content)

