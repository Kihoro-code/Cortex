import { scheduleTask } from "./index.js";
import { runDreamCycle } from "../memory/auto-dream.js";
import { decayMemory } from "../memory/index.js";

/**
 * Register built-in system scheduled jobs.
 * Called during server startup.
 */
export function registerBuiltInJobs(): void {
  // Hourly: memory decay
  scheduleTask(
    "Memory Decay",
    "0 * * * *",
    "system:memory_decay",
    undefined
  );

  // Daily: auto-dream cycle (3 AM)
  scheduleTask(
    "Auto-Dream Cycle",
    "0 3 * * *",
    "system:auto_dream",
    undefined
  );

  // Every 5 minutes: health check
  scheduleTask(
    "Health Check",
    "*/5 * * * *",
    "system:health_check",
    undefined
  );

  console.log("[Scheduler] Built-in jobs registered");
}
