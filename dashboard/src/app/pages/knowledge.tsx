import { useState, useEffect, useCallback } from "react";
import { useCortex } from "../socket";
import { Upload, FileText, Search, Trash2, CheckCircle, AlertCircle, Loader2 } from "lucide-react";

interface Document {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  status: "processing" | "ready" | "error";
  createdAt: string;
}

interface SearchResult {
  documentId: string;
  filename: string;
  chunkIndex: number;
  content: string;
  score: number;
}

export default function KnowledgePage() {
  const { socket } = useCortex() as any;
  const [documents, setDocuments] = useState<Document[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fetchDocuments = useCallback(() => {
    if (!socket) return;
    socket.emit("rag:list");
    socket.on("rag:list_result", (docs: Document[]) => setDocuments(docs));
  }, [socket]);

  useEffect(() => {
    if (!socket) return;
    fetchDocuments();
    socket.on("rag:upload_progress", () => fetchDocuments());
    socket.on("rag:document_ready", () => fetchDocuments());
    return () => {
      socket.off("rag:list_result");
      socket.off("rag:upload_progress");
      socket.off("rag:document_ready");
    };
  }, [socket, fetchDocuments]);

  const handleUpload = async (files: FileList | null) => {
    if (!files || !socket) return;
    setUploading(true);
    for (const file of Array.from(files)) {
      const reader = new FileReader();
      await new Promise<void>((resolve) => {
        reader.onload = () => {
          socket.emit("rag:upload", {
            name: file.name,
            content: reader.result,
            mimeType: file.type,
          });
          resolve();
        };
        reader.readAsText(file);
      });
    }
    setUploading(false);
    setTimeout(fetchDocuments, 1000);
  };

  const handleSearch = () => {
    if (!socket || !searchQuery.trim()) return;
    socket.emit("rag:search", { query: searchQuery, limit: 5 }, (data: SearchResult[]) => {
      setResults(data);
    });
  };

  const handleDelete = (id: string) => {
    if (!socket) return;
    socket.emit("rag:delete", { documentId: id });
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <div className="h-full flex flex-col p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-blue-400" />
            Knowledge Base
          </h1>
          <p className="text-zinc-400 text-sm mt-1">RAG-powered document ingestion and search</p>
        </div>
      </div>

      {/* Search */}
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Search across all documents..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-10 pr-4 py-2 text-white text-sm focus:outline-none focus:border-blue-600"
          />
        </div>
        <button onClick={handleSearch} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">
          Search
        </button>
      </div>

      {/* Upload zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files); }}
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
          dragOver ? "border-blue-500 bg-blue-500/10" : "border-zinc-800 hover:border-zinc-700"
        }`}
        onClick={() => document.getElementById("file-upload")?.click()}
      >
        <Upload className={`w-8 h-8 mx-auto mb-2 ${dragOver ? "text-blue-400" : "text-zinc-600"}`} />
        <p className="text-zinc-400 text-sm">
          {uploading ? "Uploading..." : "Drag & drop files here, or click to browse"}
        </p>
        <p className="text-zinc-600 text-xs mt-1">Supports .txt, .md, .json, .csv, .ts, .tsx, .js, .py, and more</p>
        <input id="file-upload" type="file" multiple className="hidden" onChange={(e) => handleUpload(e.target.files)} />
      </div>

      {/* Search results */}
      {results.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-zinc-400">Search Results</h3>
          {results.map((r, i) => (
            <div key={i} className="bg-zinc-900 border border-zinc-800 rounded-lg p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-blue-400">{r.filename} · chunk {r.chunkIndex}</span>
                <span className="text-xs text-zinc-600">{(r.score * 100).toFixed(0)}% match</span>
              </div>
              <p className="text-sm text-zinc-300">{r.content.slice(0, 300)}{r.content.length > 300 ? "..." : ""}</p>
            </div>
          ))}
        </div>
      )}

      {/* Document list */}
      <div className="flex-1 overflow-y-auto">
        <h3 className="text-sm font-semibold text-zinc-400 mb-3">Uploaded Documents ({documents.length})</h3>
        <div className="space-y-2">
          {documents.length === 0 && (
            <p className="text-zinc-600 text-sm text-center py-8">No documents yet. Upload files to enable RAG.</p>
          )}
          {documents.map((doc) => (
            <div key={doc.id} className="flex items-center justify-between bg-zinc-900 border border-zinc-800 rounded-lg p-3">
              <div className="flex items-center gap-3">
                {doc.status === "processing" ? (
                  <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                ) : doc.status === "error" ? (
                  <AlertCircle className="w-4 h-4 text-red-400" />
                ) : (
                  <CheckCircle className="w-4 h-4 text-emerald-400" />
                )}
                <div>
                  <p className="text-sm text-zinc-300">{doc.filename}</p>
                  <p className="text-xs text-zinc-600">{doc.mimeType} · {(doc.size / 1024).toFixed(0)} KB · {doc.status}</p>
                </div>
              </div>
              <button
                onClick={() => handleDelete(doc.id)}
                className="p-1.5 hover:bg-zinc-800 rounded text-zinc-600 hover:text-red-400 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
