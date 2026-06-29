export interface ParsedDocument {
  text: string;
  metadata: Record<string, string>;
}

/**
 * Parse documents in multiple formats into plain text.
 */
export function parseDocument(
  content: string | Buffer,
  filename: string,
  mimeType: string
): ParsedDocument {
  const text = typeof content === "string" ? content : content.toString("utf-8");
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";

  const metadata: Record<string, string> = {
    filename,
    mimeType,
    extension: ext,
  };

  switch (ext) {
    case "md":
    case "markdown":
      return { text: stripMarkdownSyntax(text), metadata };

    case "json":
      return { text: flattenJson(text), metadata };

    case "txt":
    case "csv":
    case "log":
      return { text, metadata };

    case "ts":
    case "tsx":
    case "js":
    case "jsx":
    case "py":
    case "rs":
    case "go":
    case "java":
    case "cpp":
    case "c":
    case "h":
    case "css":
    case "html":
    case "yaml":
    case "yml":
    case "toml":
    case "xml":
      return { text: `[${ext} file: ${filename}]\n\n${text}`, metadata };

    default:
      return { text, metadata };
  }
}

function stripMarkdownSyntax(md: string): string {
  return md
    .replace(/#{1,6}\s+/g, "")          // Remove headings markers
    .replace(/\*\*(.+?)\*\*/g, "$1")     // Bold
    .replace(/\*(.+?)\*/g, "$1")         // Italic
    .replace(/`{1,3}[^`]*`{1,3}/g, "")   // Inline/block code
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // Links
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "")  // Images
    .trim();
}

function flattenJson(json: string): string {
  try {
    const obj = JSON.parse(json);
    return JSON.stringify(obj, null, 2);
  } catch {
    return json;
  }
}
