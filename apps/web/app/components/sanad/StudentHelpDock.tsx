"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { api, type EnrollmentItem } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth";
import SanadAskPanel from "./SanadAskPanel";
import { ASK_PANEL_ID, HELP_DOCK_COURSE_SLUGS } from "./help-dock-config";
import {
  isEnrolledWithTeacher,
  localStorageSafe,
  markIntroSeen,
  readIntroSeen,
} from "./help-dock-utils";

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
  const tabRef = useRef<HTMLButtonElement>(null);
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
    setOpen(true);
  }, [dismissIntro]);

  const closePanel = useCallback(() => {
    setOpen(false);
    window.requestAnimationFrame(() => tabRef.current?.focus());
  }, []);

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
      </div>

      {open ? <SanadAskPanel onClose={closePanel} /> : null}
    </>
  );
}
