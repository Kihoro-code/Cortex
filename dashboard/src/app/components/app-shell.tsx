import { Outlet, NavLink, useLocation } from "react-router";
import { Terminal, LayoutDashboard, Settings2, Shield, Webhook, Brain, FileText, ListTodo, MessageSquare, Clock } from "lucide-react";
import { useCortex } from "../socket";
import { AnimatePresence, motion } from "motion/react";

const MONO = "'Geist Mono', 'SF Mono', 'Fira Code', monospace";

export function AppShell() {
  const location = useLocation();
  const {
    connected, agents, isRunning, activeAgent,
    checkpoints, toolCalls, stats, workers,
    pendingPermissions, coordinatorMode, telemetryEvents,
  } = useCortex();

  const isDebugger = location.pathname === "/debug";
  const isSettings = location.pathname === "/settings";

  return (
    <div className="h-screen w-screen bg-zinc-950 text-zinc-300 flex flex-col overflow-hidden" style={{ fontFamily: "'Satoshi', sans-serif" }}>
      {/* Top Bar */}
      <div className="h-9 shrink-0 border-b border-zinc-800/40 flex items-center px-3 gap-1 bg-zinc-950/80 backdrop-blur-sm">
        {/* Logo mark */}
        <div className="w-5 h-5 rounded-md bg-gradient-to-br from-blue-500/20 to-violet-500/20 border border-white/[0.08] flex items-center justify-center mr-1.5">
          <span className="text-blue-400" style={{ fontSize: "0.5rem", fontFamily: MONO, fontWeight: 700 }}>C</span>
        </div>

        {/* Nav Tabs */}
        <NavLink
          to="/"
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all duration-200 ${
              isActive
                ? "bg-zinc-800/60 text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                : "text-zinc-600 hover:text-zinc-400 hover:bg-zinc-800/30"
            }`
          }
          style={{ fontSize: "0.5625rem", fontFamily: MONO, letterSpacing: "0.06em" }}
        >
          <LayoutDashboard size={10} />
          ORCHESTRATOR
        </NavLink>
        <NavLink
          to="/debug"
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all duration-200 ${
              isActive
                ? "bg-zinc-800/60 text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                : "text-zinc-600 hover:text-zinc-400 hover:bg-zinc-800/30"
            }`
          }
          style={{ fontSize: "0.5625rem", fontFamily: MONO, letterSpacing: "0.06em" }}
        >
          <Terminal size={10} />
          DEBUGGER
          {telemetryEvents.length > 0 && (
            <span className="text-zinc-600 bg-zinc-800/60 px-1 rounded" style={{ fontSize: "0.4375rem" }}>
              {telemetryEvents.length}
            </span>
          )}
        </NavLink>
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all duration-200 ${
              isActive
                ? "bg-zinc-800/60 text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                : "text-zinc-600 hover:text-zinc-400 hover:bg-zinc-800/30"
            }`
          }
          style={{ fontSize: "0.5625rem", fontFamily: MONO, letterSpacing: "0.06em" }}
        >
          <Settings2 size={10} />
          SETTINGS
        </NavLink>

        <NavLink
          to="/memory"
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all duration-200 ${
              isActive
                ? "bg-zinc-800/60 text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                : "text-zinc-600 hover:text-zinc-400 hover:bg-zinc-800/30"
            }`
          }
          style={{ fontSize: "0.5625rem", fontFamily: MONO, letterSpacing: "0.06em" }}
        >
          <Brain size={10} />
          MEMORY
        </NavLink>
        <NavLink
          to="/knowledge"
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all duration-200 ${
              isActive
                ? "bg-zinc-800/60 text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                : "text-zinc-600 hover:text-zinc-400 hover:bg-zinc-800/30"
            }`
          }
          style={{ fontSize: "0.5625rem", fontFamily: MONO, letterSpacing: "0.06em" }}
        >
          <FileText size={10} />
          KNOWLEDGE
        </NavLink>
        <NavLink
          to="/plans"
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all duration-200 ${
              isActive
                ? "bg-zinc-800/60 text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                : "text-zinc-600 hover:text-zinc-400 hover:bg-zinc-800/30"
            }`
          }
          style={{ fontSize: "0.5625rem", fontFamily: MONO, letterSpacing: "0.06em" }}
        >
          <ListTodo size={10} />
          PLANS
        </NavLink>
        <NavLink
          to="/sessions"
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all duration-200 ${
              isActive
                ? "bg-zinc-800/60 text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                : "text-zinc-600 hover:text-zinc-400 hover:bg-zinc-800/30"
            }`
          }
          style={{ fontSize: "0.5625rem", fontFamily: MONO, letterSpacing: "0.06em" }}
        >
          <MessageSquare size={10} />
          SESSIONS
        </NavLink>
        <NavLink
          to="/scheduler"
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all duration-200 ${
              isActive
                ? "bg-zinc-800/60 text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                : "text-zinc-600 hover:text-zinc-400 hover:bg-zinc-800/30"
            }`
          }
          style={{ fontSize: "0.5625rem", fontFamily: MONO, letterSpacing: "0.06em" }}
        >
          <Clock size={10} />
          SCHEDULER
        </NavLink>

        <div className="h-3.5 w-px bg-zinc-800/40 mx-2" />

        {/* Contextual status info */}
        {isDebugger ? (
          <>
            <span className="text-zinc-600" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
              {checkpoints.length} checkpoints
            </span>
            <span className="text-zinc-600 ml-3" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
              {stats?.llmCalls ?? 0} llm
            </span>
            <span className="text-zinc-600 ml-3" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
              {toolCalls.length} tools
            </span>
          </>
        ) : isSettings ? (
          <span className="text-zinc-600" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
            local-first configuration
          </span>
        ) : (
          <>
            {connected ? (
              <span className="text-emerald-500" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
                ● ONLINE
              </span>
            ) : (
              <span className="text-rose-500" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
                ● OFFLINE
              </span>
            )}
            <span className="text-zinc-600 ml-3" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
              {agents.length} agents
              {isRunning && activeAgent ? ` · ${activeAgent}` : ""}
              {workers.length > 0 ? ` · ${workers.filter(w => w.status === "running").length} workers` : ""}
            </span>
          </>
        )}

        <div className="ml-auto flex items-center gap-3">
          {/* Pending permissions badge */}
          <AnimatePresence>
            {pendingPermissions.length > 0 && (
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.8, opacity: 0 }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20"
              >
                <Shield size={9} className="text-amber-400" />
                <span className="text-amber-400 animate-pulse" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
                  {pendingPermissions.length} PENDING
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {coordinatorMode && (
            <span className="text-violet-400 bg-violet-500/10 px-1.5 py-0.5 rounded-md border border-violet-500/15" style={{ fontSize: "0.4375rem", fontFamily: MONO }}>
              COORDINATOR
            </span>
          )}

          {isRunning && (
            <span className="text-amber-500 animate-pulse" style={{ fontSize: "0.5rem", fontFamily: MONO }}>
              PROCESSING
            </span>
          )}
          <span
            className={connected ? "text-emerald-600" : "text-rose-600"}
            style={{ fontSize: "0.5rem", fontFamily: MONO }}
          >
            {connected ? "CONNECTED" : "DISCONNECTED"}
          </span>
        </div>
      </div>

      {/* Page Content */}
      <Outlet />

      {/* Bottom Status Bar */}
      {isDebugger && (
        <div className="h-5 shrink-0 border-t border-zinc-800/40 flex items-center px-3 gap-4 bg-zinc-950/80 backdrop-blur-sm" style={{ fontFamily: MONO }}>
          <span className="text-zinc-700" style={{ fontSize: "0.4375rem" }}>{checkpoints.length} checkpoints</span>
          <span className="text-zinc-700" style={{ fontSize: "0.4375rem" }}>{stats?.llmCalls ?? 0} llm calls</span>
          <span className="text-zinc-700" style={{ fontSize: "0.4375rem" }}>{toolCalls.length} tool invocations</span>
          <span className="text-amber-700" style={{ fontSize: "0.4375rem" }}>{stats?.warnings ?? 0} warning{(stats?.warnings ?? 0) !== 1 ? "s" : ""}</span>
          <span className="text-red-700" style={{ fontSize: "0.4375rem" }}>{stats?.errors ?? 0} error{(stats?.errors ?? 0) !== 1 ? "s" : ""}</span>
          <div className="ml-auto text-zinc-700" style={{ fontSize: "0.4375rem" }}>
            latency: {stats?.totalLatency ?? 0}ms · tokens: {stats?.totalTokens ?? 0}
          </div>
        </div>
      )}
    </div>
  );
}