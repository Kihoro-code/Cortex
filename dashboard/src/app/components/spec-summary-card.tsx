import { motion } from "motion/react";
import { Check, X, FileText } from "lucide-react";
import type { ClarifySummary } from "../socket";

interface SpecSummaryCardProps {
  summary: ClarifySummary;
  onApprove: () => void;
  onCancel: () => void;
}

function formatAnswer(answer: unknown): string {
  if (Array.isArray(answer)) {
    return (answer as string[]).length > 0 ? (answer as string[]).join(", ") : "None selected";
  }
  if (typeof answer === "string") {
    if (answer === "yes") return "Yes";
    if (answer === "no") return "No";
    return answer;
  }
  return String(answer);
}

export function SpecSummaryCard({ summary, onApprove, onCancel }: SpecSummaryCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="mx-5 mb-3 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.04] backdrop-blur-sm overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-indigo-500/15">
        <div className="w-6 h-6 rounded-lg bg-indigo-500/15 flex items-center justify-center">
          <FileText size={12} className="text-indigo-400" />
        </div>
        <div>
          <p className="text-indigo-300 font-semibold" style={{ fontSize: "0.75rem" }}>
            Spec Summary
          </p>
          <p className="text-zinc-600" style={{ fontSize: "0.62rem" }}>
            Review your requirements before execution begins
          </p>
        </div>
      </div>

      {/* Original prompt */}
      <div className="px-4 py-2.5 border-b border-zinc-800/60">
        <p className="text-zinc-600 mb-0.5" style={{ fontSize: "0.62rem" }}>
          ORIGINAL TASK
        </p>
        <p className="text-zinc-300 leading-snug" style={{ fontSize: "0.75rem" }}>
          {summary.originalPrompt}
        </p>
      </div>

      {/* Q&A pairs */}
      <div className="px-4 py-3 space-y-2.5">
        {summary.pairs.map(({ question: q, answer: a }, idx) => (
          <div key={q.id} className="flex items-start gap-2">
            <span
              className="mt-0.5 w-4 h-4 rounded flex-shrink-0 bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center"
            >
              <Check size={8} className="text-indigo-400" />
            </span>
            <div className="min-w-0">
              <p className="text-zinc-500 leading-tight" style={{ fontSize: "0.65rem" }}>
                {q.question}
              </p>
              <p className="text-zinc-200 font-medium leading-tight mt-0.5" style={{ fontSize: "0.75rem" }}>
                {formatAnswer(a)}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="px-4 py-3 border-t border-zinc-800/60 flex items-center gap-2">
        <button
          onClick={onApprove}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-colors"
          style={{ fontSize: "0.75rem" }}
        >
          <Check size={13} />
          Approve & Execute
        </button>
        <button
          onClick={onCancel}
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-700/50 bg-zinc-800/40 text-zinc-400 hover:text-zinc-300 hover:border-zinc-600 transition-colors"
          style={{ fontSize: "0.75rem" }}
        >
          <X size={13} />
          Cancel
        </button>
      </div>
    </motion.div>
  );
}
