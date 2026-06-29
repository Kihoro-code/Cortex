/**
 * Lesson graduation pipeline.
 *
 * Lessons start as "candidate" (created by dream cycle).
 * A human or automated review can graduate them to "accepted"
 * (injected into agent system prompts) or reject them.
 */

interface Lesson {
  id: string;
  content: string;
  status: "candidate" | "accepted" | "rejected";
  rationale?: string;
  source?: string;
  tags?: string[];
}

const lessons: Map<string, Lesson> = new Map();

export function addLesson(lesson: Lesson): void {
  lessons.set(lesson.id, lesson);
}

export function graduate(lessonId: string, rationale: string): Lesson | null {
  const lesson = lessons.get(lessonId);
  if (!lesson || lesson.status !== "candidate") return null;

  lesson.status = "accepted";
  lesson.rationale = rationale;
  lessons.set(lessonId, lesson);
  console.log(`[Memory] Lesson graduated: ${lessonId}`);
  return lesson;
}

export function rejectLesson(lessonId: string, reason: string): Lesson | null {
  const lesson = lessons.get(lessonId);
  if (!lesson) return null;

  lesson.status = "rejected";
  lesson.rationale = reason;
  lessons.set(lessonId, lesson);
  console.log(`[Memory] Lesson rejected: ${lessonId}`);
  return lesson;
}

export function reopenLesson(lessonId: string): Lesson | null {
  const lesson = lessons.get(lessonId);
  if (!lesson || lesson.status === "accepted") return null;

  lesson.status = "candidate";
  lesson.rationale = undefined;
  lessons.set(lessonId, lesson);
  return lesson;
}

export function listLessons(status?: string): Lesson[] {
  const all = Array.from(lessons.values());
  if (status) return all.filter((l) => l.status === status);
  return all;
}

export function getLesson(lessonId: string): Lesson | undefined {
  return lessons.get(lessonId);
}

/**
 * Returns accepted lessons formatted for injection into agent system prompts.
 */
export function getAcceptedLessonsForPrompt(): string {
  const accepted = listLessons("accepted");
  if (accepted.length === 0) return "";

  return `\n\n<learned_principles>\n${accepted
    .map((l) => `- ${l.content}`)
    .join("\n")}\n</learned_principles>`;
}
