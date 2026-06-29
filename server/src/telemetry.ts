/**
 * Telemetry — structured, file-backed session tracing.
 *
 * Each task produces a trace file at traces/{taskId}.json containing
 * an append-only array of TraceEvent objects written as they occur.
 *
 * At task completion a summary block is appended:
 *   { type: "summary", totalTokens, totalDuration, agentsUsed, toolsCalled, errors }
 *
 * The dashboard Debugger page can browse past traces via GET /api/traces.
 *
 * Inspired by orchestration-layer/17-telemetry/
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TraceEvent {
  id: string;
  sessionId: string;       // taskId
  timestamp: number;
  event: string;           // e.g. "agent.started", "tool.executed", "coordinator.worker_spawned"
  agentId?: string;
  workerId?: string;
  data: Record<string, unknown>;
  duration?: number;       // ms
  tokens?: number;
  status?: "success" | "error" | "warning" | "info";
}

export interface TraceSummary {
  taskId: string;
  startTime: number;
  endTime: number;
  totalDuration: number;
  totalTokens: number;
  agentsUsed: string[];
  toolsCalled: number;
  errors: number;
  eventCount: number;
}

export interface TraceFile {
  taskId: string;
  createdAt: number;
  events: TraceEvent[];
  summary?: TraceSummary;
}

export interface TraceFileMeta {
  taskId: string;
  filePath: string;
  createdAt: number;
  eventCount: number;
  summary?: TraceSummary;
}

// ─── Telemetry class ──────────────────────────────────────────────────────────

class Telemetry {
  private tracesDir: string;
  private activeSessions = new Map<
    string,
    {
      filePath: string;
      startTime: number;
      events: TraceEvent[];
      counter: number;
    }
  >();

  /** Socket.io broadcast function injected at init time. */
  private broadcastFn: ((event: TraceEvent) => void) | null = null;

  constructor() {
    this.tracesDir = path.resolve(__dirname, "../traces");
    this.ensureTracesDir();
  }

  // ─── Init ──────────────────────────────────────────────────────────────────

  init(broadcastFn?: (event: TraceEvent) => void) {
    if (broadcastFn) this.broadcastFn = broadcastFn;
    console.log(`[Telemetry] Traces directory: ${this.tracesDir}`);
  }

  // ─── Session lifecycle ───────────────────────────────────────────────────────

  /** Begin a new trace session for a task. */
  startSession(taskId: string) {
    const filePath = path.join(this.tracesDir, `${taskId}.json`);
    const session = {
      filePath,
      startTime: Date.now(),
      events: [] as TraceEvent[],
      counter: 0,
    };
    this.activeSessions.set(taskId, session);

    // Write the initial file (empty events array)
    this.writeFile(filePath, { taskId, createdAt: session.startTime, events: [] });
    console.log(`[Telemetry] Session started: ${taskId}`);
  }

  /** Finalize a trace session — append summary and close the file. */
  endSession(taskId: string, opts: Partial<TraceSummary> = {}) {
    const session = this.activeSessions.get(taskId);
    if (!session) return;

    const endTime = Date.now();
    const agentsUsed = [
      ...new Set(session.events.map((e) => e.agentId).filter(Boolean) as string[]),
    ];
    const toolsCalled = session.events.filter((e) => e.event.startsWith("tool.")).length;
    const errors = session.events.filter((e) => e.status === "error").length;

    const summary: TraceSummary = {
      taskId,
      startTime: session.startTime,
      endTime,
      totalDuration: endTime - session.startTime,
      totalTokens: opts.totalTokens ?? session.events.reduce((s, e) => s + (e.tokens ?? 0), 0),
      agentsUsed,
      toolsCalled,
      errors,
      eventCount: session.events.length,
    };

    const traceFile: TraceFile = {
      taskId,
      createdAt: session.startTime,
      events: session.events,
      summary,
    };

    this.writeFile(session.filePath, traceFile);
    this.activeSessions.delete(taskId);

    console.log(
      `[Telemetry] Session ended: ${taskId} — ${summary.eventCount} events, ${summary.totalTokens} tokens, ${summary.totalDuration}ms`
    );

    return summary;
  }

  // ─── Event emission ───────────────────────────────────────────────────────

  /**
   * Emit a trace event for a session.
   * Appends to the in-memory buffer, writes to disk, and broadcasts to dashboard.
   */
  emit(
    taskId: string,
    event: string,
    data: Record<string, unknown> = {},
    opts: {
      agentId?: string;
      workerId?: string;
      duration?: number;
      tokens?: number;
      status?: TraceEvent["status"];
    } = {}
  ): TraceEvent | null {
    const session = this.activeSessions.get(taskId);
    if (!session) return null;

    session.counter++;
    const traceEvent: TraceEvent = {
      id: `te-${taskId}-${String(session.counter).padStart(4, "0")}`,
      sessionId: taskId,
      timestamp: Date.now(),
      event,
      data,
      ...opts,
    };

    session.events.push(traceEvent);

    // Append to file (rewrite full file — simple for local use)
    this.appendEvent(session.filePath, session.events, taskId, session.startTime);

    // Broadcast to dashboard
    this.broadcastFn?.(traceEvent);

    return traceEvent;
  }

  // ─── File browser API ─────────────────────────────────────────────────────

  /** List all trace files with metadata (no events). */
  listTraces(): TraceFileMeta[] {
    const files = this.getTraceFiles();
    return files
      .map((filePath) => {
        try {
          const raw = JSON.parse(fs.readFileSync(filePath, "utf-8")) as TraceFile;
          return {
            taskId: raw.taskId,
            filePath,
            createdAt: raw.createdAt,
            eventCount: raw.events?.length ?? 0,
            summary: raw.summary,
          } satisfies TraceFileMeta;
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => (b!.createdAt ?? 0) - (a!.createdAt ?? 0)) as TraceFileMeta[];
  }

  /** Load the full trace for a specific task. */
  getTrace(taskId: string): TraceFile | null {
    // First check active session
    const session = this.activeSessions.get(taskId);
    if (session) {
      return {
        taskId,
        createdAt: session.startTime,
        events: [...session.events],
      };
    }

    const filePath = path.join(this.tracesDir, `${taskId}.json`);
    if (!fs.existsSync(filePath)) return null;

    try {
      return JSON.parse(fs.readFileSync(filePath, "utf-8")) as TraceFile;
    } catch {
      return null;
    }
  }

  /** Delete a trace file. */
  deleteTrace(taskId: string): boolean {
    const filePath = path.join(this.tracesDir, `${taskId}.json`);
    if (!fs.existsSync(filePath)) return false;
    fs.unlinkSync(filePath);
    return true;
  }

  /** Returns traces directory path for introspection. */
  getTracesDir(): string {
    return this.tracesDir;
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private ensureTracesDir() {
    fs.mkdirSync(this.tracesDir, { recursive: true });
  }

  private writeFile(filePath: string, data: TraceFile) {
    try {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    } catch (err) {
      console.error(`[Telemetry] Failed to write trace file: ${filePath}`, err);
    }
  }

  private appendEvent(filePath: string, events: TraceEvent[], taskId: string, createdAt: number) {
    // We rewrite the full file each time — fine for local use with limited event counts.
    // For high-throughput use, switch to newline-delimited JSON (NDJSON).
    try {
      const existing = fs.existsSync(filePath)
        ? (JSON.parse(fs.readFileSync(filePath, "utf-8")) as TraceFile)
        : { taskId, createdAt, events: [] };

      existing.events = events;
      fs.writeFileSync(filePath, JSON.stringify(existing, null, 2));
    } catch {
      // Fallback: full write
      fs.writeFileSync(filePath, JSON.stringify({ taskId, createdAt, events }, null, 2));
    }
  }

  private getTraceFiles(): string[] {
    try {
      return fs
        .readdirSync(this.tracesDir)
        .filter((f) => f.endsWith(".json"))
        .map((f) => path.join(this.tracesDir, f));
    } catch {
      return [];
    }
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const telemetry = new Telemetry();
