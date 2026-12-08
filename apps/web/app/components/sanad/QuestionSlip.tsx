"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { api } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth";
import {
  SALEH_TEACHER_FIRST_NAME,
  SALEH_WHATSAPP_NUMBER,
  SLIP_MAX_LENGTH,
  SLIP_MIN_LENGTH,
  SLIP_PANEL_ID,
  SLIP_TITLE_ID,
} from "./help-dock-config";
import {
  buildTeacherMessage,
  buildWhatsAppUrl,
  canSendQuestion,
  isValidEgyptianPhone,
  toLocalEgyptianPhone,
} from "./question-slip-utils";

/**
 * «ورقة سؤال للمستر» — the note a student passes to the teacher.
 *
 * Frontend only: it composes the message and opens WhatsApp with it; nothing
 * is sent from here and nothing is persisted. The phone edit applies to this
 * message only and is never written back to the profile.
 */

export interface QuestionSlipProps {
  lessonTitle?: string | null;
  /** Course grade shown when the profile has none (never invented). */
  gradeHint?: string | null;
  onClose: () => void;
  /** Called after the WhatsApp link is opened, so the dock can show a retry. */
  onOpened: (url: string) => void;
  /** Where focus goes when the slip closes. */
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

// Session-only draft memory: closing the slip without sending keeps the text
// for the current page, and nothing ever touches localStorage.
let sessionDraft = {
  question: "",
  phone: null as string | null,
  grade: null as string | null,
};

export default function QuestionSlip({
  lessonTitle,
  gradeHint,
  onClose,
  onOpened,
  returnFocusRef,
}: QuestionSlipProps) {
  const { token } = useAuth();
  const slipRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);

  const [phone, setPhone] = useState(sessionDraft.phone ?? "");
  const [phoneEditing, setPhoneEditing] = useState(false);
  const [grade, setGrade] = useState(sessionDraft.grade ?? "");
  const [gradeEditing, setGradeEditing] = useState(false);
  const [question, setQuestion] = useState(sessionDraft.question);
  const [lesson, setLesson] = useState(lessonTitle ?? "");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [folding, setFolding] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const fieldId = useId();
  const phoneErrorId = `${fieldId}-phone-error`;
  const counterId = `${fieldId}-counter`;

  // Real profile values, read once when the slip opens.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .getProfile(token)
      .then((profile) => {
        if (cancelled) return;
        setPhone((current) => current || profile.phone || "");
        // Profile first, then the course's own grade; never invented.
        setGrade((current) => current || profile.grade || gradeHint || "");
      })
      .catch(() => {
        // An empty field the student can fill is honest; no guessed values.
        if (!cancelled) {
          setGrade((current) => current || gradeHint || "");
        }
      })
      .finally(() => {
        if (!cancelled) setProfileLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token, gradeHint]);

  useEffect(() => {
    sessionDraft = { question, phone, grade };
  }, [question, phone, grade]);

  const close = useCallback(
    (skipFold = false) => {
      if (!skipFold) setFolding(false);
      onClose();
      window.requestAnimationFrame(() => returnFocusRef?.current?.focus());
    },
    [onClose, returnFocusRef],
  );

  // Esc closes; the focus lands back on the tab that opened it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  // Focus the question field on open.
  useEffect(() => {
    questionRef.current?.focus({ preventScroll: true });
  }, []);

  // Auto-grow between 3 and 8 lines.
  useEffect(() => {
    const el = questionRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 8 * 24)}px`;
  }, [question]);

  const phoneValid = isValidEgyptianPhone(phone);
  const showPhoneError = phone.trim().length > 0 && !phoneValid;
  const ready = canSendQuestion(question, phone, SLIP_MIN_LENGTH);
  const message = buildTeacherMessage({
    teacherFirstName: SALEH_TEACHER_FIRST_NAME,
    studentPhone: phone.trim() || null,
    studentGrade: grade.trim() || null,
    lessonTitle: lesson || null,
    question,
  });
  const whatsappUrl = buildWhatsAppUrl(SALEH_WHATSAPP_NUMBER, message);
  const emptyUrl = buildWhatsAppUrl(
    SALEH_WHATSAPP_NUMBER,
    buildTeacherMessage({
      teacherFirstName: SALEH_TEACHER_FIRST_NAME,
      studentPhone: phone.trim() || null,
      studentGrade: grade.trim() || null,
      lessonTitle: lesson || null,
      question: "",
    }),
  );

  if (!whatsappUrl) return null;

  function handleOpen(url: string) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onOpened(url);
      onClose();
      return;
    }
    setFolding(true);
    window.setTimeout(() => {
      onOpened(url);
      setQuestion("");
      sessionDraft.question = "";
      onClose();
    }, 400);
  }

  const nearLimit = question.length >= SLIP_MAX_LENGTH - 100;

  return (
    <div
      ref={slipRef}
      id={SLIP_PANEL_ID}
      className={`qs-slip${folding ? " is-folding" : ""}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby={SLIP_TITLE_ID}
      dir="rtl"
    >
      <span className="qs-fold" aria-hidden="true" />

      <header className="qs-head">
        <h2 id={SLIP_TITLE_ID} className="qs-title">
          ورقة سؤال لمستر {SALEH_TEACHER_FIRST_NAME}
        </h2>
        <button
          type="button"
          className="qs-close"
          aria-label="إغلاق"
          onClick={() => close(true)}
          disabled={folding}
        >
          ×
        </button>
      </header>

      <div className="qs-body">
        <dl className="qs-from">
          <div className="qs-from-row">
            <dt>رقم الموبايل</dt>
            <dd>
              {phoneEditing ? (
                <>
                  <input
                    ref={phoneInputRef}
                    className="qs-input qs-input--phone"
                    value={phone}
                    dir="ltr"
                    inputMode="tel"
                    autoComplete="tel"
                    aria-invalid={showPhoneError}
                    aria-describedby={showPhoneError ? phoneErrorId : undefined}
                    onChange={(event) => setPhone(event.target.value)}
                    onBlur={() => setPhoneEditing(false)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        setPhoneEditing(false);
                      }
                    }}
                  />
                  {showPhoneError && (
                    <span className="qs-error" id={phoneErrorId} role="alert">
                      اكتب رقم موبايل مصري صحيح (مثال: 01012345678).
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span dir="ltr">
                    {phone ? toLocalEgyptianPhone(phone) : "—"}
                  </span>
                  <button
                    type="button"
                    className="qs-edit"
                    onClick={() => {
                      setPhoneEditing(true);
                      window.requestAnimationFrame(() =>
                        phoneInputRef.current?.focus(),
                      );
                    }}
                  >
                    تعديل
                  </button>
                </>
              )}
            </dd>
          </div>

          <div className="qs-from-row">
            <dt>الصف</dt>
            <dd>
              {gradeEditing ? (
                <input
                  className="qs-input"
                  value={grade}
                  aria-label="الصف"
                  placeholder="اكتب صفك"
                  onChange={(event) => setGrade(event.target.value)}
                  onBlur={() => setGradeEditing(false)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      setGradeEditing(false);
                    }
                  }}
                />
              ) : (
                <>
                  <span>{grade.trim() || "—"}</span>
                  <button
                    type="button"
                    className="qs-edit"
                    onClick={() => setGradeEditing(true)}
                  >
                    {grade.trim() ? "تعديل" : "إضافة"}
                  </button>
                </>
              )}
            </dd>
          </div>

          {lesson ? (
            <div className="qs-from-row">
              <dt>الدرس</dt>
              <dd>
                <span className="qs-lesson">{lesson}</span>
                <button
                  type="button"
                  className="qs-edit"
                  aria-label="إزالة الدرس من الرسالة"
                  onClick={() => setLesson("")}
                >
                  ×
                </button>
              </dd>
            </div>
          ) : null}
        </dl>

        <label className="qs-label" htmlFor={`${fieldId}-question`}>
          سؤالك
        </label>
        <div className="qs-ruled">
          <textarea
            ref={questionRef}
            id={`${fieldId}-question`}
            className="qs-textarea"
            value={question}
            dir="auto"
            rows={3}
            maxLength={SLIP_MAX_LENGTH}
            placeholder="اكتب سؤالك هنا…"
            aria-describedby={nearLimit ? counterId : undefined}
            onChange={(event) => setQuestion(event.target.value)}
          />
        </div>
        {nearLimit && (
          <span className="qs-counter" id={counterId} aria-live="polite">
            {question.length} / {SLIP_MAX_LENGTH}
          </span>
        )}

        <details
          className="qs-preview"
          open={previewOpen}
          onToggle={(event) =>
            setPreviewOpen((event.target as HTMLDetailsElement).open)
          }
        >
          <summary>شوف الرسالة كاملة</summary>
          <pre className="qs-preview-text">{message}</pre>
        </details>

        <p className="qs-note">
          المستر هيشوف رقمك وصفّك. واتساب هيتفتح والرسالة جاهزة، اضغط إرسال
          هناك.
        </p>

        <div className="qs-actions">
          <a
            className="qs-primary"
            href={ready ? whatsappUrl : undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!ready}
            aria-describedby={showPhoneError ? phoneErrorId : undefined}
            onClick={(event) => {
              if (!ready) {
                event.preventDefault();
                questionRef.current?.focus();
                return;
              }
              handleOpen(whatsappUrl);
            }}
          >
            افتح واتساب
          </a>
          {emptyUrl && (
            <a
              className="qs-secondary"
              href={emptyUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleOpen(emptyUrl)}
            >
              افتح واتساب من غير سؤال
            </a>
          )}
        </div>
        {!profileLoaded && (
          <span className="qs-loading" aria-hidden>
            بنجيب بياناتك…
          </span>
        )}
      </div>
    </div>
  );
}
