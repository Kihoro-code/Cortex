/**
 * Text chunking with overlap.
 * Splits text into chunks of approximately maxTokens tokens
 * with the specified overlap between consecutive chunks.
 */
export function chunkText(
  text: string,
  maxTokens: number = 512,
  overlap: number = 50
): string[] {
  // Rough token estimation: 1 token ≈ 4 characters
  const maxChars = maxTokens * 4;
  const overlapChars = overlap * 4;

  const chunks: string[] = [];
  const sentences = splitIntoSentences(text);

  let currentChunk = "";
  for (const sentence of sentences) {
    if (currentChunk.length + sentence.length > maxChars && currentChunk.length > 0) {
      chunks.push(currentChunk.trim());

      // Start new chunk with overlap from the end of the previous chunk
      const overlapText = currentChunk.slice(-overlapChars);
      currentChunk = overlapText + " " + sentence;
    } else {
      currentChunk += (currentChunk ? " " : "") + sentence;
    }
  }

  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

function splitIntoSentences(text: string): string[] {
  // Split on sentence boundaries: . ! ? followed by space and capital letter or end
  const raw = text.split(/(?<=[.!?])\s+(?=[A-Z])/);
  // Further split any remaining long segments by newlines
  const result: string[] = [];
  for (const segment of raw) {
    if (segment.length > 2000) {
      result.push(...segment.split(/\n\s*\n/));
    } else {
      result.push(segment);
    }
  }
  return result.filter((s) => s.trim().length > 0);
}
