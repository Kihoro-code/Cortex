import { useState, useEffect, useCallback } from "react";
import { useCortex } from "../socket";
import { ListTodo, Play, Pause, XCircle, CheckCircle2, AlertCircle, Clock, ChevronRight, RefreshCw } from "lucide-react";

interface PlanTask {
  id: string;
  title: string;
  description: string;
  order: number;
  agentId?: string;
  status: "pending" | "running" | "review" | "done" | "failed";
  result?: string;
  reviewPass1?: boolean;
  reviewPass2?: boolean;
  reviewNotes?: string;
}

interface Plan {
  id: string;
  prompt: string;
  status: "draft" | "approved" | "executing" | "done" | "failed";
  tasks: PlanTask[];
  createdAt: string;
}

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-zinc-800 text-zinc-400",
  running: "bg-blue-900/30 text-blue-400 border-blue-800",
  review: "bg-amber-900/20 text-amber-400 border-amber-800",
  done: "bg-emerald-900/20 text-emerald-400 border-emerald-800",
  failed: "bg-red-900/20 text-red-400 border-red-800",
};

export default function PlansPage() {
  const { socket } = useCortex() as any;
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [executing, setExecuting] = useState(false);

  useEffect(() => {
    if (!socket) return;
    socket.emit("plan:list");
    socket.on("plan:list_result", (data: Plan[]) => setPlans(data));
    socket.on("plan:task_started", () => socket.emit("plan:list"));
    socket.on("plan:task_completed", () => socket.emit("plan:list"));
    socket.on("plan:task_failed", () => socket.emit("plan:list"));
    socket.on("plan:completed", () => { socket.emit("plan:list"); setExecuting(false); });
    socket.on("plan:review_result", () => socket.emit("plan:list"));
    return () => {
      socket.off("plan:list_result");
      socket.off("plan:task_started");
      socket.off("plan:task_completed");
      socket.off("plan:task_failed");
      socket.off("plan:completed");
      socket.off("plan:review_result");
    };
  }, [socket]);

  const handleApprove = (planId: string) => {
    if (!socket) return;
    socket.emit("plan:approve", { planId });
    setExecuting(true);
  };

  const handleDelete = (planId: string) => {
    if (!socket) return;
    socket.emit("plan:delete", { planId });
    setPlans((prev) => prev.filter((p) => p.id !== planId));
    if (selectedPlan?.id === planId) setSelectedPlan(null);
  };

  const completed = selectedPlan?.tasks.filter((t) => t.status === "done").length ?? 0;
  const total = selectedPlan?.tasks.length ?? 0;
  const progress = total > 0 ? (completed / total) * 100 : 0;

  return (
    <div className="h-full flex p-6 gap-6">
      {/* Plan list */}
      <div className="w-80 flex flex-col space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <ListTodo className="w-6 h-6 text-emerald-400" />
            Plans
          </h1>
          <p className="text-zinc-400 text-sm mt-1">Subagent execution plans</p>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2">
          {plans.length === 0 && (
            <p className="text-zinc-600 text-sm text-center py-8">No plans yet. Run Clarify Mode to generate a plan.</p>
          )}
          {plans.map((plan) => (
            <button
              key={plan.id}
              onClick={() => setSelectedPlan(plan)}
              className={`w-full text-left p-3 rounded-lg border transition-colors ${
                selectedPlan?.id === plan.id
                  ? "bg-zinc-800 border-zinc-600"
                  : "bg-zinc-900 border-zinc-800 hover:border-zinc-700"
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-zinc-200 truncate pr-2">{plan.prompt.slice(0, 40)}</span>
                <span className={`text-xs px-1.5 py-0.5 rounded ${STATUS_STYLES[plan.status]}`}>
                  {plan.status}
                </span>
              </div>
              <p className="text-xs text-zinc-500">{plan.tasks.length} tasks · {new Date(plan.createdAt).toLocaleDateString()}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Plan detail */}
      <div className="flex-1 flex flex-col space-y-4">
        {!selectedPlan ? (
          <div className="flex-1 flex items-center justify-center text-zinc-600">
            <p>Select a plan to view details</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">{selectedPlan.prompt.slice(0, 60)}</h2>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`text-xs px-2 py-0.5 rounded ${STATUS_STYLES[selectedPlan.status]}`}>
                    {selectedPlan.status}
                  </span>
                  <span className="text-xs text-zinc-500">{total} tasks</span>
                </div>
              </div>
              <div className="flex gap-2">
                {selectedPlan.status === "draft" && (
                  <button
                    onClick={() => handleApprove(selectedPlan.id)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm flex items-center gap-1"
                  >
                    <Play className="w-3.5 h-3.5" /> Execute
                  </button>
                )}
                <button
                  onClick={() => handleDelete(selectedPlan.id)}
                  className="p-1.5 hover:bg-zinc-800 rounded text-zinc-600 hover:text-red-400 transition-colors"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Progress bar */}
            {selectedPlan.status !== "draft" && (
              <div className="bg-zinc-900 rounded-full h-2 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}

            {/* Tasks */}
            <div className="flex-1 overflow-y-auto space-y-2">
              {selectedPlan.tasks
                .sort((a, b) => a.order - b.order)
                .map((task) => (
                  <div
                    key={task.id}
                    className={`p-3 rounded-lg border ${
                      task.status === "running" ? "border-blue-700 bg-blue-950/20" :
                      task.status === "done" ? "border-emerald-800/50 bg-emerald-950/10" :
                      task.status === "failed" ? "border-red-800/50 bg-red-950/10" :
                      "border-zinc-800 bg-zinc-900"
                    }`}
                  >
                    <div className="flex items-start justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-zinc-500">#{task.order}</span>
                        <span className="text-sm font-medium text-zinc-200">{task.title}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {task.agentId && (
                          <span className="text-xs text-zinc-500 bg-zinc-800 px-1.5 py-0.5 rounded">
                            {task.agentId}
                          </span>
                        )}
                        <span className={`text-xs px-1.5 py-0.5 rounded border ${STATUS_STYLES[task.status]}`}>
                          {task.status === "running" ? (
                            <RefreshCw className="w-3 h-3 animate-spin inline" />
                          ) : task.status === "done" ? (
                            <CheckCircle2 className="w-3 h-3 inline" />
                          ) : task.status === "failed" ? (
                            <AlertCircle className="w-3 h-3 inline" />
                          ) : (
                            task.status
                          )}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-500">{task.description}</p>
                    {task.reviewPass1 !== undefined && (
                      <div className="flex gap-2 mt-2 text-xs">
                        <span className={task.reviewPass1 ? "text-emerald-500" : "text-red-500"}>
                          Spec: {task.reviewPass1 ? "✓" : "✗"}
                        </span>
                        {task.reviewPass2 !== undefined && (
                          <span className={task.reviewPass2 ? "text-emerald-500" : "text-red-500"}>
                            Quality: {task.reviewPass2 ? "✓" : "✗"}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
