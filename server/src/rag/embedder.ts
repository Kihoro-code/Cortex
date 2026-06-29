import { generateEmbeddings } from "../memory/embeddings.js";

export interface EmbedResult {
  vector: number[];
  metadata: Record<string, unknown>;
}

export interface ChunkInput {
  content: string;
  metadata: Record<string, unknown>;
}

/**
 * Generate embeddings for text chunks in batch.
 */
export async function embedChunks(chunks: ChunkInput[]): Promise<EmbedResult[]> {
  const texts = chunks.map((c) => c.content);
  const vectors = await generateEmbeddings(texts);

  return chunks.map((chunk, i) => ({
    vector: vectors[i],
    metadata: chunk.metadata,
  }));
}
