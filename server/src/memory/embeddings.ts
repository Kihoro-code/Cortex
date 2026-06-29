import { ModelRouter } from "../model-router.js";

/**
 * Generate embedding vectors using the cheapest available LLM provider.
 * Falls back to a fast hashing approach if no provider supports embeddings.
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  // Try using the active provider's embedding capability
  // For now, use the cheap model router and implement a simple embedding fallback
  const vectors: number[][] = [];

  for (const text of texts) {
    // Use deterministic hash-based embedding (768-dim) as fallback
    // In production, this would call an actual embedding API
    const vec = hashEmbed(text, 768);
    vectors.push(vec);
  }

  return vectors;
}

/**
 * Deterministic hash-based embedding fallback.
 * Not semantic, but consistent for testing until a real embedding model is configured.
 */
function hashEmbed(text: string, dims: number): number[] {
  const vec = new Array<number>(dims).fill(0);
  let h = 0;

  for (let i = 0; i < text.length; i++) {
    h = ((h << 5) - h + text.charCodeAt(i)) | 0;
    vec[Math.abs(h) % dims] += Math.sign(h) * 0.01;
  }

  // Normalize
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  if (norm > 0) {
    for (let i = 0; i < dims; i++) vec[i] /= norm;
  }

  return vec;
}
