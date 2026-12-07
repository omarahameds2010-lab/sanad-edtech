"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  ApiError,
  type TeacherLessonDetail,
  type TeacherSection,
} from "@/app/lib/api";
import {
  formatDuration,
  typeLabel,
  typeIconKind,
  type TaskStatus,
} from "@/app/student/courses/lib/curriculum";
import { TaskGlyph } from "@/app/student/components/TaskGlyph";
import { TaskStatusCapsule } from "@/app/student/components/TaskStatusCapsule";
import { LessonTaskBrief } from "@/app/student/lessons/[id]/components/LessonTaskBrief";

/**
 * Teacher preview of the student lesson workspace.
 *
 * Same authenticated teacher session and tenant as the editor: no
 * impersonation, no RLS bypass. It is a read-only rendering, so no attempt or
 * submission is ever started from here.
 */
export default function LessonPreviewPage() {
  const params = useParams<{ id: string }>();
  const lessonId = params?.id ?? "";
  const { token } = useAuth();
  const [lesson, setLesson] = useState<TeacherLessonDetail | null>(null);
  const [courseTitle, setCourseTitle] = useState("");
  const [courseSections, setCourseSections] = useState<TeacherSection[] | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !lessonId) return;
    let cancelled = false;
    setLesson(null);
    setError(null);
    api
      .getTeacherLesson(token, lessonId)
      .then(async (row) => {
        if (cancelled) return;
        setLesson(row);
        const [courseResult, sectionsResult] = await Promise.allSettled([
          api.getTeacherCourse(token, row.section.courseId),
          api.listSections(token, row.section.courseId),
        ]);
        if (cancelled) return;
        if (courseResult.status === "fulfilled") {
          setCourseTitle(courseResult.value.title);
        }
        setCourseSections(
          sectionsResult.status === "fulfilled" ? sectionsResult.value : [],
        );
      })
      .catch((cause) => {
        if (cancelled) return;
        setError(
          cause instanceof ApiError ? cause.message : "تعذر تجهيز معاينة الدرس",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [token, lessonId]);

  const previewStatus: TaskStatus = {
    label: "معاينة",
    tone: "muted",
    pulse: false,
  };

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
        <span style={{ flex: "1 1 220px", minWidth: 0, fontSize: 16 }}>
          دي معاينة لواجهة الدرس زي ما الطالب هيشوفها. مفيش محاولة أو تسليم
          بيبدأ من هنا.
        </span>
        <Link className="pub-btn" href={`/teacher/lessons/${lessonId}`}>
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
          <Link className="pub-btn" href={`/teacher/lessons/${lessonId}`}>
            العودة للتعديل
          </Link>
        </div>
      ) : !lesson ? (
        <div className="pub-note" aria-busy="true">
          بنجهّز معاينة الدرس…
        </div>
      ) : (
        <div className="sc-canvas lc-page">
          <div className="lp-container" style={{ maxWidth: 1240 }}>
            <div className="lc-lesson">
              <nav className="lc-breadcrumb" aria-label="مسار الصفحة">
                <Link href="/teacher/courses">كورساتي</Link>
                <TaskGlyph name="chevron" size={12} />
                <Link href={`/teacher/courses/${lesson.section.courseId}`}>
                  <bdi>{courseTitle || "الكورس"}</bdi>
                </Link>
                <TaskGlyph name="chevron" size={12} />
                <span aria-current="page">
                  <bdi>{lesson.title}</bdi>
                </span>
              </nav>

              <div className="lc-lesson-grid">
                <div className="lc-lesson-main">
                  <header className="lc-lesson-head">
                    <div className="lc-lesson-kicker">
                      <span className="lc-chip">
                        <TaskGlyph name={typeIconKind(lesson.type)} size={14} />
                        {typeLabel(lesson.type)}
                      </span>
                      {lesson.duration ? (
                        <span className="lc-chip">
                          <TaskGlyph name="clock" size={13} />
                          {formatDuration(lesson.duration)}
                        </span>
                      ) : null}
                      <span className="lc-chip">
                        {lesson.status === "PUBLISHED" ? "منشور" : "مسودة"}
                      </span>
                      <TaskStatusCapsule status={previewStatus} compact />
                    </div>
                    <h1 className="lc-lesson-title">
                      <bdi>{lesson.title}</bdi>
                    </h1>
                  </header>

                  {lesson.type === "VIDEO" ? (
                    <>
                      <div className="lc-cinema-shell">
                        <span className="lc-cinema-halo" aria-hidden="true" />
                        <div className="lc-cinema-frame lc-cinema-frame--empty">
                          <div className="lc-cinema-empty">
                            <span className="lc-cinema-empty-orb">
                              <TaskGlyph name="play" size={26} />
                            </span>
                            <p className="lc-eyebrow">درس مرئي</p>
                            <h2>
                              {lesson.videoId
                                ? "الفيديو مربوط — بيتعرض للطالب في المشغل."
                                : "لا يوجد فيديو متاح لهذه الحصة بعد."}
                            </h2>
                            <p>
                              المعاينة بتوضح شكل الصفحة للطالب من غير تشغيل
                              المشغل المحمي.
                            </p>
                          </div>
                        </div>
                      </div>

                      <section className="lc-note">
                        <div className="lc-note-head">
                          <span className="lc-note-mark" aria-hidden="true" />
                          <span className="lc-note-label">توجيه الحصة</span>
                        </div>
                        <div className="lc-note-copy">
                          <p>
                            <bdi>
                              {lesson.description ??
                                "لم يضف المعلم وصفًا لهذه الحصة بعد."}
                            </bdi>
                          </p>
                        </div>
                      </section>
                    </>
                  ) : lesson.type === "EXAM" ? (
                    <LessonTaskBrief
                      kind="EXAM"
                      title={lesson.exam?.title ?? lesson.title}
                      description={lesson.description}
                      timerMinutes={lesson.exam?.timerMinutes ?? null}
                      status={previewStatus}
                      href={
                        lesson.exam ? `/teacher/exams/${lesson.exam.id}` : null
                      }
                      ctaLabel="فتح محرر الاختبار"
                      timerNote={false}
                    />
                  ) : lesson.type === "ASSIGNMENT" ? (
                    <LessonTaskBrief
                      kind="ASSIGNMENT"
                      title={lesson.assignment?.title ?? lesson.title}
                      description={lesson.description}
                      timerMinutes={lesson.assignment?.timerMinutes ?? null}
                      status={previewStatus}
                      href={
                        lesson.assignment
                          ? `/teacher/assignments/${lesson.assignment.id}`
                          : null
                      }
                      ctaLabel="فتح محرر الواجب"
                      timerNote={false}
                    />
                  ) : (
                    <LessonTaskBrief
                      kind={lesson.type === "RESOURCE" ? "RESOURCE" : "PDF"}
                      title={lesson.title}
                      description={
                        lesson.description ??
                        "لم يرفق المعلم مواد لهذه الحصة بعد."
                      }
                      timerMinutes={null}
                      status={previewStatus}
                      href={null}
                      ctaLabel=""
                    />
                  )}
                </div>

                <aside
                  aria-label="كل دروس الكورس"
                  style={{
                    display: "grid",
                    gap: 10,
                    alignContent: "start",
                    padding: 16,
                    borderRadius: 18,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-surface)",
                    minWidth: 0,
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 18 }}>كل دروس الكورس</h2>
                  <p
                    style={{
                      margin: 0,
                      fontSize: 16,
                      color: "var(--text-muted)",
                    }}
                  >
                    بدّل بين الدروس وأنت لسه في المعاينة.
                  </p>
                  {courseSections === null ? (
                    <span style={{ fontSize: 16, color: "var(--text-muted)" }}>
                      بنجهّز قائمة الدروس…
                    </span>
                  ) : courseSections.length === 0 ? (
                    <span style={{ fontSize: 16, color: "var(--text-muted)" }}>
                      لا توجد دروس بعد.
                    </span>
                  ) : (
                    courseSections.map((section) => (
                      <div key={section.id} style={{ display: "grid", gap: 4 }}>
                        <p
                          style={{
                            margin: 0,
                            fontSize: 16,
                            fontWeight: 800,
                            color: "var(--text-muted)",
                          }}
                        >
                          <bdi>{section.title}</bdi>
                        </p>
                        {(section.lessons ?? []).map((row) => {
                          const current = row.id === lessonId;
                          return (
                            <Link
                              key={row.id}
                              href={`/teacher/lessons/${row.id}/preview`}
                              aria-current={current ? "page" : undefined}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: 8,
                                padding: "8px 10px",
                                borderRadius: 10,
                                fontSize: 16,
                                minWidth: 0,
                                background: current
                                  ? "rgba(52, 211, 153, 0.14)"
                                  : "transparent",
                                border: current
                                  ? "1px solid rgba(52, 211, 153, 0.4)"
                                  : "1px solid transparent",
                              }}
                            >
                              <span
                                style={{
                                  minWidth: 0,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                <bdi>{row.title}</bdi>
                              </span>
                              <span
                                style={{
                                  flexShrink: 0,
                                  color:
                                    row.status === "PUBLISHED"
                                      ? "#34d399"
                                      : "#fbbf24",
                                }}
                              >
                                {row.status === "PUBLISHED" ? "منشور" : "مسودة"}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    ))
                  )}
                </aside>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
