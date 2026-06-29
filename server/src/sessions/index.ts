import { getRedis, cacheGet, cacheSet } from "../redis.js";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface SessionData {
  id: string;
  title: string;
  status: "active" | "completed" | "archived";
  projectPath?: string;
  messages: Array<{
    node: string;
    message: string;
    timestamp: number;
  }>;
  toolCalls: Array<{
    node: string;
    tool: string;
    input: unknown;
    output: string;
    duration: number;
    status: string;
    timestamp: number;
  }>;
  tokens: number;
  createdAt: string;
  updatedAt: string;
}

// ─── In-memory fallback store ─────────────────────────────────────────────────

const sessions = new Map<string, SessionData>();

// ─── CRUD ───────────────────────────────────────────────────────────────────────

export function createSession(title: string, projectPath?: string): SessionData {
  const id = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const session: SessionData = {
    id,
    title,
    status: "active",
    projectPath,
    messages: [],
    toolCalls: [],
    tokens: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  sessions.set(id, session);
  return session;
}

export function getSession(sessionId: string): SessionData | undefined {
  return sessions.get(sessionId);
}

export function listSessions(status?: string): SessionData[] {
  const all = Array.from(sessions.values());
  if (status) return all.filter((s) => s.status === status);
  return all.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function saveMessage(
  sessionId: string,
  msg: { node: string; message: string; timestamp: number }
): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.messages.push(msg);
  session.updatedAt = new Date().toISOString();
}

export function saveToolCall(
  sessionId: string,
  tc: { node: string; tool: string; input: unknown; output: string; duration: number; status: string; timestamp: number }
): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.toolCalls.push(tc);
  session.updatedAt = new Date().toISOString();
}

export function addTokens(sessionId: string, tokens: number): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.tokens += tokens;
  session.updatedAt = new Date().toISOString();
}

export function completeSession(sessionId: string): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.status = "completed";
  session.updatedAt = new Date().toISOString();
}

export function archiveSession(sessionId: string): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.status = "archived";
  session.updatedAt = new Date().toISOString();
}

export function deleteSession(sessionId: string): boolean {
  return sessions.delete(sessionId);
}

/**
 * Resume a session — returns the stored messages to rehydrate the UI.
 */
export function restoreSession(sessionId: string): SessionData | null {
  const session = sessions.get(sessionId);
  if (!session) return null;
  return session;
}
