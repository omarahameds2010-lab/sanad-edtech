"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  apiFetch,
  type TeacherCourse,
  type TeacherSection,
  type TeacherSectionLesson,
} from "@/app/lib/api";
import {
  COURSE_STATUS_LABELS,
  LESSON_STATUS_LABELS,
  LESSON_TYPE_LABELS,
  gradeLabel,
  isPrepGrade,
} from "@/app/lib/teacher-content";
import ConfirmDialog from "@/app/student/components/ConfirmDialog";
import { PREP_GRADES } from "@/app/lib/teacher-content";
import CoverPicker, {
  defaultCourseCoverUrl,
} from "@/app/teacher/components/CoverPicker";

const LESSON_TYPE_OPTIONS = [
  { value: "EXAM", label: "امتحان" },
  { value: "ASSIGNMENT", label: "واجب" },
  { value: "VIDEO", label: "درس فيديو" },
];

interface Notice {
  ok: boolean;
  text: string;
}

interface LessonStatusFlags {
  lessonId: string;
  hasVideo: boolean;
  hasFiles: boolean;
  hasAssignment: boolean;
  hasExam: boolean;
  examQuestionCount: number | null;
  assignmentHasContent: boolean;
}

export default function CourseWorkspacePage() {
  const params = useParams();
  const courseId = String(params.id);
  const { token } = useAuth();

  const [course, setCourse] = useState<TeacherCourse | null>(null);
  const [sections, setSections] = useState<TeacherSection[] | null>(null);
  const [lessonStatuses, setLessonStatuses] = useState<LessonStatusFlags[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [editingCourse, setEditingCourse] = useState(false);
  const [courseTitle, setCourseTitle] = useState("");
  const [courseShortDescription, setCourseShortDescription] = useState("");
  const [courseVisibility, setCourseVisibility] = useState("PUBLIC");
  const [courseGrade, setCourseGrade] = useState("");
  const [courseThumbnailUrl, setCourseThumbnailUrl] = useState("");
  const [savingCourse, setSavingCourse] = useState(false);

  const [busyCourse, setBusyCourse] = useState(false);
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);

  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [addingSection, setAddingSection] = useState(false);

  const [lessonForSection, setLessonForSection] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonType, setLessonType] = useState("EXAM");
  const [creatingLesson, setCreatingLesson] = useState(false);
  const [lessonError, setLessonError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setError(null);
      const [c, s] = await Promise.all([
        api.getTeacherCourse(token, courseId),
        api.listSections(token, courseId),
      ]);
      setCourse(c);
      setSections(s);

      const lessons: TeacherSectionLesson[] = s.flatMap(
        (section) => section.lessons ?? [],
      );
      const statuses = await Promise.all(
        lessons.map(async (lesson) => {
          let hasVideo = false;
          let hasFiles = false;
          let hasAssignment = false;
          let hasExam = false;
          let examQuestionCount: number | null = null;
          let assignmentHasContent = false;
          try {
            const detail = await api.getTeacherLesson(token, lesson.id);
            hasAssignment = Boolean(detail.assignment);
            hasExam = Boolean(detail.exam);
            hasVideo = Boolean(detail.videoId);
            if (detail.exam) {
              try {
                const exam = await api.getTeacherExam(token, detail.exam.id);
                examQuestionCount = exam.questions.length;
              } catch {
                examQuestionCount = null;
              }
            }
            if (detail.assignment) {
              try {
                const assignment = await api.getAssignment(
                  token,
                  detail.assignment.id,
                );
                assignmentHasContent = Boolean(assignment.instructions?.trim());
              } catch {
                assignmentHasContent = false;
              }
            }
          } catch {
            // Keep chip accurate as unknown-false; no fake state.
          }
          try {
            const [videos, resources] = await Promise.all([
              apiFetch<Array<{ status?: string }>>(
                `/api/video/lessons/${lesson.id}/videos`,
                { token },
              ),
              apiFetch<Array<unknown>>(
                `/api/v1/teacher/lessons/${lesson.id}/resources`,
                { token },
              ),
            ]);
            hasVideo =
              hasVideo ||
              videos.some(
                (v) => v.status === "READY" || v.status === "PUBLISHED",
              );
            hasFiles = resources.length > 0;
          } catch {
            // Existing endpoints may not have rows; don't invent state.
          }
          return {
            lessonId: lesson.id,
            hasVideo,
            hasFiles,
            hasAssignment,
            hasExam,
            examQuestionCount,
            assignmentHasContent,
          };
        }),
      );
      setLessonStatuses(statuses);
    } catch {
      setError("تعذر تحميل مساحة الكورس");
    }
  }, [token, courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!token) {
    return (
      <div className="pub-note">
        سجّل الدخول أولًا. <Link href="/login">تسجيل الدخول</Link>
      </div>
    );
  }

  const backHref =
    course?.grade && isPrepGrade(course.grade)
      ? `/teacher/publish/${course.grade}`
      : "/teacher/publish";

  async function saveCourse() {
    if (!token || !course) return;
    if (courseTitle.trim() === "") {
      setNotice({ ok: false, text: "عنوان الكورس مطلوب." });
      return;
    }
    setSavingCourse(true);
    setNotice(null);
    try {
      const updated = await api.updateTeacherCourse(token, course.id, {
        title: courseTitle.trim(),
        shortDescription: courseShortDescription.trim(),
        visibility: courseVisibility,
        grade: courseGrade === "" ? undefined : courseGrade,
        thumbnailUrl: courseThumbnailUrl || defaultCourseCoverUrl(),
      });
      setCourse(updated);
      setEditingCourse(false);
      setNotice({ ok: true, text: "اتحفظت بيانات الكورس ✓" });
    } catch {
      setNotice({ ok: false, text: "تعذر حفظ بيانات الكورس" });
    } finally {
      setSavingCourse(false);
    }
  }

  async function toggleCoursePublish() {
    if (!token || !course) return;
    if (coursePublishBlock) {
      setNotice({ ok: false, text: coursePublishBlock });
      return;
    }
    setBusyCourse(true);
    setNotice(null);
    try {
      const updated =
        course.status === "PUBLISHED"
          ? await api.unpublishCourse(token, course.id)
          : await api.publishCourse(token, course.id);
      setCourse((prev) => (prev ? { ...prev, status: updated.status } : prev));
      setNotice({
        ok: true,
        text:
          updated.status === "PUBLISHED"
            ? "الكورس اتنشر — الطالب هيشوف دروسه المنشورة ✓"
            : "الكورس اتشال من النشر.",
      });
    } catch {
      setNotice({
        ok: false,
        text: "تعذر تغيير حالة النشر. تحقق من الوصف المختصر وصورة الكورس ووجود وحدة ودرس منشور.",
      });
    } finally {
      setBusyCourse(false);
    }
  }

  function lessonContentBlock(lesson: TeacherSectionLesson): string | null {
    const flags = lessonStatuses.find((row) => row.lessonId === lesson.id);
    if (
      lesson.type === "EXAM" &&
      (!flags?.hasExam || flags.examQuestionCount === 0)
    ) {
      return "الاختبار ما فيهوش أسئلة. أضف سؤالًا واحدًا على الأقل قبل النشر.";
    }
    if (
      lesson.type === "ASSIGNMENT" &&
      (!flags?.hasAssignment || !flags.assignmentHasContent)
    ) {
      return "الواجب ما فيهوش أسئلة. اكتب تعليمات الواجب أولًا.";
    }
    return null;
  }

  function lessonPublishBlock(lesson: TeacherSectionLesson): string | null {
    if (lesson.status === "PUBLISHED") return null;
    return lessonContentBlock(lesson);
  }

  async function addSection(e: React.FormEvent) {
    e.preventDefault();
    if (!token || newSectionTitle.trim() === "") return;
    setAddingSection(true);
    try {
      const created = await api.createSection(token, courseId, {
        title: newSectionTitle.trim(),
      });
      setSections((prev) => [...(prev ?? []), created]);
      setNewSectionTitle("");
      setNotice({ ok: true, text: "اتضافت الوحدة ✓" });
    } catch {
      setNotice({ ok: false, text: "تعذر إضافة الوحدة" });
    } finally {
      setAddingSection(false);
    }
  }

  async function submitLesson() {
    if (!token || !lessonForSection) return;
    if (lessonTitle.trim() === "") {
      setLessonError("اكتب عنوان الدرس الأول.");
      return;
    }
    setCreatingLesson(true);
    setLessonError(null);
    try {
      await api.createLesson(token, lessonForSection, {
        title: lessonTitle.trim(),
        type: lessonType,
      });
      setLessonForSection(null);
      setLessonTitle("");
      await load();
      setNotice({
        ok: true,
        text: "اتضاف الدرس — افتحه من «تحرير الدرس» وارفع محتواه، وبعدها انشره علشان الطالب يشوفه.",
      });
    } catch {
      setLessonError("تعذر إضافة الدرس");
    } finally {
      setCreatingLesson(false);
    }
  }

  async function toggleLesson(lessonId: string, status: string) {
    if (!token) return;
    if (status !== "PUBLISHED") {
      const target = sections
        ?.flatMap((section) => section.lessons ?? [])
        .find((lesson) => lesson.id === lessonId);
      const flags = lessonStatuses.find((row) => row.lessonId === lessonId);
      if (target?.type === "EXAM" && flags?.examQuestionCount === 0) {
        setNotice({
          ok: false,
          text: "الاختبار ما فيهوش أسئلة. أضف سؤالًا واحدًا على الأقل قبل النشر.",
        });
        return;
      }
      if (target?.type === "ASSIGNMENT" && !flags?.assignmentHasContent) {
        setNotice({
          ok: false,
          text: "الواجب ما فيهوش أسئلة. اكتب تعليمات الواجب أولًا.",
        });
        return;
      }
    }
    setBusyLessonId(lessonId);
    setNotice(null);
    try {
      if (status === "PUBLISHED") {
        await api.unpublishLesson(token, lessonId);
      } else {
        await api.publishLesson(token, lessonId);
      }
      await load();
    } catch {
      setNotice({ ok: false, text: "تعذر تغيير حالة الدرس" });
    } finally {
      setBusyLessonId(null);
    }
  }

  async function confirmDeleteLesson() {
    if (!token || !deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteLesson(token, deleteTarget.id);
      setDeleteTarget(null);
      await load();
      setNotice({ ok: true, text: "اتحذف الدرس من المنهج." });
    } catch {
      setNotice({ ok: false, text: "تعذر حذف الدرس" });
    } finally {
      setDeleting(false);
    }
  }

  const allLessons = (sections ?? []).flatMap(
    (section) => section.lessons ?? [],
  );
  const emptyPublishedAssessment = allLessons.find(
    (lesson) => lesson.status === "PUBLISHED" && lessonContentBlock(lesson),
  );
  const coursePublishBlock =
    course && course.status !== "PUBLISHED" && emptyPublishedAssessment
      ? "فيه درس منشور بدون أسئلة. أصلحه الأول قبل نشر الكورس."
      : null;
  const continueLesson =
    allLessons.find((l) => l.status !== "PUBLISHED") ?? allLessons[0];

  return (
    <section>
      <Link href={backHref} className="pub-back">
        → صفحة الصف
      </Link>

      {error && (
        <div className="pub-note">
          <p className="pub-error" style={{ marginTop: 0 }}>
            {error}
          </p>
          <button type="button" className="pub-btn" onClick={() => void load()}>
            حاول تاني
          </button>
        </div>
      )}

      {course && (
        <article className="tc-panel">
          <div className="pub-course-head">
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                minWidth: 0,
              }}
            >
              <img
                src={course.thumbnailUrl ?? defaultCourseCoverUrl()}
                alt=""
                aria-hidden="true"
                style={{
                  width: 96,
                  height: 54,
                  objectFit: "cover",
                  borderRadius: 10,
                  border:
                    "1px solid var(--sc-hairline, rgba(255,255,255,0.14))",
                  flex: "0 0 auto",
                }}
              />
              <div>
                <p className="pub-eyebrow" style={{ margin: 0 }}>
                  مساحة الكورس
                </p>
                <h1
                  className="pub-course-title"
                  style={{ fontSize: 24, marginTop: 8 }}
                >
                  {course.title}
                </h1>
                <div className="pub-course-chips">
                  <span
                    className={
                      course.status === "PUBLISHED"
                        ? "pub-chip pub-chip-on"
                        : "pub-chip pub-chip-draft"
                    }
                  >
                    {COURSE_STATUS_LABELS[course.status] ?? course.status}
                  </span>
                  <span className="pub-chip pub-chip-muted">
                    {gradeLabel(course.grade)}
                  </span>
                  <span className="pub-chip pub-chip-muted" dir="ltr">
                    {course.slug}
                  </span>
                </div>
              </div>
            </div>
            <div className="pub-course-links">
              <button
                type="button"
                className="pub-btn"
                onClick={() => {
                  setCourseTitle(course.title);
                  setCourseShortDescription(course.shortDescription ?? "");
                  setCourseVisibility(course.visibility ?? "PUBLIC");
                  setCourseGrade(course.grade ?? "");
                  setCourseThumbnailUrl(
                    course.thumbnailUrl ?? defaultCourseCoverUrl(),
                  );
                  setEditingCourse((v) => !v);
                }}
              >
                تحرير الكورس
              </button>
              <button
                type="button"
                className={
                  course.status === "PUBLISHED"
                    ? "pub-btn pub-btn-warn"
                    : "pub-btn pub-btn-primary"
                }
                disabled={busyCourse || Boolean(coursePublishBlock)}
                title={coursePublishBlock ?? undefined}
                onClick={() => void toggleCoursePublish()}
              >
                {busyCourse
                  ? "لحظة…"
                  : course.status === "PUBLISHED"
                    ? "إلغاء نشر الكورس"
                    : "نشر الكورس"}
              </button>
            </div>
          </div>
          {course.status !== "PUBLISHED" && (
            <p className="pub-note">
              {coursePublishBlock ??
                "الكورس مش منشور — الطالب مش هيشوفه غير بعد ما تنشره. نشر الكورس يتحقق من العنوان والوصف المختصر وصورة الكورس ووجود وحدة ودرس منشور واحد على الأقل."}
            </p>
          )}
        </article>
      )}

      {notice && (
        <p className={notice.ok ? "pub-note pub-note-ok" : "pub-note"}>
          <span style={notice.ok ? {} : { color: "#fca5a5" }}>
            {notice.text}
          </span>
        </p>
      )}

      {course && editingCourse && (
        <article className="tc-panel pub-course">
          <h2 className="pub-course-title">تحرير الكورس</h2>
          <div className="pub-form" style={{ marginTop: "var(--space-4)" }}>
            <div>
              <span className="pub-label">عنوان الكورس *</span>
              <input
                className="sc-input"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <span className="pub-label">وصف الكورس المختصر</span>
              <input
                className="sc-input"
                value={courseShortDescription}
                onChange={(e) => setCourseShortDescription(e.target.value)}
              />
            </div>
            <div>
              <span className="pub-label">الظهور</span>
              <select
                className="sc-input"
                value={courseVisibility}
                onChange={(e) => setCourseVisibility(e.target.value)}
              >
                <option value="PUBLIC">عام</option>
                <option value="PRIVATE">خاص</option>
                <option value="UNLISTED">غير مدرج</option>
              </select>
            </div>
            <div>
              <span className="pub-label">الصف الدراسي</span>
              <select
                className="sc-input"
                value={courseGrade}
                onChange={(e) => setCourseGrade(e.target.value)}
              >
                <option value="">بدون صف</option>
                {PREP_GRADES.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
            <CoverPicker
              value={courseThumbnailUrl || defaultCourseCoverUrl()}
              onChange={setCourseThumbnailUrl}
            />

            <div className="pub-course-links">
              <button
                type="button"
                className="pub-btn pub-btn-primary"
                disabled={savingCourse}
                onClick={() => void saveCourse()}
              >
                {savingCourse ? "جاري الحفظ…" : "حفظ بيانات الكورس"}
              </button>
              <button
                type="button"
                className="pub-btn"
                onClick={() => setEditingCourse(false)}
              >
                إلغاء
              </button>
            </div>
          </div>
        </article>
      )}

      {continueLesson && (
        <article className="tc-panel pub-course">
          <p className="pub-eyebrow" style={{ margin: 0 }}>
            ما التالي؟
          </p>
          <h2 className="pub-course-title">تابع الدرس</h2>
          <p className="pub-sub">{continueLesson.title}</p>
          <Link
            className="pub-btn pub-btn-primary"
            href={`/teacher/lessons/${continueLesson.id}`}
            style={{ minHeight: 48, fontSize: 18, justifySelf: "start" }}
          >
            تابع الدرس
          </Link>
        </article>
      )}

      {sections === null && !error && (
        <p className="pub-note">جاري تحميل المنهج…</p>
      )}

      {sections !== null && (
        <article className="tc-panel pub-course">
          <div className="pub-course-head">
            <h2 className="pub-course-title">المنهج</h2>
            <div className="pub-course-links">
              <span className="pub-chip pub-chip-muted">
                {sections.length} وحدة
              </span>
            </div>
          </div>

          {sections.length === 0 && (
            <p className="pub-empty">
              مفيش وحدات بعد — أضف أول وحدة من تحت، وبعدها ضيف الدروس جواها.
            </p>
          )}

          {sections.map((s) => (
            <div key={s.id} className="pub-sec">
              <div className="pub-course-head">
                <h3 className="pub-sec-title" style={{ margin: 0 }}>
                  {s.title}
                </h3>
                <button
                  type="button"
                  className="pub-btn"
                  onClick={() => {
                    setLessonForSection(s.id);
                    setLessonTitle("");
                    setLessonType("EXAM");
                    setLessonError(null);
                  }}
                >
                  + إضافة درس
                </button>
              </div>
              <div style={{ marginTop: 12 }}>
                {(s.lessons ?? []).length === 0 ? (
                  <p className="pub-empty" style={{ marginTop: 0 }}>
                    مفيش دروس في الوحدة دي بعد.
                  </p>
                ) : (
                  (s.lessons ?? []).map((l) => (
                    <div key={l.id} className="pub-lesson">
                      <span className="pub-chip">
                        {LESSON_TYPE_LABELS[l.type] ?? l.type}
                      </span>
                      <span className="pub-lesson-title">{l.title}</span>
                      <div className="pub-course-chips" aria-label="حالة الدرس">
                        {(() => {
                          const flags = lessonStatuses.find(
                            (x) => x.lessonId === l.id,
                          );
                          return (
                            <>
                              <span className="pub-chip pub-chip-muted">
                                فيديو: {flags?.hasVideo ? "موجود" : "ناقص"}
                              </span>
                              <span className="pub-chip pub-chip-muted">
                                ملفات: {flags?.hasFiles ? "موجود" : "لا"}
                              </span>
                              <span className="pub-chip pub-chip-muted">
                                واجب:{" "}
                                {flags?.hasAssignment
                                  ? flags.assignmentHasContent
                                    ? "موجود"
                                    : "بدون أسئلة"
                                  : "لا"}
                              </span>
                              <span className="pub-chip pub-chip-muted">
                                اختبار:{" "}
                                {flags?.hasExam
                                  ? flags.examQuestionCount === 0
                                    ? "بدون أسئلة"
                                    : "موجود"
                                  : "لا"}
                              </span>
                            </>
                          );
                        })()}
                      </div>
                      <div className="pub-lesson-actions">
                        <span
                          className={
                            l.status === "PUBLISHED"
                              ? "pub-chip pub-chip-on"
                              : "pub-chip pub-chip-draft"
                          }
                        >
                          {LESSON_STATUS_LABELS[l.status] ?? l.status}
                        </span>
                        <Link
                          className="pub-btn pub-btn-primary"
                          href={`/teacher/lessons/${l.id}`}
                        >
                          تحرير الدرس
                        </Link>
                        <button
                          type="button"
                          className="pub-btn"
                          disabled={
                            busyLessonId === l.id ||
                            Boolean(lessonPublishBlock(l))
                          }
                          title={lessonPublishBlock(l) ?? undefined}
                          onClick={() => void toggleLesson(l.id, l.status)}
                        >
                          {busyLessonId === l.id
                            ? "…"
                            : l.status === "PUBLISHED"
                              ? "إلغاء النشر"
                              : "نشر"}
                        </button>
                        <button
                          type="button"
                          className="pub-btn pub-btn-warn"
                          onClick={() =>
                            setDeleteTarget({ id: l.id, title: l.title })
                          }
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}

          <form className="pub-inline-form" onSubmit={addSection}>
            <input
              className="sc-input"
              style={{ maxWidth: 340 }}
              value={newSectionTitle}
              onChange={(e) => setNewSectionTitle(e.target.value)}
              placeholder="عنوان الوحدة الجديدة…"
            />
            <button
              type="submit"
              className="pub-btn pub-btn-primary"
              disabled={addingSection || newSectionTitle.trim() === ""}
            >
              {addingSection ? "لحظة…" : "+ إضافة وحدة"}
            </button>
          </form>
        </article>
      )}

      {lessonForSection && (
        <div
          className="sc-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="إضافة درس"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creatingLesson) {
              setLessonForSection(null);
              setLessonError(null);
            }
          }}
        >
          <div className="sc-modal">
            <p className="sc-eyebrow" style={{ margin: 0 }}>
              درس جديد
            </p>
            <h3
              className="sc-title"
              style={{ fontSize: 24, marginTop: "var(--space-3)" }}
            >
              إضافة درس للوحدة
            </h3>
            <div className="pub-form" style={{ marginTop: "var(--space-4)" }}>
              <div>
                <span className="pub-label">عنوان الدرس</span>
                <input
                  className="sc-input"
                  autoFocus
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder={
                    lessonType === "EXAM"
                      ? "مثال: امتحان الوحدة الأولى"
                      : lessonType === "ASSIGNMENT"
                        ? "مثال: واجب مراجعة القواعد"
                        : "مثال: شرح المفعول به"
                  }
                />
              </div>
              <div>
                <span className="pub-label">نوع الدرس</span>
                <div className="pub-type-row">
                  {LESSON_TYPE_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      className="pub-type-opt"
                      aria-pressed={lessonType === o.value}
                      onClick={() => setLessonType(o.value)}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              {(lessonType === "EXAM" || lessonType === "ASSIGNMENT") && (
                <p className="pub-note" style={{ marginTop: 0 }}>
                  بعد الإضافة، افتح الدرس من «تحرير الدرس» وحدّد{" "}
                  {lessonType === "EXAM"
                    ? "الأسئلة والدرجات"
                    : "التعليمات والمدة"}
                  ، وبعدها انشر الدرس علشان الطالب يشوفه.
                </p>
              )}
              {lessonError && (
                <p className="pub-error" style={{ marginTop: 0 }}>
                  {lessonError}
                </p>
              )}
            </div>
            <div className="pub-modal-actions">
              <button
                type="button"
                className="sc-btn sc-btn-primary"
                disabled={creatingLesson}
                onClick={() => void submitLesson()}
              >
                {creatingLesson ? "لحظة…" : "أضف الدرس"}
              </button>
              <button
                type="button"
                className="sc-btn sc-btn-ghost"
                disabled={creatingLesson}
                onClick={() => {
                  setLessonForSection(null);
                  setLessonError(null);
                }}
              >
                رجع تاني
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        eyebrow="حذف درس"
        title="متأكد إنك هتحذف الدرس؟"
        body={
          deleteTarget
            ? `«${deleteTarget.title}» هيتشال من المنهج نهائيًا. لو محتاجه مخفي بس، استخدم «إلغاء النشر» بدل الحذف.`
            : ""
        }
        confirmLabel="أيوه، احذفه"
        cancelLabel="رجعه مكانه"
        busy={deleting}
        onConfirm={() => void confirmDeleteLesson()}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
