import { QdrantClient } from "@qdrant/js-client-rest";
import { getConfig } from "./index.js";

const QDRANT_URL = getConfig("qdrantUrl") || process.env.QDRANT_URL || "http://localhost:6333";
const DEFAULT_VECTOR_SIZE = 768;

// ─── Singleton Qdrant client ───────────────────────────────────────────────────

let qdrantInstance: QdrantClient | null = null;

export function getQdrant(): QdrantClient {
  if (!qdrantInstance) {
    qdrantInstance = new QdrantClient({ url: QDRANT_URL });
  }
  return qdrantInstance;
}

// ─── Collection management ─────────────────────────────────────────────────────

export async function ensureCollection(
  name: string,
  vectorSize: number = DEFAULT_VECTOR_SIZE
): Promise<void> {
  const client = getQdrant();
  try {
    const { collections } = await client.getCollections();
    if (collections.some((c: any) => c.name === name)) return;

    await client.createCollection(name, {
      vectors: { size: vectorSize, distance: "Cosine" },
    });
    console.log(`[Qdrant] Created collection: ${name}`);
  } catch (err) {
    console.error(`[Qdrant] Failed to ensure collection ${name}:`, err);
    throw err;
  }
}

// ─── CRUD operations ───────────────────────────────────────────────────────────

export interface QdrantPoint {
  id: string | number;
  vector: number[];
  payload?: Record<string, unknown>;
}

export async function upsertPoints(
  collectionName: string,
  points: QdrantPoint[]
): Promise<void> {
  const client = getQdrant();
  await client.upsert(collectionName, {
    wait: true,
    points: points.map((p) => ({
      id: p.id,
      vector: p.vector,
      payload: p.payload ?? {},
    })),
  });
}

export async function searchSimilar(
  collectionName: string,
  vector: number[],
  limit: number = 10,
  filter?: Record<string, unknown>
): Promise<Array<{ id: string | number; score: number; payload: Record<string, unknown> }>> {
  const client = getQdrant();
  const result = await client.search(collectionName, {
    vector,
    limit,
    filter: filter
      ? { must: Object.entries(filter).map(([key, value]) => ({ key, match: { value } })) }
      : undefined,
    with_payload: true,
  });

  return result.map((r: any) => ({
    id: r.id as string | number,
    score: r.score,
    payload: (r.payload ?? {}) as Record<string, unknown>,
  }));
}

export async function deletePoints(
  collectionName: string,
  ids: (string | number)[]
): Promise<void> {
  const client = getQdrant();
  await client.delete(collectionName, {
    wait: true,
    points: ids,
  });
}

export async function getPointCount(collectionName: string): Promise<number> {
  const client = getQdrant();
  const info = await client.count(collectionName);
  return info.count;
}
