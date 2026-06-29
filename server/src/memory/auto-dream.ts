import { recallMemory, storeMemory } from "./index.js";
import type { MemoryLayer } from "./index.js";

/**
 * Nightly dream cycle — clusters episodic memories by similarity,
 * extracts recurring patterns, and creates Lesson candidates.
 *
 * Adapted from agentic-stack's auto-dream staging cycle.
 */
export async function runDreamCycle(): Promise<number> {
  console.log("[Memory] Starting dream cycle...");

  // 1. Recall all episodic memories
  const episodic = await recallMemory("", ["episodic"], 100);
  if (episodic.length < 3) {
    console.log("[Memory] Not enough episodic memories for dream cycle");
    return 0;
  }

  let lessonsCreated = 0;

  // 2. Cluster by content similarity and extract patterns
  const clusters = clusterBySimilarity(episodic);
  for (const cluster of clusters) {
    if (cluster.entries.length < 2) continue;

    const pattern = extractPattern(cluster.entries);
    if (!pattern) continue;

    // Store as personal memory layer (insight)
    await storeMemory({
      content: pattern,
      layer: "personal",
      tags: ["dream-cycle", "auto-generated"],
      metadata: { sourceEntries: cluster.entries.map((e) => e.id) },
    });

    lessonsCreated++;
  }

  console.log(`[Memory] Dream cycle complete — ${lessonsCreated} lessons created`);
  return lessonsCreated;
}

interface Cluster {
  entries: Array<{ id: string; content: string }>;
}

function clusterBySimilarity(
  entries: Array<{ id: string; content: string; score: number }>
): Cluster[] {
  const clusters: Cluster[] = [];
  const used = new Set<string>();

  for (const entry of entries) {
    if (used.has(entry.id)) continue;
    const cluster: Cluster = { entries: [entry] };
    used.add(entry.id);

    for (const other of entries) {
      if (used.has(other.id)) continue;
      // If score > 0.7, consider similar enough to cluster
      if (entry.score > 0.7 || similarityHeuristic(entry.content, other.content) > 0.5) {
        cluster.entries.push(other);
        used.add(other.id);
      }
    }

    clusters.push(cluster);
  }

  return clusters;
}

function similarityHeuristic(a: string, b: string): number {
  const wordsA = new Set(a.toLowerCase().split(/\s+/));
  const wordsB = new Set(b.toLowerCase().split(/\s+/));
  const intersection = new Set([...wordsA].filter((w) => wordsB.has(w)));
  const union = new Set([...wordsA, ...wordsB]);
  return intersection.size / (union.size || 1);
}

function extractPattern(
  entries: Array<{ id: string; content: string }>
): string | null {
  const combined = entries.map((e) => e.content).join("\n");
  // Simple extraction: first sentence of each entry, or common phrases
  const sentences = combined.split(/[.!?]+/).filter((s) => s.trim().length > 10);
  return sentences.slice(0, 3).join(". ") + ".";
}
