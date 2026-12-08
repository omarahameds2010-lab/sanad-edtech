"use client";

import { useEffect, useRef, useState } from "react";
import { api, type EnrollmentItem } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth";
import {
  HELP_DOCK_COURSE_SLUGS,
  SALEH_TEACHER_FIRST_NAME,
  SALEH_WHATSAPP_NUMBER,
} from "./help-dock-config";
import { isEnrolledWithTeacher } from "./help-dock-utils";
import QuestionSlip from "./QuestionSlip";

/**
 * The quiet line under the lesson player:
 * «عندك سؤال في الدرس ده؟ ابعته لمستر صالح».
 *
 * Same visibility rule as the dock (a logged-in STUDENT with an ACTIVE
 * enrollment in one of Mr. Saleh's courses) and the same slip. Renders nothing
 * while loading, on error, or when the teacher's number is not configured.
 */
export function WhatsAppLessonLine({
  lessonTitle,
  gradeHint,
}: {
  lessonTitle?: string;
  gradeHint?: string | null;
}) {
  const { ready, token, role } = useAuth();
  const [enrollments, setEnrollments] = useState<EnrollmentItem[] | null>(null);
  const [open, setOpen] = useState(false);
  const [openedUrl, setOpenedUrl] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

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

  useEffect(() => {
    if (!openedUrl) return;
    const timer = window.setTimeout(() => setOpenedUrl(null), 6000);
    return () => window.clearTimeout(timer);
  }, [openedUrl]);

  const eligible =
    enrollments !== null &&
    isEnrolledWithTeacher(enrollments, HELP_DOCK_COURSE_SLUGS);

  if (!SALEH_WHATSAPP_NUMBER || !eligible) return null;

  return (
    <>
      <p className="qs-line">
        عندك سؤال في الدرس ده؟
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          ابعته لمستر {SALEH_TEACHER_FIRST_NAME}
        </button>
      </p>

      {openedUrl ? (
        <aside className="shd-opened" role="status" aria-live="polite">
          اتفتح واتساب؟ لو مافتحش،{" "}
          <a href={openedUrl} target="_blank" rel="noopener noreferrer">
            افتح تاني
          </a>
        </aside>
      ) : null}

      {open ? (
        <QuestionSlip
          lessonTitle={lessonTitle}
          gradeHint={gradeHint ?? null}
          onClose={() => setOpen(false)}
          onOpened={setOpenedUrl}
          returnFocusRef={triggerRef}
        />
      ) : null}
    </>
  );
}
