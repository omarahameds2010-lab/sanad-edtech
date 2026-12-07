import type { AttemptReviewQuestion } from "@/app/lib/api";

/**
 * Presentation helpers for the attempt review (pure, unit-tested).
 * They only translate server values; nothing is inferred.
 */

export function reviewOptionText(
  question: AttemptReviewQuestion,
  value: unknown,
): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    const option = question.options?.find((item) => item.id === value);
    return option?.text ?? value;
  }
  if (typeof value === "object") {
    const raw = value as Record<string, unknown>;
    const id = raw.optionId ?? raw.answer ?? raw.correctOptionId;
    if (typeof id === "string") {
      const option = question.options?.find((item) => item.id === id);
      return option?.text ?? id;
    }
  }
  return String(value);
}

export type ReviewVerdictTone = "correct" | "wrong" | "manual";

export function reviewVerdict(question: AttemptReviewQuestion): {
  label: string;
  tone: ReviewVerdictTone;
} {
  if (question.isCorrect === true) {
    return { label: "إجابة صح", tone: "correct" };
  }
  if (question.isCorrect === false) {
    return { label: "محتاج مراجعة", tone: "wrong" };
  }
  return { label: "تصحيح يدوي", tone: "manual" };
}
