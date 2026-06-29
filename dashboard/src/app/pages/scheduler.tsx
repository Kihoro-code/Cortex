import { useState, useEffect, useCallback } from "react";
import { useCortex } from "../socket";
import { Clock, Play, Pause, Trash2, Plus, CheckCircle2, AlertCircle, Calendar } from "lucide-react";

interface ScheduledJob {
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

export default function SchedulerPage() {
  const { socket } = useCortex() as any;
  const [jobs, setJobs] = useState<ScheduledJob[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newJob, setNewJob] = useState({ name: "", cron: "0 9 * * *", prompt: "", agentId: "coder" });

  useEffect(() => {
    if (!socket) return;
    socket.emit("scheduler:list");
    socket.on("scheduler:list_result", (data: ScheduledJob[]) => setJobs(data));
    socket.on("scheduler:job_started", () => socket.emit("scheduler:list"));
    socket.on("scheduler:job_completed", () => socket.emit("scheduler:list"));
    return () => {
      socket.off("scheduler:list_result");
      socket.off("scheduler:job_started");
      socket.off("scheduler:job_completed");
    };
  }, [socket]);

  const handleCreate = () => {
    if (!socket || !newJob.name || !newJob.prompt) return;
    socket.emit("scheduler:create", {
      name: newJob.name,
      cronExpression: newJob.cron,
      prompt: newJob.prompt,
      agentId: newJob.agentId,
    });
    setShowCreate(false);
    setNewJob({ name: "", cron: "0 9 * * *", prompt: "", agentId: "coder" });
    setTimeout(() => socket.emit("scheduler:list"), 500);
  };

  const handleToggle = (jobId: string, enabled: boolean) => {
    if (!socket) return;
    socket.emit("scheduler:toggle", { taskId: jobId, enabled });
  };

  const handleRunNow = (jobId: string) => {
    if (!socket) return;
    socket.emit("scheduler:run", { taskId: jobId });
  };

  const handleDelete = (jobId: string) => {
    if (!socket) return;
    socket.emit("scheduler:delete", { taskId: jobId });
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  };

  return (
    <div className="h-full flex flex-col p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Clock className="w-6 h-6 text-amber-400" />
            Scheduler
          </h1>
          <p className="text-zinc-400 text-sm mt-1">Cron-based automated agent runs</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> New Job
        </button>
      </div>

      {/* Create form */}
      {showCreate && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-300">Create Scheduled Job</h3>
          <input
            type="text"
            placeholder="Job name"
            value={newJob.name}
            onChange={(e) => setNewJob({ ...newJob, name: e.target.value })}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-600"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Cron expression (e.g. 0 9 * * *)"
              value={newJob.cron}
              onChange={(e) => setNewJob({ ...newJob, cron: e.target.value })}
              className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-600"
            />
            <input
              type="text"
              placeholder="Agent ID"
              value={newJob.agentId}
              onChange={(e) => setNewJob({ ...newJob, agentId: e.target.value })}
              className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-600"
            />
          </div>
          <textarea
            placeholder="Prompt for the agent to execute..."
            value={newJob.prompt}
            onChange={(e) => setNewJob({ ...newJob, prompt: e.target.value })}
            rows={3}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-600"
          />
          <div className="flex gap-2 justify-end">
            <button onClick={() => setShowCreate(false)} className="px-3 py-1.5 text-zinc-400 text-sm hover:text-white">
              Cancel
            </button>
            <button onClick={handleCreate} className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm">
              Create
            </button>
          </div>
        </div>
      )}

      {/* Job list */}
      <div className="flex-1 overflow-y-auto space-y-2">
        {jobs.length === 0 && (
          <div className="text-zinc-500 text-center py-12">
            <Clock className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p>No scheduled tasks. Create one to automate agent runs.</p>
          </div>
        )}
        {jobs.map((job) => (
          <div
            key={job.id}
            className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 hover:border-zinc-700 transition-colors"
          >
            <div className="flex items-start justify-between mb-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-zinc-200">{job.name}</span>
                  {job.lastStatus === "error" && <AlertCircle className="w-3.5 h-3.5 text-red-400" />}
                  {job.lastStatus === "success" && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                </div>
                <p className="text-xs text-zinc-500 mt-0.5 font-mono">{job.cronExpression}</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleRunNow(job.id)}
                  className="p-1.5 hover:bg-zinc-800 rounded text-zinc-500 hover:text-amber-400 transition-colors"
                  title="Run now"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleToggle(job.id, !job.enabled)}
                  className="p-1.5 hover:bg-zinc-800 rounded text-zinc-500 hover:text-white transition-colors"
                  title={job.enabled ? "Pause" : "Resume"}
                >
                  {job.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => handleDelete(job.id)}
                  className="p-1.5 hover:bg-zinc-800 rounded text-zinc-600 hover:text-red-400 transition-colors"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <p className="text-xs text-zinc-400 truncate">{job.prompt.slice(0, 100)}</p>
            <div className="flex items-center gap-3 mt-2 text-xs text-zinc-600">
              <span>{job.agentId ?? "default"}</span>
              {job.lastRun && <span>Last: {new Date(job.lastRun).toLocaleString()}</span>}
              {job.lastError && <span className="text-red-400 truncate max-w-xs">{job.lastError}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
