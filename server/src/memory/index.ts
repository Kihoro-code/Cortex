import { getQdrant, ensureCollection, upsertPoints, searchSimilar, QdrantPoint } from "../qdrant.js";

const COLLECTION_NAME = "cortex_memory";
const DEFAULT_VECTOR_SIZE = 768;

// ─── Types ─────────────────────────────────────────────────────────────────────

export type MemoryLayer = "working" | "episodic" | "semantic" | "personal";

export interface MemoryStore {
  content: string;
  layer: MemoryLayer;
  tags?: string[];
  sessionId?: string;
  metadata?: Record<string, unknown>;
}

export interface RecallResult {
  id: string;
  content: string;
  layer: MemoryLayer;
  score: number;
  tags: string[];
  metadata: Record<string, unknown>;
}

// ─── Embedding generation ──────────────────────────────────────────────────────

let embedFn:
  | ((texts: string[]) => Promise<number[][]>)
  | null = null;

export function setEmbedder(fn: (texts: string[]) => Promise<number[][]>): void {
  embedFn = fn;
}

async function embed(texts: string[]): Promise<number[][]> {
  if (!embedFn) {
    throw new Error("Memory embedder not configured. Call setEmbedder() during init.");
  }
  return embedFn(texts);
}

// ─── Initialize ────────────────────────────────────────────────────────────────

export async function initMemory(vectorSize: number = DEFAULT_VECTOR_SIZE): Promise<void> {
  await ensureCollection(COLLECTION_NAME, vectorSize);
  console.log("[Memory] Initialized");
}

// ─── Store ─────────────────────────────────────────────────────────────────────

export async function storeMemory(entry: MemoryStore): Promise<string> {
  const id = `mem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const vectors = await embed([entry.content]);
  const vector = vectors[0];

  const point: QdrantPoint = {
    id,
    vector,
    payload: {
      content: entry.content,
      layer: entry.layer,
      tags: entry.tags ?? [],
      sessionId: entry.sessionId ?? "",
      metadata: entry.metadata ?? {},
      createdAt: new Date().toISOString(),
    },
  };

  await upsertPoints(COLLECTION_NAME, [point]);
  return id;
}

// ─── Recall ────────────────────────────────────────────────────────────────────

export async function recallMemory(
  query: string,
  layers?: MemoryLayer[],
  limit: number = 10
): Promise<RecallResult[]> {
  const vectors = await embed([query]);
  const vector = vectors[0];

  const results = await searchSimilar(COLLECTION_NAME, vector, limit);

  return results
    .filter((r) => {
      if (!layers || layers.length === 0) return true;
      return layers.includes((r.payload.layer as MemoryLayer) ?? "working");
    })
    .map((r) => ({
      id: String(r.id),
      content: String(r.payload.content ?? ""),
      layer: (r.payload.layer as MemoryLayer) ?? "working",
      score: r.score,
      tags: (r.payload.tags as string[]) ?? [],
      metadata: (r.payload.metadata as Record<string, unknown>) ?? {},
    }));
}

// ─── Decay ─────────────────────────────────────────────────────────────────────

export async function decayMemory(salienceThreshold: number = 0.1): Promise<number> {
  // In production, this would run against Prisma entries.
  // For v2 MVP, we rely on Qdrant with temporal scoring.
  console.log(`[Memory] Decay cycle — threshold: ${salienceThreshold}`);
  return 0;
}

// ─── Compact ───────────────────────────────────────────────────────────────────

export async function compactSession(sessionId: string): Promise<string> {
  const results = await recallMemory("", ["working"], 50);
  const sessionEntries = results.filter((r) => r.metadata?.sessionId === sessionId);
  if (sessionEntries.length === 0) return "";

  // Combine working memory entries into a single episodic summary
  const combined = sessionEntries.map((e) => e.content).join("\n---\n");
  await storeMemory({
    content: combined,
    layer: "episodic",
    tags: ["compacted", `session:${sessionId}`],
    sessionId,
    metadata: { compactedAt: new Date().toISOString(), originalCount: sessionEntries.length },
  });

  return combined;
}
