"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/lib/auth";
import { api, ApiError, type ExamQuestionType } from "@/app/lib/api";
import EmptyState from "@/app/teacher/components/EmptyState";

interface ExamLessonEditorProps {
  lessonId: string;
  initialData?: {
    title?: string;
    timerMinutes?: number;
    passingScore?: number;
    maxAttempts?: number;
    shuffleQuestions?: boolean;
    questions?: any[];
  };
  examId?: string;
  onSaved?: () => void;
}

interface OptionDraft {
  id: string;
  text: string;
}

interface QuestionDraft {
  localId: string;
  type: ExamQuestionType;
  text: string;
  points: number;
  options: OptionDraft[];
  correctOptionId: string | null;
}

type SavePhase =
  "idle" | "saving-exam" | "saving-questions" | "publishing" | "done" | "error";

const TRUE_FALSE_OPTIONS: OptionDraft[] = [
  { id: "true", text: "صح" },
  { id: "false", text: "خطأ" },
];

let optionCounter = 0;
function newOptionId(): string {
  optionCounter += 1;
  return `opt-${Date.now().toString(36)}-${optionCounter}`;
}

export default function ExamLessonEditor({
  lessonId,
  initialData = {},
  examId: existingExamId,
  onSaved,
}: ExamLessonEditorProps) {
  const { token } = useAuth();
  const [form, setForm] = useState({
    title: initialData.title || "",
    timerMinutes: initialData.timerMinutes ?? 70,
    passingScore: initialData.passingScore ?? 60,
    maxAttempts: initialData.maxAttempts ?? 1,
    shuffleQuestions: initialData.shuffleQuestions ?? false,
  });
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [phase, setPhase] = useState<SavePhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [savedExamId, setSavedExamId] = useState<string | null>(
    existingExamId ?? null,
  );
  const [existingQuestionCount, setExistingQuestionCount] = useState<
    number | null
  >(existingExamId ? null : 0);
  const [loadingExistingQuestions, setLoadingExistingQuestions] = useState(
    Boolean(existingExamId),
  );

  useEffect(() => {
    if (!token || !existingExamId) {
      setLoadingExistingQuestions(false);
      return;
    }
    let cancelled = false;
    setLoadingExistingQuestions(true);
    api
      .getTeacherExam(token, existingExamId)
      .then((exam) => {
        if (!cancelled) setExistingQuestionCount(exam.questions.length);
      })
      .catch(() => {
        if (!cancelled) setExistingQuestionCount(0);
      })
      .finally(() => {
        if (!cancelled) setLoadingExistingQuestions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, existingExamId]);

  const update = (key: string, value: any) =>
    setForm((f) => ({ ...f, [key]: value }));

  const updateQuestion = (localId: string, patch: Partial<QuestionDraft>) =>
    setQuestions((qs) =>
      qs.map((q) => (q.localId === localId ? { ...q, ...patch } : q)),
    );

  const addQuestion = () => {
    setQuestions((qs) => [
      ...qs,
      {
        localId: `q-${Date.now().toString(36)}-${qs.length}`,
        type: "MCQ",
        text: "",
        points: 10,
        options: [],
        correctOptionId: null,
      },
    ]);
  };

  const removeQuestion = (localId: string) => {
    setQuestions((qs) => qs.filter((q) => q.localId !== localId));
  };

  const setQuestionType = (localId: string, type: ExamQuestionType) => {
    setQuestions((qs) =>
      qs.map((q) =>
        q.localId === localId
          ? {
              ...q,
              type,
              options:
                type === "TRUE_FALSE"
                  ? [...TRUE_FALSE_OPTIONS]
                  : type === "MCQ"
                    ? q.options
                    : [],
              correctOptionId: type === "TRUE_FALSE" ? q.correctOptionId : null,
            }
          : q,
      ),
    );
  };

  const addOption = (localId: string) => {
    setQuestions((qs) =>
      qs.map((q) =>
        q.localId === localId
          ? { ...q, options: [...q.options, { id: newOptionId(), text: "" }] }
          : q,
      ),
    );
  };

  const updateOption = (localId: string, optionId: string, text: string) => {
    setQuestions((qs) =>
      qs.map((q) =>
        q.localId === localId
          ? {
              ...q,
              options: q.options.map((o) =>
                o.id === optionId ? { ...o, text } : o,
              ),
            }
          : q,
      ),
    );
  };

  const removeOption = (localId: string, optionId: string) => {
    setQuestions((qs) =>
      qs.map((q) =>
        q.localId === localId
          ? {
              ...q,
              options: q.options.filter((o) => o.id !== optionId),
              correctOptionId:
                q.correctOptionId === optionId ? null : q.correctOptionId,
            }
          : q,
      ),
    );
  };

  const localQuestionCount = questions.filter(
    (q) => q.text.trim() !== "",
  ).length;
  const totalQuestionCount = (existingQuestionCount ?? 0) + localQuestionCount;
  const publishBlocked = !loadingExistingQuestions && totalQuestionCount === 0;

  async function saveExam(publish: boolean) {
    if (!token) {
      setError("سجّل الدخول أولًا لحفظ الاختبار.");
      setPhase("error");
      return;
    }
    if (form.title.trim() === "") {
      setError("عنوان الاختبار مطلوب.");
      setPhase("error");
      return;
    }

    const newQuestions = questions.filter((q) => q.text.trim() !== "");
    const totalAfterSave = (existingQuestionCount ?? 0) + newQuestions.length;
    if (publish && totalAfterSave === 0) {
      setError(
        "الاختبار ما فيهوش أسئلة. أضف سؤالًا واحدًا على الأقل قبل النشر.",
      );
      setPhase("error");
      return;
    }

    setError(null);
    try {
      setPhase("saving-exam");
      const payload = {
        title: form.title.trim(),
        timerMinutes: Number(form.timerMinutes),
        passingScore: Number(form.passingScore),
        maxAttempts: Number(form.maxAttempts),
        shuffleQuestions: form.shuffleQuestions,
      };
      const exam = savedExamId
        ? await api.updateExam(token, savedExamId, {
            ...payload,
            status: "DRAFT",
          })
        : await api.createExam(token, lessonId, payload);

      if (newQuestions.length > 0) {
        setPhase("saving-questions");
        const positionStart = existingQuestionCount ?? 0;
        for (let i = 0; i < newQuestions.length; i += 1) {
          const q = newQuestions[i];
          const needsOptions = q.type === "MCQ" || q.type === "TRUE_FALSE";
          const options = needsOptions
            ? q.options.filter((o) => o.text.trim() !== "")
            : undefined;
          await api.addExamQuestion(token, exam.id, {
            type: q.type,
            text: q.text.trim(),
            points: Number(q.points) || 1,
            position: positionStart + i,
            options: options?.map((o) => ({ id: o.id, text: o.text.trim() })),
            correctAnswer: q.correctOptionId
              ? { correctOptionId: q.correctOptionId }
              : undefined,
          });
        }
        setExistingQuestionCount(totalAfterSave);
        setQuestions([]);
      }

      setSavedExamId(exam.id);
      if (publish) {
        setPhase("publishing");
        await api.publishExam(token, exam.id);
      }
      setPhase(publish ? "done" : "idle");
      onSaved?.();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError(
          "هذا الدرس مرتبط باختبار بالفعل — عدّل الاختبار الحالي بدل إنشاء جديد.",
        );
      } else {
        setError("تعذر حفظ الاختبار");
      }
      setPhase("error");
    }
  }

  async function handleSaveDraft() {
    await saveExam(false);
  }

  async function handleSaveAndPublish() {
    await saveExam(true);
  }

  if (!token) {
    return (
      <div className="card">
        <p>
          سجّل الدخول أولًا لحفظ الاختبار.{" "}
          <Link href="/login">تسجيل الدخول</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="card" style={{ display: "grid", gap: "var(--space-lg)" }}>
      <h3>إعدادات الاختبار</h3>

      <label style={{ display: "block" }}>
        <span
          style={{
            display: "block",
            marginBottom: 4,
            fontSize: 16,
            color: "var(--tc-ink, #f4f4f6)",
          }}
        >
          عنوان الاختبار *
        </span>
        <input
          value={form.title}
          onChange={(e) => update("title", e.target.value)}
          style={inputStyle}
          dir="auto"
        />
      </label>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "var(--space-md)",
        }}
      >
        <label style={{ display: "block" }}>
          <span
            style={{
              display: "block",
              marginBottom: 4,
              fontSize: 16,
              color: "var(--tc-ink, #f4f4f6)",
            }}
          >
            المدة (دقائق)
          </span>
          <input
            type="number"
            value={form.timerMinutes}
            onChange={(e) => update("timerMinutes", Number(e.target.value))}
            style={inputStyle}
          />
        </label>
        <label style={{ display: "block" }}>
          <span
            style={{
              display: "block",
              marginBottom: 4,
              fontSize: 16,
              color: "var(--tc-ink, #f4f4f6)",
            }}
          >
            درجة النجاح (%)
          </span>
          <input
            type="number"
            value={form.passingScore}
            onChange={(e) => update("passingScore", Number(e.target.value))}
            style={inputStyle}
          />
        </label>
        <label style={{ display: "block" }}>
          <span
            style={{
              display: "block",
              marginBottom: 4,
              fontSize: 16,
              color: "var(--tc-ink, #f4f4f6)",
            }}
          >
            المحاولات
          </span>
          <input
            type="number"
            value={form.maxAttempts}
            onChange={(e) => update("maxAttempts", Number(e.target.value))}
            style={inputStyle}
          />
        </label>
      </div>

      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-sm)",
        }}
      >
        <input
          type="checkbox"
          checked={form.shuffleQuestions}
          onChange={(e) => update("shuffleQuestions", e.target.checked)}
        />
        <span>خلط ترتيب الأسئلة</span>
      </label>

      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "var(--space-md)",
          }}
        >
          <h4 style={{ margin: 0 }}>
            الأسئلة (
            <bdi>{loadingExistingQuestions ? "…" : totalQuestionCount}</bdi>)
          </h4>
          <button type="button" onClick={addQuestion} style={{ fontSize: 16 }}>
            + إضافة سؤال
          </button>
        </div>

        {questions.length === 0 ? (
          <EmptyState
            title={
              existingQuestionCount && existingQuestionCount > 0
                ? "مفيش أسئلة جديدة في المحرر"
                : "مفيش أسئلة بعد"
            }
            body={
              existingQuestionCount && existingQuestionCount > 0
                ? `الاختبار فيه ${existingQuestionCount} سؤال محفوظ. أي سؤال تضيفه هنا يتحفظ كسؤال جديد.`
                : "أضف أول سؤال علشان الاختبار يبقى قابل للنشر. تقدر تضيف أكثر من سؤال."
            }
            actionLabel="أضف أول سؤال"
            onAction={addQuestion}
          />
        ) : (
          <div style={{ display: "grid", gap: "var(--space-sm)" }}>
            {questions.map((question, index) => (
              <div
                key={question.localId}
                style={{
                  padding: "var(--space-md)",
                  background: "var(--bg-surface)",
                  borderRadius: "var(--radius-control)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "var(--space-sm)",
                  }}
                >
                  <span style={{ fontSize: 16, color: "var(--text-muted)" }}>
                    سؤال {index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeQuestion(question.localId)}
                    style={{
                      padding: "2px 8px",
                      fontSize: 16,
                      background: "transparent",
                      border: "none",
                      color: "var(--tc-ink, #f4f4f6)",
                    }}
                  >
                    حذف
                  </button>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: "var(--space-sm)",
                    marginBottom: "var(--space-sm)",
                  }}
                >
                  <input
                    value={question.text}
                    onChange={(e) =>
                      updateQuestion(question.localId, { text: e.target.value })
                    }
                    placeholder="نص السؤال"
                    style={inputStyle}
                    dir="auto"
                  />
                  <select
                    value={question.type}
                    onChange={(e) =>
                      setQuestionType(
                        question.localId,
                        e.target.value as ExamQuestionType,
                      )
                    }
                    style={inputStyle}
                    aria-label="نوع السؤال"
                  >
                    <option value="MCQ">اختيار من متعدد</option>
                    <option value="TRUE_FALSE">صح / خطأ</option>
                    <option value="SHORT_ANSWER">إجابة قصيرة</option>
                    <option value="ESSAY">مقالي</option>
                  </select>
                  <input
                    type="number"
                    value={question.points}
                    onChange={(e) =>
                      updateQuestion(question.localId, {
                        points: Number(e.target.value),
                      })
                    }
                    style={inputStyle}
                    aria-label="الدرجة"
                  />
                </div>

                {(question.type === "MCQ" ||
                  question.type === "TRUE_FALSE") && (
                  <div style={{ display: "grid", gap: 6 }}>
                    {question.options.map((opt) => (
                      <div
                        key={opt.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: 12,
                          minWidth: 0,
                        }}
                      >
                        <input
                          type="radio"
                          name={`correct-${question.localId}`}
                          checked={question.correctOptionId === opt.id}
                          onChange={() =>
                            updateQuestion(question.localId, {
                              correctOptionId: opt.id,
                            })
                          }
                          aria-label="الإجابة الصحيحة"
                        />
                        {question.correctOptionId === opt.id ? (
                          <span
                            style={{
                              fontSize: 16,
                              fontWeight: 700,
                              color: "#34d399",
                              whiteSpace: "nowrap",
                            }}
                          >
                            الإجابة الصحيحة
                          </span>
                        ) : null}
                        <input
                          value={opt.text}
                          onChange={(e) =>
                            updateOption(
                              question.localId,
                              opt.id,
                              e.target.value,
                            )
                          }
                          placeholder="نص الاختيار"
                          style={{
                            ...inputStyle,
                            flex: "1 1 180px",
                            minWidth: 0,
                          }}
                          dir="auto"
                        />
                        {question.type === "MCQ" && (
                          <button
                            type="button"
                            onClick={() =>
                              removeOption(question.localId, opt.id)
                            }
                            style={{
                              padding: "2px 8px",
                              fontSize: 16,
                              background: "transparent",
                              border: "none",
                              color: "var(--tc-ink, #f4f4f6)",
                            }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                    {question.type === "MCQ" && (
                      <button
                        type="button"
                        onClick={() => addOption(question.localId)}
                        style={{ fontSize: 16, justifySelf: "start" }}
                      >
                        + اختيار
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {phase === "error" && error && (
        <p role="alert" style={{ color: "#ef4444", fontSize: 16, margin: 0 }}>
          <bdi>{error}</bdi>
        </p>
      )}

      {phase === "done" && savedExamId ? (
        <div
          style={{
            padding: "var(--space-md)",
            borderRadius: "var(--radius-control)",
            background: "#10b98115",
            border: "1px solid #10b98140",
          }}
        >
          <p style={{ margin: "0 0 8px", fontWeight: 600 }}>
            تم حفظ الاختبار ونشره بنجاح ✅
          </p>
          <Link href={`/teacher/exams/${savedExamId}`}>
            فتح صفحة التصحيح والمتابعة
          </Link>
        </div>
      ) : (
        <>
          {publishBlocked ? (
            <p
              role="status"
              style={{ color: "#fbbf24", fontSize: 16, margin: 0 }}
            >
              الاختبار ما فيهوش أسئلة — أضف سؤالًا واحدًا على الأقل قبل النشر.
            </p>
          ) : null}
          <div
            style={{
              display: "flex",
              gap: "var(--space-sm)",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => void handleSaveDraft()}
              disabled={phase !== "idle" && phase !== "error"}
              style={{ fontWeight: 700 }}
            >
              {phase === "saving-exam" ? "جاري الحفظ…" : "حفظ كمسودة"}
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAndPublish()}
              disabled={
                (phase !== "idle" && phase !== "error") || publishBlocked
              }
              style={{
                background: "#10b981",
                color: "white",
                fontWeight: 700,
              }}
            >
              {phase === "saving-exam" && "جاري حفظ الاختبار…"}
              {phase === "saving-questions" && "جاري حفظ الأسئلة…"}
              {phase === "publishing" && "جاري النشر…"}
              {(phase === "idle" || phase === "error") && "حفظ ونشر الاختبار"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  background: "var(--bg-base)",
  border: "1px solid var(--border-subtle)",
  borderRadius: "var(--radius-control)",
  color: "var(--tc-ink, #f4f4f6)",
  fontFamily: "inherit",
  fontSize: 16,
  minWidth: 0,
};
