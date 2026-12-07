"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/lib/auth";
import { api, ApiError } from "@/app/lib/api";

interface AssignmentLessonEditorProps {
  lessonId: string;
  initialData?: {
    title?: string;
    instructions?: string;
    timerMinutes?: number;
    maxAttempts?: number;
    passingScore?: number;
    allowLateSubmission?: boolean;
  };
  assignmentId?: string;
  onSaved?: () => void;
}

type SavePhase = "idle" | "saving" | "publishing" | "done" | "error";

export default function AssignmentLessonEditor({
  lessonId,
  initialData = {},
  assignmentId,
  onSaved,
}: AssignmentLessonEditorProps) {
  const { token } = useAuth();
  const [form, setForm] = useState({
    title: initialData.title || "",
    instructions: initialData.instructions || "",
    timerMinutes: initialData.timerMinutes ?? 300,
    maxAttempts: initialData.maxAttempts ?? 1,
    passingScore: initialData.passingScore ?? 0,
    allowLateSubmission: initialData.allowLateSubmission ?? true,
  });
  const [phase, setPhase] = useState<SavePhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(assignmentId ?? null);

  useEffect(() => {
    if (!token || !assignmentId) return;
    let cancelled = false;
    api
      .getAssignment(token, assignmentId)
      .then((assignment) => {
        if (cancelled) return;
        setForm((current) => ({
          ...current,
          title: assignment.title,
          instructions: assignment.instructions ?? "",
          timerMinutes: assignment.timerMinutes,
        }));
      })
      .catch(() => {
        // Keep the editable form; the save call still reports real failures.
      });
    return () => {
      cancelled = true;
    };
  }, [token, assignmentId]);

  const update = (key: string, value: any) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function saveAssignment(publish: boolean) {
    if (!token) {
      setError("سجّل الدخول أولًا لحفظ الواجب.");
      setPhase("error");
      return;
    }
    if (form.title.trim() === "") {
      setError("عنوان الواجب مطلوب.");
      setPhase("error");
      return;
    }
    if (publish && form.instructions.trim() === "") {
      setError("الواجب ما فيهوش أسئلة. اكتب تعليمات الواجب أولًا.");
      setPhase("error");
      return;
    }
    setError(null);
    try {
      setPhase("saving");
      const payload = {
        title: form.title.trim(),
        instructions:
          form.instructions.trim() === ""
            ? undefined
            : form.instructions.trim(),
        timerMinutes: Number(form.timerMinutes),
        maxAttempts: Number(form.maxAttempts),
        passingScore: Number(form.passingScore),
        allowLateSubmission: form.allowLateSubmission,
      };
      const saved = savedId
        ? await api.updateAssignment(token, savedId, {
            ...payload,
            status: "DRAFT",
          })
        : await api.createAssignment(token, lessonId, payload);
      setSavedId(saved.id);
      if (publish) {
        setPhase("publishing");
        await api.publishAssignment(token, saved.id);
      }
      setPhase(publish ? "done" : "idle");
      onSaved?.();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError(
          "هذا الدرس مرتبط بواجب بالفعل — عدّل الواجب الحالي بدل إنشاء جديد.",
        );
      } else {
        setError("تعذر حفظ الواجب");
      }
      setPhase("error");
    }
  }

  async function handleSaveDraft() {
    await saveAssignment(false);
  }

  async function handleSaveAndPublish() {
    await saveAssignment(true);
  }

  const publishBlocked = form.instructions.trim() === "";

  if (!token) {
    return (
      <div className="card">
        <p>
          سجّل الدخول أولًا لحفظ الواجب. <Link href="/login">تسجيل الدخول</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="card" style={{ display: "grid", gap: "var(--space-md)" }}>
      <h3>تعليمات الواجب</h3>

      <label style={{ display: "block" }}>
        <span
          style={{
            display: "block",
            marginBottom: 4,
            fontSize: 16,
            color: "var(--tc-ink, #f4f4f6)",
          }}
        >
          عنوان الواجب *
        </span>
        <input
          value={form.title}
          onChange={(e) => update("title", e.target.value)}
          style={inputStyle}
          dir="auto"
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
          التعليمات
        </span>
        <textarea
          value={form.instructions}
          onChange={(e) => update("instructions", e.target.value)}
          style={{ ...inputStyle, minHeight: 120, resize: "vertical" }}
          placeholder="اشرح للطالب ما يجب عليه فعله"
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
            الوقت (دقائق)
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
            الحد الأقصى للمحاولات
          </span>
          <input
            type="number"
            value={form.maxAttempts}
            onChange={(e) => update("maxAttempts", Number(e.target.value))}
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
          checked={form.allowLateSubmission}
          onChange={(e) => update("allowLateSubmission", e.target.checked)}
        />
        <span>السماح بالتسليم المتأخر</span>
      </label>

      {phase === "error" && error && (
        <p role="alert" style={{ color: "#ef4444", fontSize: 16, margin: 0 }}>
          <bdi>{error}</bdi>
        </p>
      )}

      {phase === "done" && savedId ? (
        <div
          style={{
            padding: "var(--space-md)",
            borderRadius: "var(--radius-control)",
            background: "#10b98115",
            border: "1px solid #10b98140",
          }}
        >
          <p style={{ margin: "0 0 8px", fontWeight: 600 }}>
            تم حفظ الواجب ونشره بنجاح ✅
          </p>
          <Link href={`/teacher/assignments/${savedId}`}>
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
              الواجب ما فيهوش أسئلة — اكتب تعليمات الواجب أولًا قبل النشر.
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
              disabled={phase === "saving" || phase === "publishing"}
              style={{ fontWeight: 700 }}
            >
              {phase === "saving" ? "جاري الحفظ…" : "حفظ كمسودة"}
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAndPublish()}
              disabled={
                phase === "saving" || phase === "publishing" || publishBlocked
              }
              style={{
                background: "#10b981",
                color: "white",
                fontWeight: 700,
              }}
            >
              {phase === "publishing" ? "جاري النشر…" : "حفظ ونشر الواجب"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  background: "var(--bg-surface)",
  border: "1px solid var(--border-subtle)",
  borderRadius: "var(--radius-control)",
  color: "var(--tc-ink, #f4f4f6)",
  fontFamily: "inherit",
  fontSize: 16,
};
