import { useState, useRef, useEffect } from "react";
import { ArrowUp, Loader2, Square, GitFork, Zap, ShieldAlert, X, Check, MessageSquare, ChevronDown, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useCortex, type PermissionRequest, type ClarifyQuestion, type ClarifySummary } from "../socket";
import { ClarifyQuestionWidget } from "./clarify-widgets";
import { SpecSummaryCard } from "./spec-summary-card";

interface Thread {
  id: string;
  title: string;
  state: string | null;
}

interface Message {
  id: string;
  role: "user" | "assistant" | "error" | "clarify_question" | "clarify_summary";
  content: string;
  timestamp: Date;
  clarifyQuestion?: ClarifyQuestion;
  clarifySummary?: ClarifySummary;
}

// ─── Permission Dialog ────────────────────────────────────────────

function PermissionDialog({ request, onResponse }: { request: PermissionRequest; onResponse: (decision: "allow" | "deny", persist: boolean) => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4 }}
      className="mx-5 mb-2 p-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.04] backdrop-blur-sm"
    >
      <div className="flex items-start gap-2.5">
        <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldAlert size={14} className="text-amber-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-zinc-300 mb-0.5" style={{ fontSize: "0.75rem" }}>
            <span className="text-amber-400 font-medium">{request.agentId}</span> wants to execute{" "}
            <span className="text-zinc-200 font-mono">{request.tool}</span>
          </p>
          <p className="text-zinc-500 truncate mb-2" style={{ fontSize: "0.625rem", fontFamily: "'Geist Mono', monospace" }}>
            → {request.target}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onResponse("allow", false)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors"
              style={{ fontSize: "0.625rem" }}
            >
              <Check size={10} /> Allow
            </button>
            <button
              onClick={() => onResponse("allow", true)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20 hover:bg-blue-500/20 transition-colors"
              style={{ fontSize: "0.625rem" }}
            >
              <Check size={10} /> Always Allow
            </button>
            <button
              onClick={() => onResponse("deny", false)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 transition-colors"
              style={{ fontSize: "0.625rem" }}
            >
              <X size={10} /> Deny
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Chat Panel ──────────────────────────────────────────────────

export function ChatPanel() {
  const {
    runTask, runCoordinator, progressMessages, isRunning, connected,
    activeTaskId, setActiveTaskId, loadThreadMessages, cancelTask,
    coordinatorMode, setCoordinatorMode,
    pendingPermissions, respondToPermission,
    startClarify, answerClarifyQuestion, approveClarify, cancelClarify,
    clarifyQuestions, clarifySummary, isClarifying,
  } = useCortex();

  const [clarifyMode, setClarifyMode] = useState(false);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      role: "assistant",
      content: "Cortex Orchestrator ready. Send a directive to begin.",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [expandedThinking, setExpandedThinking] = useState<Set<string>>(new Set());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastProgressCountRef = useRef(0);
  const [threads, setThreads] = useState<Thread[]>([]);

  useEffect(() => {
    fetch("http://localhost:3001/api/threads")
      .then((res) => res.json())
      .then((data) => setThreads(data))
      .catch(console.error);
  }, []);

  const handleThreadSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const threadId = e.target.value;
    if (!threadId) {
      setActiveTaskId(null);
      setMessages([
        { id: "1", role: "assistant", content: "Cortex Orchestrator ready. Send a directive to begin.", timestamp: new Date() },
      ]);
      return;
    }
    const thread = threads.find((t) => t.id === threadId);
    if (thread) {
      setActiveTaskId(threadId);
      if (thread.state) {
        try {
          const state = JSON.parse(thread.state);
          const loadedMsgs = (state.messages || []).map((m: any, i: number) => {
            const content = typeof m === "string" ? m : JSON.stringify(m);
            const isError = content.startsWith("[Error]");
            return {
              id: `history-${i}`,
              role: isError ? "error" : typeof m === "string" && m.startsWith("[") ? "assistant" : "user",
              content,
              timestamp: new Date(),
            };
          });
          setMessages(
            loadedMsgs.length > 0
              ? loadedMsgs
              : [{ id: "1", role: "assistant", content: "Cortex Orchestrator ready.", timestamp: new Date() }]
          );
          loadThreadMessages((state.messages || []).map((m: any) => (typeof m === "string" ? m : JSON.stringify(m))));
        } catch (err) {
          console.error(err);
        }
      }
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 160) + "px";
    }
  }, [input]);

  // React to incoming progress messages
  useEffect(() => {
    if (progressMessages.length <= lastProgressCountRef.current) return;
    const newMessages = progressMessages.slice(lastProgressCountRef.current);
    lastProgressCountRef.current = progressMessages.length;
    for (const pm of newMessages) {
      setMessages((prev) => [
        ...prev,
        {
          id: `progress-${pm.timestamp}-${Math.random().toString(36).substr(2, 9)}`,
          role: pm.message.startsWith("[Error]") ? "error" : "assistant",
          content: pm.message,
          timestamp: new Date(pm.timestamp),
        },
      ]);
    }
  }, [progressMessages]);

  // Push incoming clarify questions into the message list
  const processedQIds = useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const q of clarifyQuestions) {
      if (processedQIds.current.has(q.id)) continue;
      processedQIds.current.add(q.id);
      setMessages((prev) => [
        ...prev,
        {
          id: `clarify-q-${q.id}`,
          role: "clarify_question",
          content: q.question,
          clarifyQuestion: q,
          timestamp: new Date(),
        },
      ]);
    }
  }, [clarifyQuestions]);

  // Push spec summary card into the message list
  useEffect(() => {
    if (!clarifySummary) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `clarify-summary-${clarifySummary.taskId}`,
        role: "clarify_summary",
        content: "",
        clarifySummary,
        timestamp: new Date(),
      },
    ]);
  }, [clarifySummary]);

  const handleSubmit = () => {
    if (!input.trim() || !connected || isClarifying) return;
    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    lastProgressCountRef.current = 0;

    if (clarifyMode) {
      // Reset question tracking for new session
      processedQIds.current = new Set();
      startClarify(input.trim(), coordinatorMode);
      setInput("");
      return;
    }

    if (coordinatorMode) {
      runCoordinator(input.trim());
    } else {
      runTask(input.trim());
    }
    setInput("");
  };

  return (
    <div className="flex flex-col h-full" style={{ fontFamily: "'Satoshi', sans-serif" }}>
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-2 h-2 rounded-full transition-all duration-500 ${
              connected
                ? isRunning
                  ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)] animate-pulse"
                  : "bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]"
                : "bg-rose-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]"
            }`}
          />
          <span className="text-zinc-300 tracking-tight" style={{ fontSize: "0.8125rem" }}>
            {connected ? (isRunning ? "Processing..." : "Orchestrator") : "Disconnected"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {/* Coordinator mode toggle */}
          <button
            onClick={() => setCoordinatorMode(!coordinatorMode)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all duration-200 ${
              coordinatorMode
                ? "bg-violet-500/10 text-violet-400 border-violet-500/20"
                : "bg-zinc-800/50 text-zinc-600 border-white/[0.06] hover:text-zinc-400"
            }`}
            style={{ fontSize: "0.5625rem", fontFamily: "'Geist Mono', monospace" }}
            title={coordinatorMode ? "Coordinator mode: tasks decomposed into parallel workers" : "Single agent mode"}
          >
            {coordinatorMode ? <GitFork size={10} /> : <Zap size={10} />}
            {coordinatorMode ? "COORDINATOR" : "SINGLE"}
          </button>
          {/* Clarify mode toggle */}
          <button
            onClick={() => setClarifyMode(!clarifyMode)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all duration-200 ${
              clarifyMode
                ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                : "bg-zinc-800/50 text-zinc-600 border-white/[0.06] hover:text-zinc-400"
            }`}
            style={{ fontSize: "0.5625rem", fontFamily: "'Geist Mono', monospace" }}
            title={clarifyMode ? "Clarify mode: questions before execution" : "Enable clarify mode"}
          >
            <MessageSquare size={10} />
            {clarifyMode ? "CLARIFY" : "CLARIFY"}
          </button>
          <select
            value={activeTaskId || ""}
            onChange={handleThreadSelect}
            className="bg-zinc-900 border border-white/[0.06] text-zinc-400 rounded-lg px-2 py-1 outline-none max-w-[180px] text-xs truncate hover:border-white/[0.12] transition-colors"
          >
            <option value="">New Thread...</option>
            {threads.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title || "Untitled"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Permission prompts at top */}
      <AnimatePresence>
        {pendingPermissions.map((p) => (
          <PermissionDialog
            key={p.id}
            request={p}
            onResponse={(decision, persist) => respondToPermission(p.id, decision, persist)}
          />
        ))}
      </AnimatePresence>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5 scrollbar-thin">
        {messages.map((msg) => {
          // Clarify question widget
          if (msg.role === "clarify_question" && msg.clarifyQuestion) {
            return (
              <ClarifyQuestionWidget
                key={msg.id}
                question={msg.clarifyQuestion}
                onAnswer={(answer) => answerClarifyQuestion(msg.clarifyQuestion!.id, answer)}
              />
            );
          }
          // Spec summary card
          if (msg.role === "clarify_summary" && msg.clarifySummary) {
            return (
              <SpecSummaryCard
                key={msg.id}
                summary={msg.clarifySummary}
                onApprove={approveClarify}
                onCancel={() => {
                  cancelClarify();
                  setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                }}
              />
            );
          }
          // Normal message bubble
          const isThinking = typeof msg.content === "string" && msg.content.startsWith("[thinking] ");
          const displayContent = isThinking
            ? (msg.content as string).replace(/^\[thinking\]\s*/, "")
            : msg.content;

          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] px-3.5 py-2.5 rounded-xl whitespace-pre-wrap flex flex-col ${
                  msg.role === "user"
                    ? "bg-blue-500/8 border border-blue-500/15 text-zinc-200"
                    : msg.role === "error"
                    ? "bg-rose-500/8 border border-rose-500/15 text-rose-400"
                    : isThinking
                    ? "bg-amber-500/[0.04] border border-amber-500/15 text-zinc-300"
                    : "bg-zinc-900/60 border border-white/[0.04] text-zinc-400"
                }`}
                style={{ fontSize: isThinking ? "0.75rem" : "0.8125rem", lineHeight: "1.6" }}
              >
                {isThinking ? (
                  <>
                    <button
                      onClick={() => {
                        const next = new Set(expandedThinking);
                        if (next.has(msg.id)) next.delete(msg.id);
                        else next.add(msg.id);
                        setExpandedThinking(next);
                      }}
                      className="flex items-center gap-1.5 text-amber-500/60 hover:text-amber-400/80 transition-colors w-full text-left"
                    >
                      {expandedThinking.has(msg.id) ? (
                        <ChevronDown size={12} />
                      ) : (
                        <ChevronRight size={12} />
                      )}
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                        <circle cx="5" cy="5" r="4" stroke="currentColor" strokeWidth="1" strokeDasharray="2 1" />
                      </svg>
                      <span className="font-medium uppercase tracking-wider" style={{ fontSize: "0.625rem" }}>
                        thinking{expandedThinking.has(msg.id) ? "" : ` (${displayContent.length} chars)`}
                      </span>
                    </button>
                    {expandedThinking.has(msg.id) && (
                      <div className="mt-2 pt-2 border-t border-amber-500/10 overflow-auto max-h-96">
                        {displayContent}
                      </div>
                    )}
                  </>
                ) : (
                  <span>{displayContent}</span>
                )}
                <span>{displayContent}</span>
                {msg.role === "error" && (
                  <span className="mt-2 pt-2 border-t border-rose-500/15 text-rose-500/70 block" style={{ fontSize: "0.6875rem" }}>
                    Check Settings → API Tokens or ensure the requested tools are available.
                  </span>
                )}
              </div>
            </motion.div>
          );
        })}
        {isRunning && (
          <div className="flex justify-start">
            <div className="px-3.5 py-2.5 rounded-xl bg-zinc-900/60 border border-white/[0.04] text-zinc-500 flex items-center gap-2">
              <Loader2 size={12} className="animate-spin" />
              <span style={{ fontSize: "0.8125rem" }}>
                {coordinatorMode ? "Coordinator orchestrating workers..." : "Agents working..."}
              </span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t border-white/[0.06]">
        {!connected && (
          <div className="mb-2 px-3 py-1.5 rounded-lg bg-rose-500/8 border border-rose-500/15 text-rose-400" style={{ fontSize: "0.6875rem" }}>
            Backend not connected. Start the server on port 3001.
          </div>
        )}
        <div className="flex items-end gap-2 bg-zinc-900/80 border border-white/[0.06] rounded-xl px-3.5 py-2.5 focus-within:border-white/[0.12] transition-colors">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (!isRunning && !isClarifying) handleSubmit();
              }
            }}
            placeholder={
              !connected
                ? "Waiting for backend..."
                : isClarifying
                ? "Answering questions above..."
                : clarifyMode
                ? "Send directive (clarify mode active)..."
                : coordinatorMode
                ? "Send directive (parallel execution)..."
                : "Send a directive..."
            }
            disabled={!connected || isClarifying}
            rows={1}
            className="flex-1 bg-transparent text-zinc-200 placeholder-zinc-600 resize-none outline-none disabled:opacity-50"
            style={{ fontSize: "0.8125rem", fontFamily: "'Satoshi', sans-serif" }}
          />
          {isRunning ? (
            <button
              onClick={cancelTask}
              className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 border border-rose-500/20"
              title="Stop Task"
            >
              <Square fill="currentColor" size={10} />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={!input.trim() || !connected}
              className={`shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200 ${
                input.trim() && connected
                  ? coordinatorMode
                    ? "bg-violet-500 text-white hover:bg-violet-400"
                    : "bg-blue-500 text-white hover:bg-blue-400"
                  : "bg-zinc-800 text-zinc-600"
              }`}
            >
              <ArrowUp size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
