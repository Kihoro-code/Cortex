/**
 * Native LangChain tools for Cortex agents.
 *
 * These complement the MCP-provided tools (filesystem, memory) with
 * capabilities that require tight integration: shell execution, web fetching.
 */

import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

// ─── Bash / Shell Execution ──────────────────────────────────────────────────

export const bashTool = tool(
  async ({ command, workdir, timeout = 30000 }: { command: string; workdir?: string; timeout?: number }) => {
    console.log(`[Bash] $ ${command}${workdir ? ` (cwd: ${workdir})` : ""}`);
    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: workdir || process.cwd(),
        timeout,
        maxBuffer: 10 * 1024 * 1024, // 10MB
        env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
      });
      const out = stdout.trim();
      const err = stderr.trim();
      if (!out && !err) return "(no output)";
      if (!out) return `(stderr)\n${err}`;
      if (!err) return out;
      return `${out}\n(stderr)\n${err}`;
    } catch (error: any) {
      if (error.killed) return `Error: Command timed out after ${timeout}ms`;
      const stdout = error.stdout?.trim() || "";
      const stderr = error.stderr?.trim() || "";
      const parts = [`Error: ${error.message}`];
      if (stdout) parts.push(`(stdout)\n${stdout}`);
      if (stderr) parts.push(`(stderr)\n${stderr}`);
      return parts.join("\n");
    }
  },
  {
    name: "bash",
    description:
      "Execute a shell command and return the output. Use this to run build tools (npm, cargo, go), tests, linters, git commands, install dependencies, and any other CLI tool.",
    schema: z.object({
      command: z.string().describe("The shell command to execute."),
      workdir: z.string().optional().describe("Working directory for the command. Defaults to project root."),
      timeout: z.number().optional().describe("Timeout in milliseconds (default 30000)."),
    }),
  }
);

// ─── Web Fetch ───────────────────────────────────────────────────────────────

export const webFetchTool = tool(
  async ({ url, format = "text" }: { url: string; format?: string }) => {
    console.log(`[WebFetch] Fetching: ${url}`);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);

      const res = await fetch(url, {
        signal: controller.signal,
        headers: { "User-Agent": "Cortex/1.0" },
      });
      clearTimeout(timer);

      if (!res.ok) {
        // Return status line + first 500 chars of body for error context
        const body = await res.text().catch(() => "(could not read body)");
        return `HTTP ${res.status} ${res.statusText}\n${body.slice(0, 500)}`;
      }

      const contentType = res.headers.get("content-type") || "";

      if (format === "json" || contentType.includes("application/json")) {
        try {
          const json = await res.json();
          return JSON.stringify(json, null, 2);
        } catch {
          // fall through to text
        }
      }

      const text = await res.text();
      // Truncate very large responses
      if (text.length > 100_000) {
        return text.slice(0, 100_000) + `\n\n[Truncated at 100KB — total ${text.length} chars]`;
      }
      return text;
    } catch (error: any) {
      if (error.name === "AbortError") return "Error: Request timed out after 30s";
      return `Error fetching URL: ${error.message}`;
    }
  },
  {
    name: "web_fetch",
    description:
      "Fetch content from a URL. Returns text content (HTML, markdown, JSON, etc). Use this to read documentation, APIs, package info, or any web resource the agent needs to reference.",
    schema: z.object({
      url: z.string().describe("The URL to fetch."),
      format: z.string().optional().describe("Format hint: 'text' (default) or 'json'."),
    }),
  }
);

// ─── Export All ───────────────────────────────────────────────────────────────

export const nativeTools = [bashTool, webFetchTool];
