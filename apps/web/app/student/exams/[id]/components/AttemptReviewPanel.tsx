"use client";

import type { AttemptReview } from "@/app/lib/api";
import {
  reviewOptionText,
  reviewVerdict,
} from "@/app/student/exams/lib/review";

/**
 * Post-attempt review for the student: every question, their own answer, a
 * verdict, and (only when the exam allows it) the correct answer with the
 * explanation. Rendered from the server payload; nothing is inferred here.
 */
export function AttemptReviewPanel({ review }: { review: AttemptReview }) {
  return (
    <section className="ex-review" aria-label="مراجعة إجاباتك">
      <header className="ex-review-head">
        <p className="sc-eyebrow" style={{ margin: 0 }}>
          مراجعة الإجابات
        </p>
        <h2 className="sc-title" style={{ fontSize: 24, marginTop: 6 }}>
          إيه اللي كان صح وإيه اللي محتاج مراجعة؟
        </h2>
        <p className="sc-meta" style={{ fontSize: 14 }}>
          جاوبت صح على <strong>{review.correctCount}</strong> من{" "}
          <strong>{review.questionCount}</strong>
          {review.totalPoints > 0 && (
            <>
              {" "}
              · <strong>{review.earnedPoints}</strong> من{" "}
              <strong>{review.totalPoints}</strong> درجة
            </>
          )}
        </p>
      </header>

      <ol className="ex-review-list">
        {review.questions.map((question, index) => {
          const status = reviewVerdict(question);
          const correctId = question.correctAnswer?.correctOptionId ?? null;
          const myAnswer = reviewOptionText(question, question.studentAnswer);
          const rightAnswer = correctId
            ? reviewOptionText(question, correctId)
            : null;
          return (
            <li
              key={question.id}
              className="ex-review-item"
              data-tone={status.tone}
            >
              <details className="ex-review-details">
                <summary className="ex-review-row">
                  <span className="ex-review-number" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="ex-review-question">{question.text}</span>
                  <span className="ex-review-verdict">{status.label}</span>
                </summary>
                <div className="ex-review-body">
                  <p className="ex-review-line">
                    <span className="ex-review-label">إجابتك</span>
                    <span dir="auto">{myAnswer ?? "مفيش إجابة"}</span>
                  </p>
                  {rightAnswer && (
                    <p className="ex-review-line">
                      <span className="ex-review-label">الإجابة الصح</span>
                      <span dir="auto">{rightAnswer}</span>
                    </p>
                  )}
                  {question.explanation && (
                    <p className="ex-review-why">{question.explanation}</p>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
