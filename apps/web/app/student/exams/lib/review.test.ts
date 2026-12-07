import { describe, expect, it } from "vitest";
import type { AttemptReviewQuestion } from "@/app/lib/api";
import { reviewOptionText, reviewVerdict } from "./review";

function question(
  over: Partial<AttemptReviewQuestion> = {},
): AttemptReviewQuestion {
  return {
    id: "q1",
    type: "MCQ",
    text: "سؤال",
    points: 1,
    options: [
      { id: "a", text: "الخيار الأول" },
      { id: "b", text: "الخيار الثاني" },
    ],
    studentAnswer: null,
    isCorrect: null,
    correctAnswer: null,
    explanation: null,
    ...over,
  };
}

describe("reviewOptionText", () => {
  it("maps an option id to its text", () => {
    expect(reviewOptionText(question(), "b")).toBe("الخيار الثاني");
  });

  it("reads an object answer shape", () => {
    expect(reviewOptionText(question(), { optionId: "a" })).toBe(
      "الخيار الأول",
    );
  });

  it("falls back to the raw value when the option is unknown", () => {
    expect(reviewOptionText(question(), "zz")).toBe("zz");
  });

  it("returns null for an empty answer", () => {
    expect(reviewOptionText(question(), null)).toBeNull();
    expect(reviewOptionText(question(), "")).toBeNull();
  });

  it("passes written answers through", () => {
    expect(
      reviewOptionText(question({ options: null }), "إجابة مقالية"),
    ).toBe("إجابة مقالية");
  });
});

describe("reviewVerdict", () => {
  it("labels a correct answer", () => {
    expect(reviewVerdict(question({ isCorrect: true }))).toEqual({
      label: "إجابة صح",
      tone: "correct",
    });
  });

  it("labels a wrong answer for review", () => {
    expect(reviewVerdict(question({ isCorrect: false }))).toEqual({
      label: "محتاج مراجعة",
      tone: "wrong",
    });
  });

  it("marks written questions as manual", () => {
    expect(reviewVerdict(question({ isCorrect: null }))).toEqual({
      label: "تصحيح يدوي",
      tone: "manual",
    });
  });
});
