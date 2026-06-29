import cron from "node-cron";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface ScheduledJob {
  id: string;
  name: string;
  cronExpression: string;
  prompt: string;
  agentId?: string;
  enabled: boolean;
  lastRun?: string;
  nextRun?: string;
  lastStatus?: "success" | "error";
  lastError?: string;
}

// ─── In-memory store ───────────────────────────────────────────────────────────

const jobs = new Map<string, ScheduledJob>();
const cronTasks = new Map<string, cron.ScheduledTask>();

// ─── Callback (injected by index.ts for agent execution) ───────────────────────

type JobExecuteCallback = (job: ScheduledJob) => Promise<void>;
let executeCallback: JobExecuteCallback = async () => {};

export function setJobExecuteCallback(cb: JobExecuteCallback): void {
  executeCallback = cb;
}

// ─── CRUD ───────────────────────────────────────────────────────────────────────

export function scheduleTask(
  name: string,
  cronExpression: string,
  prompt: string,
  agentId?: string
): ScheduledJob {
  const id = `job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const job: ScheduledJob = {
    id,
    name,
    cronExpression,
    prompt,
    agentId,
    enabled: true,
  };

  // Start cron task
  const task = cron.schedule(cronExpression, async () => {
    console.log(`[Scheduler] Running job: ${name}`);
    try {
      await executeCallback(job);
      job.lastStatus = "success";
      job.lastError = undefined;
    } catch (err: any) {
      job.lastStatus = "error";
      job.lastError = err.message;
      console.error(`[Scheduler] Job ${name} failed:`, err.message);
    }
    job.lastRun = new Date().toISOString();
  });

  cronTasks.set(id, task);
  jobs.set(id, job);

  console.log(`[Scheduler] Scheduled "${name}" — ${cronExpression}`);
  return job;
}

export function cancelTask(taskId: string): boolean {
  const task = cronTasks.get(taskId);
  if (task) {
    task.stop();
    cronTasks.delete(taskId);
  }
  return jobs.delete(taskId);
}

export function listScheduled(): ScheduledJob[] {
  return Array.from(jobs.values());
}

export function getScheduledTask(taskId: string): ScheduledJob | undefined {
  return jobs.get(taskId);
}

export function toggleTask(taskId: string, enabled: boolean): ScheduledJob | null {
  const job = jobs.get(taskId);
  if (!job) return null;

  job.enabled = enabled;
  const task = cronTasks.get(taskId);

  if (enabled && !task) {
    const newTask = cron.schedule(job.cronExpression, async () => {
      try {
        await executeCallback(job);
        job.lastStatus = "success";
      } catch (err: any) {
        job.lastStatus = "error";
        job.lastError = err.message;
      }
      job.lastRun = new Date().toISOString();
    });
    cronTasks.set(taskId, newTask);
  } else if (!enabled && task) {
    task.stop();
    cronTasks.delete(taskId);
  }

  return job;
}

/**
 * Manually trigger a scheduled job immediately.
 */
export async function runNow(taskId: string): Promise<void> {
  const job = jobs.get(taskId);
  if (!job) throw new Error(`Job ${taskId} not found`);
  if (job.enabled === false) throw new Error(`Job ${taskId} is disabled`);

  console.log(`[Scheduler] Manually triggering: ${job.name}`);
  await executeCallback(job);
  job.lastRun = new Date().toISOString();
  job.lastStatus = "success";
}
