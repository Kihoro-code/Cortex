import { useState, useEffect, useCallback } from "react";
import { useCortex } from "../socket";
import { MessageSquare, Search, Trash2, RefreshCw, Clock, Layers, Cpu } from "lucide-react";

interface Session {
  id: string;
  title: string;
  status: "active" | "completed" | "archived";
  projectPath?: string;
  messages: Array<{ node: string; message: string; timestamp: number }>;
  tokens: number;
  createdAt: string;
  updatedAt: string;
}

export default function SessionsPage() {
  const { socket } = useCortex() as any;
  const [sessions, setSessions] = useState<Session[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!socket) return;
    socket.emit("session:list");
    socket.on("session:list_result", (data: Session[]) => setSessions(data));
    return () => { socket.off("session:list_result"); };
  }, [socket]);

  const handleRestore = (sessionId: string) => {
    if (!socket) return;
    socket.emit("session:restore", { sessionId });
  };

  const handleDelete = (sessionId: string) => {
    if (!socket) return;
    socket.emit("session:delete", { sessionId });
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  };

  const filtered = sessions.filter((s) =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="h-full flex flex-col p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <MessageSquare className="w-6 h-6 text-sky-400" />
          Sessions
        </h1>
        <p className="text-zinc-400 text-sm mt-1">Conversation history — restore and continue any session</p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
        <input
          type="text"
          placeholder="Search sessions..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-10 pr-4 py-2 text-white text-sm focus:outline-none focus:border-sky-600"
        />
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto space-y-2">
        {filtered.length === 0 && (
          <div className="text-zinc-500 text-center py-12">
            <MessageSquare className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p>No sessions yet. Run tasks to create conversation history.</p>
          </div>
        )}
        {filtered.map((session) => (
          <div
            key={session.id}
            className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 hover:border-zinc-700 transition-colors"
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-zinc-200 truncate">{session.title}</p>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-xs text-zinc-500 flex items-center gap-1">
                    <MessageSquare className="w-3 h-3" /> {session.messages.length} messages
                  </span>
                  <span className="text-xs text-zinc-500 flex items-center gap-1">
                    <Cpu className="w-3 h-3" /> {session.tokens} tokens
                  </span>
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                    session.status === "active" ? "bg-emerald-900/30 text-emerald-400" :
                    session.status === "completed" ? "bg-zinc-800 text-zinc-400" :
                    "bg-zinc-800 text-zinc-600"
                  }`}>
                    {session.status}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleRestore(session.id)}
                  className="p-1.5 hover:bg-zinc-800 rounded text-zinc-500 hover:text-sky-400 transition-colors"
                  title="Restore session"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(session.id)}
                  className="p-1.5 hover:bg-zinc-800 rounded text-zinc-600 hover:text-red-400 transition-colors"
                  title="Delete session"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-zinc-600">
              <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {new Date(session.createdAt).toLocaleString()}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
