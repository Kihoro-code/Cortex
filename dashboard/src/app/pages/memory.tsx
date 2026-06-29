import { useState, useEffect, useCallback } from "react";
import { useCortex } from "../socket";
import { Brain, Search, GraduationCap, Sparkles, Layers, Clock } from "lucide-react";

interface MemoryEntry {
  id: string;
  layer: "working" | "episodic" | "semantic" | "personal";
  content: string;
  tags: string[];
  metadata: Record<string, unknown>;
  createdAt: string;
}

interface Lesson {
  id: string;
  content: string;
  status: "candidate" | "accepted" | "rejected";
  rationale?: string;
}

const LAYER_LABELS: Record<string, { label: string; color: string; icon: string }> = {
  working: { label: "Working", color: "text-cyan-400", icon: "⚡" },
  episodic: { label: "Episodic", color: "text-purple-400", icon: "📖" },
  semantic: { label: "Semantic", color: "text-emerald-400", icon: "🧠" },
  personal: { label: "Personal", color: "text-amber-400", icon: "💡" },
};

export default function MemoryPage() {
  const { socket } = useCortex() as any;
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [activeLayer, setActiveLayer] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MemoryEntry[]>([]);

  useEffect(() => {
    if (!socket) return;
    socket.emit("memory:list", {});
    socket.emit("memory:lessons", {});
    socket.on("memory:list_result", (data: MemoryEntry[]) => setMemories(data));
    socket.on("memory:lessons_result", (data: Lesson[]) => setLessons(data));
    return () => {
      socket.off("memory:list_result");
      socket.off("memory:lessons_result");
    };
  }, [socket]);

  const handleSearch = useCallback(() => {
    if (!socket || !searchQuery.trim()) return;
    socket.emit("memory:recall", { query: searchQuery, layers: activeLayer !== "all" ? [activeLayer] : undefined }, (results: MemoryEntry[]) => {
      setSearchResults(results);
    });
  }, [socket, searchQuery, activeLayer]);

  const filteredMemories = searchResults.length > 0
    ? searchResults
    : memories.filter((m) => activeLayer === "all" || m.layer === activeLayer);

  return (
    <div className="h-full flex flex-col p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Brain className="w-6 h-6 text-purple-400" />
            Memory Explorer
          </h1>
          <p className="text-zinc-400 text-sm mt-1">4-layer persistent memory system</p>
        </div>
        <GraduationCap className="w-8 h-8 text-zinc-600" />
      </div>

      {/* Search */}
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Search memory semantically..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-10 pr-4 py-2 text-white text-sm focus:outline-none focus:border-purple-600"
          />
        </div>
        <button
          onClick={handleSearch}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm"
        >
          Search
        </button>
      </div>

      {/* Layer tabs */}
      <div className="flex gap-2">
        {[
          { id: "all", label: "All Layers" },
          { id: "working", label: "⚡ Working" },
          { id: "episodic", label: "📖 Episodic" },
          { id: "semantic", label: "🧠 Semantic" },
          { id: "personal", label: "💡 Personal" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => { setActiveLayer(tab.id); setSearchResults([]); }}
            className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
              activeLayer === tab.id
                ? "bg-purple-600/20 border-purple-600/50 text-purple-300"
                : "border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-400"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Memory entries */}
      <div className="flex-1 overflow-y-auto space-y-3">
        {filteredMemories.length === 0 && (
          <div className="text-zinc-500 text-center py-12">
            <Brain className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p>No memories stored yet. Run some tasks to build memory.</p>
          </div>
        )}
        {filteredMemories.map((mem) => (
          <div
            key={mem.id}
            className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 hover:border-zinc-700 transition-colors"
          >
            <div className="flex items-start justify-between mb-2">
              <span className={`text-xs font-medium ${LAYER_LABELS[mem.layer]?.color ?? "text-zinc-400"}`}>
                {LAYER_LABELS[mem.layer]?.icon} {LAYER_LABELS[mem.layer]?.label}
              </span>
              <span className="text-xs text-zinc-600">
                {new Date(mem.createdAt).toLocaleDateString()}
              </span>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">{mem.content}</p>
            {mem.tags.length > 0 && (
              <div className="flex gap-1 mt-2">
                {mem.tags.map((tag) => (
                  <span key={tag} className="px-1.5 py-0.5 bg-zinc-800 rounded text-xs text-zinc-500">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Lessons panel */}
      <div className="border-t border-zinc-800 pt-4">
        <h3 className="text-sm font-semibold text-zinc-300 mb-3 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          Learned Principles ({lessons.filter((l) => l.status === "accepted").length} active)
        </h3>
        <div className="space-y-2 max-h-48 overflow-y-auto">
          {lessons.length === 0 && (
            <p className="text-xs text-zinc-600">Run the dream cycle to generate lessons from memory.</p>
          )}
          {lessons.map((lesson) => (
            <div
              key={lesson.id}
              className={`flex items-center justify-between p-2 rounded text-sm ${
                lesson.status === "accepted"
                  ? "bg-emerald-900/20 border border-emerald-800/30"
                  : lesson.status === "rejected"
                  ? "bg-red-900/10 border border-red-800/20"
                  : "bg-amber-900/10 border border-amber-800/20"
              }`}
            >
              <div className="flex-1 min-w-0">
                <p className="text-zinc-300 text-xs truncate">{lesson.content}</p>
                {lesson.rationale && (
                  <p className="text-zinc-500 text-xs mt-0.5">{lesson.rationale}</p>
                )}
              </div>
              <span className={`text-xs ml-2 ${
                lesson.status === "accepted" ? "text-emerald-400" :
                lesson.status === "rejected" ? "text-red-400" : "text-amber-400"
              }`}>
                {lesson.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
