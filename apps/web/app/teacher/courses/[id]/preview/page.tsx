"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  ApiError,
  type CourseStructure,
  type TeacherCourse,
  type TeacherSection,
} from "@/app/lib/api";
import { CurriculumBoard } from "@/app/student/courses/[id]/components/CurriculumBoard";
import { flattenCurriculum } from "@/app/student/courses/lib/curriculum";

/**
 * Teacher preview of the student course board.
 *
 * Runs entirely inside the teacher's own authenticated session and reads the
 * teacher API for the same tenant, so FORCE RLS is untouched: no impersonation
 * token, no cross-tenant read. Draft lessons are included on purpose.
 */
export default function CoursePreviewPage() {
  const params = useParams<{ id: string }>();
  const courseId = params?.id ?? "";
  const { token, userName } = useAuth();
  const [course, setCourse] = useState<TeacherCourse | null>(null);
  const [sections, setSections] = useState<TeacherSection[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !courseId) return;
    let cancelled = false;
    setCourse(null);
    setSections(null);
    setError(null);
    Promise.all([
      api.getTeacherCourse(token, courseId),
      api.listSections(token, courseId),
    ])
      .then(([courseRow, sectionRows]) => {
        if (cancelled) return;
        setCourse(courseRow);
        setSections(sectionRows);
      })
      .catch((cause) => {
        if (cancelled) return;
        setError(
          cause instanceof ApiError
            ? cause.message
            : "تعذر تجهيز معاينة الكورس",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [token, courseId]);

  const structure = useMemo<CourseStructure | null>(() => {
    if (!course || !sections) return null;
    return {
      course: {
        id: course.id,
        title: course.title,
        slug: course.slug,
        shortDescription: course.shortDescription ?? null,
        description: course.description ?? null,
        thumbnailUrl: course.thumbnailUrl ?? null,
        visibility: course.visibility ?? "PRIVATE",
        level: course.level ?? null,
        language: course.language ?? "ar",
        grade: course.grade,
        price: course.price ?? 0,
        currency: course.currency ?? "EGP",
        status: course.status,
        excellenceThreshold: course.excellenceThreshold ?? 85,
        teacher: { name: userName ?? "مدرسك" },
      },
      sections: sections.map((section) => ({
        id: section.id,
        title: section.title,
        orderIndex: section.orderIndex,
        lessons: (section.lessons ?? []).map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          type: lesson.type,
          orderIndex: lesson.orderIndex,
          duration: null,
          // Preview unlocks the flow visually; it never grants a real unlock.
          lockStatus: "UNLOCKED",
          unlockType: "NONE",
          isFree: false,
        })),
      })),
    };
  }, [course, sections, userName]);

  const tasks = useMemo(
    () => (structure ? flattenCurriculum(structure) : []),
    [structure],
  );

  const draftCount = useMemo(
    () =>
      (sections ?? [])
        .flatMap((section) => section.lessons ?? [])
        .filter((lesson) => lesson.status !== "PUBLISHED").length,
    [sections],
  );

  return (
    <section>
      <div
        className="pub-note"
        role="status"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          marginBottom: "var(--space-md)",
          borderColor: "rgba(52, 211, 153, 0.35)",
        }}
      >
        <span className="pub-chip pub-chip-on">معاينة كطالب</span>
        {sections ? (
          <span
            className="pub-chip pub-chip-muted"
            title="عدد الدروس غير المنشورة الظاهرة في المعاينة"
          >
            {draftCount > 0 ? `${draftCount} مسودة ظاهرة` : "كل الدروس منشورة"}
          </span>
        ) : null}
        <span style={{ flex: "1 1 220px", minWidth: 0, fontSize: 16 }}>
          أنت بتشوف الكورس بنفس واجهة الطالب، وكل الدروس ظاهرة — حتى المسودات.
          ده عرض فقط: مفيش تسليمات أو محاولات بتتحسب.
        </span>
        <Link className="pub-btn" href={`/teacher/courses/${courseId}`}>
          العودة للتعديل
        </Link>
      </div>

      {!token ? (
        <div className="pub-note">سجّل الدخول أولًا لعرض المعاينة.</div>
      ) : error ? (
        <div className="pub-note">
          <p className="pub-error" style={{ marginTop: 0 }}>
            {error}
          </p>
          <Link className="pub-btn" href={`/teacher/courses/${courseId}`}>
            العودة للتعديل
          </Link>
        </div>
      ) : !structure ? (
        <div className="pub-note" aria-busy="true">
          بنجهّز معاينة الكورس…
        </div>
      ) : (
        <div className="sc-canvas lc-page">
          <div className="lp-container" style={{ maxWidth: 1180 }}>
            <CurriculumBoard
              courseId={courseId}
              structure={structure}
              tasks={tasks}
              enriching={false}
              linkForTask={(task) =>
                `/teacher/lessons/${task.lesson.id}/preview`
              }
            />
          </div>
        </div>
      )}
    </section>
  );
}
