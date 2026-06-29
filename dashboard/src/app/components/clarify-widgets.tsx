import { useState } from "react";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import type { ClarifyQuestion } from "../socket";

// ─── Shared ───────────────────────────────────────────────────────

interface WidgetProps {
  question: ClarifyQuestion;
  onAnswer: (answer: unknown) => void;
}

function QuestionHeader({ question }: { question: ClarifyQuestion }) {
  return (
    <div className="mb-3">
      <p className="text-zinc-100 font-medium leading-snug" style={{ fontSize: "0.8rem" }}>
        {question.question}
      </p>
      {question.context && (
        <p className="text-zinc-500 mt-1" style={{ fontSize: "0.68rem" }}>
          {question.context}
        </p>
      )}
    </div>
  );
}

function AnsweredBadge({ value }: { value: string }) {
  return (
    <div className="flex items-center gap-1.5 mt-1">
      <div className="w-4 h-4 rounded-full bg-indigo-500/20 flex items-center justify-center">
        <Check size={9} className="text-indigo-400" />
      </div>
      <span className="text-indigo-400" style={{ fontSize: "0.7rem" }}>{value}</span>
    </div>
  );
}

function CardShell({ children, answered }: { children: React.ReactNode; answered?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={`mx-5 mb-2 p-3.5 rounded-xl border backdrop-blur-sm ${
        answered
          ? "border-indigo-500/15 bg-indigo-500/[0.03]"
          : "border-zinc-700/60 bg-zinc-900/60"
      }`}
    >
      {children}
    </motion.div>
  );
}

// ─── PickOneWidget ────────────────────────────────────────────────

function PickOneWidget({ question, onAnswer }: WidgetProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);

  const handleSubmit = () => {
    if (!selected || answered) return;
    setAnswered(true);
    onAnswer(selected);
  };

  return (
    <CardShell answered={answered}>
      <QuestionHeader question={question} />
      {answered ? (
        <AnsweredBadge value={selected!} />
      ) : (
        <div className="space-y-1.5">
          {(question.options ?? []).map((opt) => (
            <button
              key={opt}
              onClick={() => setSelected(opt)}
              className={`w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-lg border transition-all ${
                selected === opt
                  ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-300"
                  : "border-zinc-700/50 bg-zinc-800/40 text-zinc-400 hover:border-zinc-600 hover:text-zinc-300"
              }`}
              style={{ fontSize: "0.75rem" }}
            >
              <span
                className={`w-3.5 h-3.5 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                  selected === opt ? "border-indigo-500 bg-indigo-500" : "border-zinc-600"
                }`}
              >
                {selected === opt && (
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                )}
              </span>
              {opt}
            </button>
          ))}
          <button
            onClick={handleSubmit}
            disabled={!selected}
            className="mt-2 w-full py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
            style={{ fontSize: "0.72rem" }}
          >
            Confirm
          </button>
        </div>
      )}
    </CardShell>
  );
}

// ─── PickManyWidget ───────────────────────────────────────────────

function PickManyWidget({ question, onAnswer }: WidgetProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [answered, setAnswered] = useState(false);

  const toggle = (opt: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(opt) ? next.delete(opt) : next.add(opt);
      return next;
    });
  };

  const handleSubmit = () => {
    if (answered) return;
    setAnswered(true);
    onAnswer([...selected]);
  };

  return (
    <CardShell answered={answered}>
      <QuestionHeader question={question} />
      {answered ? (
        <AnsweredBadge value={selected.size > 0 ? [...selected].join(", ") : "None selected"} />
      ) : (
        <div className="space-y-1.5">
          {(question.options ?? []).map((opt) => {
            const on = selected.has(opt);
            return (
              <button
                key={opt}
                onClick={() => toggle(opt)}
                className={`w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-lg border transition-all ${
                  on
                    ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-300"
                    : "border-zinc-700/50 bg-zinc-800/40 text-zinc-400 hover:border-zinc-600 hover:text-zinc-300"
                }`}
                style={{ fontSize: "0.75rem" }}
              >
                <span
                  className={`w-3.5 h-3.5 rounded flex-shrink-0 border-2 flex items-center justify-center transition-colors ${
                    on ? "border-indigo-500 bg-indigo-500" : "border-zinc-600"
                  }`}
                >
                  {on && <Check size={9} className="text-white" />}
                </span>
                {opt}
              </button>
            );
          })}
          <button
            onClick={handleSubmit}
            className="mt-2 w-full py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 text-white transition-colors"
            style={{ fontSize: "0.72rem" }}
          >
            Confirm {selected.size > 0 ? `(${selected.size} selected)` : ""}
          </button>
        </div>
      )}
    </CardShell>
  );
}

// ─── ConfirmWidget ────────────────────────────────────────────────

function ConfirmWidget({ question, onAnswer }: WidgetProps) {
  const [answered, setAnswered] = useState(false);
  const [choice, setChoice] = useState<"yes" | "no" | null>(null);

  const handle = (v: "yes" | "no") => {
    if (answered) return;
    setChoice(v);
    setAnswered(true);
    onAnswer(v);
  };

  return (
    <CardShell answered={answered}>
      <QuestionHeader question={question} />
      {answered ? (
        <AnsweredBadge value={choice === "yes" ? "Yes" : "No"} />
      ) : (
        <div className="flex gap-2">
          <button
            onClick={() => handle("yes")}
            className="flex-1 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors"
            style={{ fontSize: "0.75rem" }}
          >
            Yes
          </button>
          <button
            onClick={() => handle("no")}
            className="flex-1 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors"
            style={{ fontSize: "0.75rem" }}
          >
            No
          </button>
        </div>
      )}
    </CardShell>
  );
}

// ─── AskTextWidget ────────────────────────────────────────────────

function AskTextWidget({ question, onAnswer }: WidgetProps) {
  const [text, setText] = useState("");
  const [answered, setAnswered] = useState(false);

  const handleSubmit = () => {
    if (answered) return;
    const value = text.trim() || "(no response)";
    setAnswered(true);
    onAnswer(value);
  };

  return (
    <CardShell answered={answered}>
      <QuestionHeader question={question} />
      {answered ? (
        <AnsweredBadge value={text.trim() || "(no response)"} />
      ) : (
        <div className="space-y-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={question.placeholder ?? "Type your answer..."}
            rows={2}
            className="w-full bg-zinc-800/60 border border-zinc-700/60 rounded-lg px-3 py-2 text-zinc-200 placeholder-zinc-600 resize-none focus:outline-none focus:border-indigo-500/50 transition-colors"
            style={{ fontSize: "0.75rem" }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSubmit();
            }}
          />
          <button
            onClick={handleSubmit}
            className="w-full py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 text-white transition-colors"
            style={{ fontSize: "0.72rem" }}
          >
            Submit
          </button>
          <p className="text-zinc-600 text-center" style={{ fontSize: "0.6rem" }}>
            ⌘↵ to submit
          </p>
        </div>
      )}
    </CardShell>
  );
}

// ─── Router ───────────────────────────────────────────────────────

export function ClarifyQuestionWidget({
  question,
  onAnswer,
}: {
  question: ClarifyQuestion;
  onAnswer: (answer: unknown) => void;
}) {
  switch (question.type) {
    case "pick_one":  return <PickOneWidget  question={question} onAnswer={onAnswer} />;
    case "pick_many": return <PickManyWidget question={question} onAnswer={onAnswer} />;
    case "confirm":   return <ConfirmWidget  question={question} onAnswer={onAnswer} />;
    case "ask_text":  return <AskTextWidget  question={question} onAnswer={onAnswer} />;
    default:          return null;
  }
}
