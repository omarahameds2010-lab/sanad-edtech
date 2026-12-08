"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { api, type EnrollmentItem } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth";
import SanadAskPanel from "./SanadAskPanel";
import QuestionSlip from "./QuestionSlip";
import {
  ASK_PANEL_ID,
  HELP_DOCK_COURSE_SLUGS,
  SALEH_TEACHER_FIRST_NAME,
  SALEH_WHATSAPP_NUMBER,
  SLIP_PANEL_ID,
} from "./help-dock-config";
import {
  isEnrolledWithTeacher,
  localStorageSafe,
  markIntroSeen,
  readIntroSeen,
} from "./help-dock-utils";

/** Official WhatsApp glyph, inline, in WhatsApp's dark green. */
function WhatsAppMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12.04 2a9.9 9.9 0 0 0-8.4 15.14L2 22l4.98-1.6A9.9 9.9 0 1 0 12.04 2Zm0 1.8a8.1 8.1 0 0 1 6.86 12.4 8.1 8.1 0 0 1-10.98 2.6l-.36-.21-2.92.94.95-2.84-.23-.38A8.1 8.1 0 0 1 12.04 3.8Zm-3.1 4.1c-.2 0-.5.07-.72.32-.25.27-.94.92-.94 2.24 0 1.32.96 2.6 1.1 2.78.13.18 1.86 2.96 4.6 4.03 2.28.9 2.74.72 3.24.67.5-.04 1.6-.65 1.83-1.28.22-.63.22-1.17.16-1.28-.07-.11-.25-.18-.53-.32-.27-.13-1.6-.79-1.85-.88-.25-.09-.43-.13-.6.14-.18.27-.7.88-.86 1.06-.16.18-.32.2-.59.07-.27-.14-1.14-.42-2.17-1.34-.8-.71-1.34-1.6-1.5-1.87-.16-.27-.02-.41.12-.55.12-.12.27-.31.4-.47.14-.16.18-.27.27-.45.09-.18.05-.34-.02-.47-.07-.13-.6-1.45-.83-1.98-.21-.52-.43-.45-.6-.45h-.5Z" />
    </svg>
  );
}

/**
 * «فهرس المعجم» — one index tab cut into the page edge, for students of
 * Mr. Saleh Hussein. The SANAD tab opens the ask panel; this component never
 * calls SANAD itself.
 *
 * Visibility is UI only (never a security boundary): a logged-in STUDENT with
 * an ACTIVE enrollment in one of the teacher's courses, on student routes.
 * Nothing renders while auth/enrollments load, on error, or when false.
 */

/** Session-only fallback when localStorage is unavailable. */
let introShownThisSession = false;

export default function StudentHelpDock() {
  const { ready, token, role } = useAuth();
  const pathname = usePathname();
  const [enrollments, setEnrollments] = useState<EnrollmentItem[] | null>(
    null,
  );
  const [open, setOpen] = useState(false);
  const [introVisible, setIntroVisible] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [openedUrl, setOpenedUrl] = useState<string | null>(null);
  const tabRef = useRef<HTMLButtonElement>(null);
  const waTabRef = useRef<HTMLButtonElement>(null);
  const introDismissedRef = useRef(false);

  // A help tab during a timed exam would be assistance the product has not
  // integrated, so exam routes are excluded (the SANAD console itself stays
  // reachable from the student dock).
  const onExamRoute = pathname?.startsWith("/student/exams") ?? false;

  useEffect(() => {
    if (!ready || !token || role !== "STUDENT") {
      setEnrollments(null);
      return;
    }
    let cancelled = false;
    api
      .getMyEnrollments(token)
      .then((rows) => {
        if (!cancelled) setEnrollments(rows);
      })
      .catch(() => {
        if (!cancelled) setEnrollments([]);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, token, role]);

  const eligible =
    !onExamRoute &&
    enrollments !== null &&
    isEnrolledWithTeacher(enrollments, HELP_DOCK_COURSE_SLUGS);

  useEffect(() => {
    if (!eligible) {
      setOpen(false);
      return;
    }
    if (introDismissedRef.current) return;
    const storage = localStorageSafe();
    if (readIntroSeen(storage)) return;
    if (!storage && introShownThisSession) return;
    const timer = window.setTimeout(() => {
      if (introDismissedRef.current) return;
      introShownThisSession = true;
      setIntroVisible(true);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [eligible]);

  const dismissIntro = useCallback(() => {
    introDismissedRef.current = true;
    setIntroVisible(false);
    markIntroSeen(localStorageSafe());
  }, []);

  // Memoized: the panel's Esc/focus effect depends on onClose.
  const openPanel = useCallback(() => {
    dismissIntro();
    setWaOpen(false);
    setOpen(true);
  }, [dismissIntro]);

  const closePanel = useCallback(() => {
    setOpen(false);
    window.requestAnimationFrame(() => tabRef.current?.focus());
  }, []);

  const openSlip = useCallback(() => {
    dismissIntro();
    setOpen(false);
    setWaOpen(true);
  }, [dismissIntro]);

  const closeSlip = useCallback(() => {
    setWaOpen(false);
  }, []);

  // The confirmation beside the tab lives 6 seconds, then folds away.
  useEffect(() => {
    if (!openedUrl) return;
    const timer = window.setTimeout(() => setOpenedUrl(null), 6000);
    return () => window.clearTimeout(timer);
  }, [openedUrl]);

  if (!eligible) return null;

  return (
    <>
      <div className="shd shd-dock">
        {introVisible && !open ? (
          <aside className="shd-intro" aria-label="ملاحظة">
            <p>
              عندك سؤال في الدرس؟ اسأل سند، وهو يرجعلك بالنص من المصادر.
            </p>
            <button
              type="button"
              className="shd-intro-close"
              aria-label="إخفاء"
              onClick={dismissIntro}
            >
              ×
            </button>
          </aside>
        ) : null}

        <button
          ref={tabRef}
          type="button"
          className={`shd-tab${open ? " is-open" : ""}`}
          aria-expanded={open}
          aria-controls={open ? ASK_PANEL_ID : undefined}
          aria-haspopup="dialog"
          onClick={() => (open ? closePanel() : openPanel())}
        >
          <span className="shd-tab-surface">
            <span className="shd-tab-label">اسأل سند</span>
            <span className="shd-tab-mark" aria-hidden>
              س
              <span className="shd-cite">١</span>
            </span>
          </span>
        </button>

        {SALEH_WHATSAPP_NUMBER ? (
          <button
            ref={waTabRef}
            type="button"
            className={`shd-tab shd-tab--wa${waOpen ? " is-open" : ""}`}
            aria-expanded={waOpen}
            aria-controls={waOpen ? SLIP_PANEL_ID : undefined}
            aria-haspopup="dialog"
            aria-label={`اكتب سؤال لمستر ${SALEH_TEACHER_FIRST_NAME} على واتساب`}
            onClick={() => (waOpen ? closeSlip() : openSlip())}
          >
            <span className="shd-tab-surface">
              <span className="shd-tab-label">
                اسأل مستر {SALEH_TEACHER_FIRST_NAME}
                <span className="shd-tab-sub">على واتساب</span>
              </span>
              <span className="shd-tab-mark shd-tab-mark--wa" aria-hidden>
                <WhatsAppMark />
              </span>
            </span>
          </button>
        ) : null}
      </div>

      {openedUrl ? (
        <aside className="shd-opened" role="status" aria-live="polite">
          اتفتح واتساب؟ لو مافتحش،{" "}
          <a href={openedUrl} target="_blank" rel="noopener noreferrer">
            افتح تاني
          </a>
        </aside>
      ) : null}

      {open ? <SanadAskPanel onClose={closePanel} /> : null}

      {waOpen ? (
        <QuestionSlip
          onClose={closeSlip}
          onOpened={setOpenedUrl}
          returnFocusRef={waTabRef}
          lessonTitle={null}
        />
      ) : null}
    </>
  );
}
