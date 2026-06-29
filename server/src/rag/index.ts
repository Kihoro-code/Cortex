import { getQdrant, ensureCollection, upsertPoints, searchSimilar, deletePoints } from "../qdrant.js";
import { parseDocument, ParsedDocument } from "./parser.js";
import { chunkText } from "./chunker.js";
import { embedChunks, EmbedResult } from "./embedder.js";

const COLLECTION_NAME = "cortex_documents";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface IngestResult {
  documentId: string;
  chunks: number;
  embeddingIds: string[];
}

export interface SearchResult {
  documentId: string;
  filename: string;
  chunkIndex: number;
  content: string;
  score: number;
}

// ─── Initialize ────────────────────────────────────────────────────────────────

export async function initRAG(): Promise<void> {
  await ensureCollection(COLLECTION_NAME);
  console.log("[RAG] Initialized");
}

// ─── Ingest ────────────────────────────────────────────────────────────────────

export async function ingestDocument(
  file: { name: string; content: string | Buffer; mimeType: string }
): Promise<IngestResult> {
  const documentId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Parse
  const parsed: ParsedDocument = parseDocument(file.content, file.name, file.mimeType);

  // Chunk
  const chunks = chunkText(parsed.text, 512, 50);

  // Embed
  const embedded: EmbedResult[] = await embedChunks(
    chunks.map((content, i) => ({
      content,
      metadata: {
        documentId,
        filename: file.name,
        chunkIndex: i,
      },
    }))
  );

  // Store in Qdrant
  await upsertPoints(
    COLLECTION_NAME,
    embedded.map((e, i) => ({
      id: `${documentId}-${i}`,
      vector: e.vector,
      payload: {
        documentId,
        filename: file.name,
        chunkIndex: i,
        content: chunks[i],
        ...e.metadata,
      },
    }))
  );

  console.log(`[RAG] Ingested document ${file.name} — ${chunks.length} chunks`);
  return {
    documentId,
    chunks: chunks.length,
    embeddingIds: embedded.map((_, i) => `${documentId}-${i}`),
  };
}

// ─── Search ────────────────────────────────────────────────────────────────────

export async function searchDocuments(
  query: string,
  limit: number = 5
): Promise<SearchResult[]> {
  const { embedChunks } = await import("./embedder.js");
  const embedded = await embedChunks([{ content: query, metadata: {} }]);
  const vector = embedded[0].vector;

  const results = await searchSimilar(COLLECTION_NAME, vector, limit);

  return results.map((r) => ({
    documentId: String(r.payload.documentId ?? ""),
    filename: String(r.payload.filename ?? "unknown"),
    chunkIndex: Number(r.payload.chunkIndex ?? 0),
    content: String(r.payload.content ?? ""),
    score: r.score,
  }));
}

// ─── Delete ────────────────────────────────────────────────────────────────────

export async function deleteDocument(documentId: string): Promise<void> {
  // Delete from Qdrant — removes all chunks for this document
  try {
    const results = await searchDocuments(documentId, 100);
    const ids = results.map((_, i) => `${documentId}-${i}`);
    if (ids.length > 0) {
      await deletePoints(COLLECTION_NAME, ids);
    }
  } catch {
    console.warn(`[RAG] Could not clean Qdrant for document ${documentId}`);
  }
  console.log(`[RAG] Deleted document ${documentId}`);
}

// ─── Context injection for agents ──────────────────────────────────────────────

export async function getRelevantContext(
  prompt: string,
  limit: number = 5
): Promise<string> {
  try {
    const results = await searchDocuments(prompt, limit);
    if (results.length === 0) return "";

    return (
      "\n\n<relevant_context>\n" +
      results
        .map(
          (r) =>
            `[Source: ${r.filename} (chunk ${r.chunkIndex}, relevance: ${(r.score * 100).toFixed(0)}%)]\n${r.content}`
        )
        .join("\n---\n") +
      "\n</relevant_context>\n"
    );
  } catch {
    return "";
  }
}
