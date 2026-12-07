"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  apiFetch,
  SERVICE_ERROR_MESSAGE,
  type AssignmentListItem,
  type ExamListItem,
  type TeacherCourse,
  type TeacherLessonDetail,
  type TeacherSectionLesson,
} from "@/app/lib/api";
import { useAutosave } from "@/app/hooks/useAutosave";
import { LessonEditorShell } from "@/app/components/editor";
import { LESSON_TYPE_LABELS } from "@/app/lib/teacher-content";
import {
  AssignmentLessonEditor,
  ExamLessonEditor,
  VideoLessonEditor,
} from "@/app/components/editor";
import WizardStepper, {
  type WizardStepStatus,
} from "@/app/teacher/components/WizardStepper";
import PrePublishSummary from "@/app/teacher/components/PrePublishSummary";
import EmptyState from "@/app/teacher/components/EmptyState";

interface Notice {
  ok: boolean;
  text: string;
}

/** Only rules the progression engine actually evaluates are offered here.
 *  MANUAL and TIME_ELAPSED stay in the API for future work but are not
 *  advertised to teachers, because nothing would happen. */
const UNLOCK_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: "NONE", label: "بدون قاعدة — حسب حالة القفل" },
  { value: "ENTER_ASSIGNMENT", label: "يفتح بعد دخول واجب" },
  { value: "COMPLETE_ASSIGNMENT", label: "يفتح بعد تسليم واجب" },
  { value: "ENTER_EXAM", label: "يفتح بعد دخول اختبار" },
  { value: "COMPLETE_EXAM", label: "يفتح بعد إنهاء اختبار" },
  { value: "PASS_EXAM", label: "يفتح بعد النجاح في اختبار" },
  { value: "SCORE_THRESHOLD", label: "يفتح بعد تحقيق درجة" },
];

const ASSIGNMENT_UNLOCK_TYPES = ["ENTER_ASSIGNMENT", "COMPLETE_ASSIGNMENT"];
const EXAM_UNLOCK_TYPES = ["ENTER_EXAM", "COMPLETE_EXAM", "PASS_EXAM"];

const WIZARD_STEPS = [
  { id: "lesson-video", title: "الدرس والفيديو", optional: false },
  { id: "files", title: "الملفات", optional: true },
  { id: "assignment", title: "الواجب", optional: true },
  { id: "exam", title: "الاختبار", optional: true },
  { id: "review-publish", title: "المراجعة والنشر", optional: false },
];

export default function TeacherLessonPage() {
  const params = useParams();
  const lessonId = String(params.id);
  const { token } = useAuth();
  const router = useRouter();

  const [lesson, setLesson] = useState<TeacherLessonDetail | null>(null);
  const [course, setCourse] = useState<TeacherCourse | null>(null);
  const [courseTitle, setCourseTitle] = useState("");
  const [sectionTitle, setSectionTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);
  const [busyPublish, setBusyPublish] = useState(false);
  const [justPublished, setJustPublished] = useState(false);
  const [creatingNext, setCreatingNext] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [hasVideo, setHasVideo] = useState(false);
  const [hasFiles, setHasFiles] = useState(false);
  const [sectionLessons, setSectionLessons] = useState<TeacherSectionLesson[]>(
    [],
  );
  const [examQuestionCount, setExamQuestionCount] = useState<number | null>(
    null,
  );
  const [assignmentHasContent, setAssignmentHasContent] = useState(false);

  const [unlockType, setUnlockType] = useState("NONE");
  const [unlockTargetId, setUnlockTargetId] = useState("");
  const [lockStatus, setLockStatus] = useState("UNLOCKED");
  const [threshold, setThreshold] = useState("");
  const [savingRule, setSavingRule] = useState(false);
  const [courseAssignments, setCourseAssignments] = useState<
    AssignmentListItem[]
  >([]);
  const [courseExams, setCourseExams] = useState<ExamListItem[]>([]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setError(null);
      const l = await api.getTeacherLesson(token, lessonId);
      setLesson(l);
      setTitle(l.title);
      setDescription(l.description ?? "");
      setUnlockType(l.unlockType ?? "NONE");
      setUnlockTargetId(l.unlockTargetId ?? "");
      setLockStatus(l.lockStatus ?? "UNLOCKED");
      const thresholdValue = l.examPassingScore ?? l.assignmentPassingScore;
      setThreshold(
        thresholdValue === null || thresholdValue === undefined
          ? ""
          : String(thresholdValue),
      );

      const [c, sections, assignmentList, examList] = await Promise.all([
        api.getTeacherCourse(token, l.section.courseId),
        api.listSections(token, l.section.courseId),
        api.listAssignments(token),
        api.listTeacherExams(token),
      ]);
      setCourse(c);
      setCourseTitle(c.title);

      const [examDetail, assignmentDetail] = await Promise.all([
        l.exam
          ? api.getTeacherExam(token, l.exam.id).catch(() => null)
          : Promise.resolve(null),
        l.assignment
          ? api.getAssignment(token, l.assignment.id).catch(() => null)
          : Promise.resolve(null),
      ]);
      setExamQuestionCount(examDetail ? examDetail.questions.length : null);
      setAssignmentHasContent(Boolean(assignmentDetail?.instructions?.trim()));

      try {
        const [videos, resources] = await Promise.all([
          apiFetch<Array<{ status?: string }>>(
            `/api/video/lessons/${lessonId}/videos`,
            { token },
          ),
          apiFetch<Array<unknown>>(
            `/api/v1/teacher/lessons/${lessonId}/resources`,
            { token },
          ),
        ]);
        setHasVideo(
          Boolean(l.videoId) ||
            videos.some(
              (v) => v.status === "READY" || v.status === "PUBLISHED",
            ),
        );
        setHasFiles(resources.length > 0);
      } catch {
        setHasVideo(Boolean(l.videoId));
        setHasFiles(false);
      }
      const currentSection = sections.find((s) => s.id === l.sectionId);
      setSectionTitle(currentSection?.title ?? "الوحدة");
      setSectionLessons(currentSection?.lessons ?? []);

      // Only assessments that belong to this course can be an unlock target.
      const courseLessonIds = new Set(
        sections.flatMap((s) => (s.lessons ?? []).map((x) => x.id)),
      );
      setCourseAssignments(
        assignmentList.assignments.filter((a) =>
          courseLessonIds.has(a.lessonId),
        ),
      );
      setCourseExams(
        examList.exams.filter((e) => courseLessonIds.has(e.lessonId)),
      );
    } catch {
      setError(SERVICE_ERROR_MESSAGE);
    }
  }, [token, lessonId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const step = WIZARD_STEPS[activeStep];
    document.title = lesson
      ? `الخطوة ${activeStep + 1}: ${step?.title ?? ""} — ${lesson.title} — سند`
      : "سند";
  }, [activeStep, lesson]);

  if (!token) {
    return (
      <div className="pub-note">
        سجّل الدخول أولًا. <Link href="/login">تسجيل الدخول</Link>
      </div>
    );
  }

  const saveMetaData = useCallback(
    async (data: { title: string; description: string }) => {
      if (!token || !lesson) return;
      const nextTitle = data.title.trim();
      if (nextTitle === "") {
        setNotice({ ok: false, text: "عنوان الدرس مطلوب." });
        throw new Error("عنوان الدرس مطلوب.");
      }
      try {
        const updated = await api.updateTeacherLesson(token, lesson.id, {
          title: nextTitle,
          description:
            data.description.trim() === ""
              ? undefined
              : data.description.trim(),
        });
        setLesson((prev) =>
          prev
            ? {
                ...prev,
                title: updated.title,
                description: updated.description ?? null,
              }
            : prev,
        );
        setNotice({ ok: true, text: "اتحفظت بيانات الدرس ✓" });
      } catch {
        setNotice({ ok: false, text: "تعذر حفظ بيانات الدرس" });
        throw new Error("تعذر حفظ بيانات الدرس");
      }
    },
    [token, lesson],
  );

  const metaData = useMemo(
    () => ({ title, description }),
    [title, description],
  );

  const {
    status: metaSaveStatus,
    lastSavedAt: metaLastSavedAt,
    error: metaSaveError,
    markDirty,
    saveNow,
  } = useAutosave({
    data: metaData,
    save: saveMetaData,
    enabled: Boolean(token && lesson && title.trim() !== ""),
  });

  async function createSiblingLesson(type: "ASSIGNMENT" | "EXAM") {
    if (!token || !lesson) return;
    const title =
      type === "ASSIGNMENT"
        ? `واجب: ${lesson.title}`
        : `اختبار: ${lesson.title}`;
    try {
      const sections = await api.listSections(token, lesson.section.courseId);
      const section = sections.find((s) => s.id === lesson.sectionId);
      const existing = (section?.lessons ?? []).sort(
        (a, b) => a.orderIndex - b.orderIndex,
      );
      const created = await api.createLesson(token, lesson.sectionId, {
        title,
        type,
      });

      const currentIndex = existing.findIndex((l) => l.id === lesson.id);
      const insertAt = currentIndex >= 0 ? currentIndex + 1 : existing.length;
      const ordered = [
        ...existing.slice(0, insertAt),
        {
          id: created.id,
          title: created.title,
          type: created.type,
          orderIndex: insertAt,
          status: created.status,
        },
        ...existing.slice(insertAt),
      ];
      await api.reorderLessons(
        token,
        lesson.sectionId,
        ordered.map((l, index) => ({ id: l.id, position: index })),
      );

      router.push(`/teacher/lessons/${created.id}`);
    } catch {
      setNotice({ ok: false, text: "تعذر إنشاء الدرس التابع. حاول مرة أخرى." });
    }
  }

  async function addAnotherLesson() {
    if (!token || !lesson) return;
    setCreatingNext(true);
    setNotice(null);
    try {
      const created = await api.createLesson(token, lesson.sectionId, {
        title: "درس جديد",
        type: "VIDEO",
      });
      router.push(`/teacher/lessons/${created.id}`);
    } catch {
      setNotice({ ok: false, text: "تعذر إنشاء درس جديد" });
    } finally {
      setCreatingNext(false);
    }
  }

  const publishBlockedReason =
    lesson && lesson.status !== "PUBLISHED"
      ? lesson.type === "EXAM" && (!lesson.exam || examQuestionCount === 0)
        ? "الاختبار ما فيهوش أسئلة. أضف سؤالًا واحدًا على الأقل قبل النشر."
        : lesson.type === "ASSIGNMENT" &&
            (!lesson.assignment || !assignmentHasContent)
          ? "الواجب ما فيهوش أسئلة. اكتب تعليمات الواجب أولًا."
          : null
      : null;

  function goToFixStep(stepIndex: number) {
    setActiveStep(stepIndex);
    window.setTimeout(() => {
      document
        .getElementById(`wizard-step-${stepIndex}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  }

  async function togglePublish() {
    if (!token || !lesson) return;
    if (publishBlockedReason) {
      setNotice({ ok: false, text: publishBlockedReason });
      return;
    }
    if (lesson.status === "PUBLISHED") {
      const confirmed = window.confirm(
        "إلغاء نشر الدرس يجعل الطلاب يفقدون الوصول إليه. هل أنت متأكد؟",
      );
      if (!confirmed) return;
    }
    setBusyPublish(true);
    setNotice(null);
    try {
      const updated =
        lesson.status === "PUBLISHED"
          ? await api.unpublishLesson(token, lesson.id)
          : await api.publishLesson(token, lesson.id);
      setLesson((prev) => (prev ? { ...prev, status: updated.status } : prev));
      setJustPublished(updated.status === "PUBLISHED");
      setNotice({
        ok: true,
        text:
          updated.status === "PUBLISHED"
            ? "الدرس اتنشر — الطالب هيشوفه في صفحته ✓"
            : "الدرس اتشال من النشر.",
      });
    } catch {
      setNotice({ ok: false, text: "تعذر تغيير حالة النشر" });
    } finally {
      setBusyPublish(false);
    }
  }

  const needsTarget =
    ASSIGNMENT_UNLOCK_TYPES.includes(unlockType) ||
    EXAM_UNLOCK_TYPES.includes(unlockType) ||
    unlockType === "SCORE_THRESHOLD";

  const targetKind: "exam" | "assignment" | null =
    unlockType === "SCORE_THRESHOLD"
      ? courseExams.some((e) => e.id === unlockTargetId)
        ? "exam"
        : courseAssignments.some((a) => a.id === unlockTargetId)
          ? "assignment"
          : null
      : EXAM_UNLOCK_TYPES.includes(unlockType)
        ? "exam"
        : ASSIGNMENT_UNLOCK_TYPES.includes(unlockType)
          ? "assignment"
          : null;

  const assignmentLessonExists =
    sectionLessons.some((l) => l.type === "ASSIGNMENT") ||
    lesson?.type === "ASSIGNMENT";
  const examLessonExists =
    sectionLessons.some((l) => l.type === "EXAM") || lesson?.type === "EXAM";
  const siblingAssignmentLesson =
    lesson?.type === "ASSIGNMENT"
      ? lesson
      : (sectionLessons.find((l) => l.type === "ASSIGNMENT") ?? null);
  const siblingExamLesson =
    lesson?.type === "EXAM"
      ? lesson
      : (sectionLessons.find((l) => l.type === "EXAM") ?? null);

  const stepStatuses: WizardStepStatus[] = [
    title.trim() !== "" && hasVideo ? "done" : "incomplete",
    hasFiles ? "done" : "not-added",
    assignmentLessonExists ? "done" : "not-added",
    examLessonExists ? "done" : "not-added",
    lesson?.status === "PUBLISHED" ? "done" : "incomplete",
  ];
  const wizardSteps = WIZARD_STEPS.map((step, index) => ({
    ...step,
    status: stepStatuses[index],
  }));

  async function saveRule() {
    if (!token || !lesson) return;

    if (needsTarget && unlockTargetId === "") {
      setNotice({
        ok: false,
        text: "اختر الواجب أو الاختبار اللي يفتح الدرس.",
      });
      return;
    }

    if (unlockType === "SCORE_THRESHOLD") {
      const score = Number(threshold);
      if (!Number.isInteger(score) || score < 0 || score > 100) {
        setNotice({
          ok: false,
          text: "الدرجة المطلوبة لازم تكون رقم صحيح من 0 لـ 100.",
        });
        return;
      }
      if (targetKind === null) {
        setNotice({
          ok: false,
          text: "اختر التقييم اللي عليه الدرجة المطلوبة.",
        });
        return;
      }
    }

    setSavingRule(true);
    setNotice(null);
    try {
      const updated = await api.updateTeacherLesson(token, lesson.id, {
        unlockType,
        unlockTargetId: needsTarget ? unlockTargetId : null,
        lockStatus,
        ...(unlockType === "SCORE_THRESHOLD"
          ? targetKind === "exam"
            ? { examPassingScore: Number(threshold) }
            : { assignmentPassingScore: Number(threshold) }
          : {}),
      });
      setLesson((prev) =>
        prev
          ? {
              ...prev,
              unlockType: updated.unlockType,
              unlockTargetId: updated.unlockTargetId ?? null,
              lockStatus: updated.lockStatus,
              examPassingScore: updated.examPassingScore ?? null,
              assignmentPassingScore: updated.assignmentPassingScore ?? null,
            }
          : prev,
      );
      setNotice({ ok: true, text: "قاعدة فتح الدرس اتحفظت ✓" });
    } catch {
      setNotice({ ok: false, text: "تعذر حفظ قاعدة الفتح" });
    } finally {
      setSavingRule(false);
    }
  }

  return (
    <section>
      {lesson && (
        <Link
          href={`/teacher/courses/${lesson.section.courseId}`}
          className="pub-back"
        >
          → رجوع لمساحة الكورس
        </Link>
      )}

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

      {lesson && (
        <LessonEditorShell
          breadcrumb={{
            course: courseTitle,
            section: sectionTitle,
            lesson: lesson.title,
            courseHref: `/teacher/courses/${lesson.section.courseId}`,
          }}
          lessonType={LESSON_TYPE_LABELS[lesson.type] ?? lesson.type}
          saveStatus={metaSaveStatus}
          lastSavedAt={metaLastSavedAt}
          saveError={metaSaveError}
          onSave={() => void saveNow()}
          onRetry={() => void saveNow()}
          onPreview={() => router.push(`/teacher/lessons/${lesson.id}/preview`)}
        >
          <WizardStepper
            steps={wizardSteps}
            currentIndex={activeStep}
            onSelect={setActiveStep}
            onBack={() => setActiveStep((s) => Math.max(0, s - 1))}
            onNext={() =>
              setActiveStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))
            }
            onSkip={() =>
              setActiveStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))
            }
            canBack={true}
            canNext={activeStep < WIZARD_STEPS.length - 1}
          />
        </LessonEditorShell>
      )}

      {notice && (
        <p className={notice.ok ? "pub-note pub-note-ok" : "pub-note"}>
          <span style={notice.ok ? {} : { color: "#fca5a5" }}>
            {notice.text}
          </span>
        </p>
      )}

      {lesson && activeStep === 0 && (
        <article id="wizard-step-0" className="tc-panel pub-course">
          <h2 className="pub-course-title">بيانات الدرس</h2>
          <div className="pub-form" style={{ marginTop: "var(--space-4)" }}>
            <div>
              <span className="pub-label">عنوان الدرس</span>
              <input
                className="sc-input"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  markDirty();
                }}
              />
            </div>
            <div>
              <span className="pub-label">وصف الدرس (اختياري)</span>
              <textarea
                className="sc-input"
                style={{ minHeight: 84, resize: "vertical" }}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  markDirty();
                }}
                placeholder="اشرح للطالب ما سيتعلمه في الدرس"
              />
            </div>
            <button
              type="button"
              className="pub-btn pub-btn-primary"
              style={{ justifySelf: "start" }}
              disabled={metaSaveStatus === "saving"}
              onClick={() => void saveNow()}
            >
              {metaSaveStatus === "saving" ? "جاري الحفظ…" : "حفظ بيانات الدرس"}
            </button>
          </div>
        </article>
      )}

      {lesson && activeStep === 0 && (
        <article className="tc-panel pub-course">
          <h2 className="pub-course-title">فتح الدرس للطالب</h2>
          <p className="pub-sub" style={{ marginBottom: "var(--space-4)" }}>
            القاعدة بتتطبق على كل طالب لوحده — مش على الكورس كله. الدرس المقفول
            محتواه بيختفي لحد ما الطالب يحقق الشرط.
          </p>
          <div className="pub-form" style={{ marginTop: 0 }}>
            <div>
              <span className="pub-label">حالة القفل</span>
              <select
                className="sc-input"
                value={lockStatus}
                onChange={(e) => setLockStatus(e.target.value)}
              >
                <option value="UNLOCKED">مفتوح للجميع</option>
                <option value="LOCKED">مقفول — يفتح حسب القاعدة</option>
              </select>
            </div>

            <div>
              <span className="pub-label">طريقة الفتح</span>
              <select
                className="sc-input"
                value={unlockType}
                onChange={(e) => {
                  const next = e.target.value;
                  setUnlockType(next);
                  setUnlockTargetId("");
                  setThreshold("");
                  if (next !== "NONE") setLockStatus("LOCKED");
                }}
              >
                {UNLOCK_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {needsTarget && unlockType !== "SCORE_THRESHOLD" && (
              <div>
                <span className="pub-label">
                  {targetKind === "exam" ? "الاختبار" : "الواجب"}
                </span>
                <select
                  className="sc-input"
                  value={unlockTargetId}
                  onChange={(e) => setUnlockTargetId(e.target.value)}
                >
                  <option value="">اختر…</option>
                  {(targetKind === "exam"
                    ? courseExams
                    : courseAssignments
                  ).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {unlockType === "SCORE_THRESHOLD" && (
              <>
                <div>
                  <span className="pub-label">التقييم</span>
                  <select
                    className="sc-input"
                    value={unlockTargetId}
                    onChange={(e) => setUnlockTargetId(e.target.value)}
                  >
                    <option value="">اختر…</option>
                    {courseExams.length > 0 && (
                      <optgroup label="اختبارات">
                        {courseExams.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {courseAssignments.length > 0 && (
                      <optgroup label="واجبات">
                        {courseAssignments.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <div>
                  <span className="pub-label">الدرجة المطلوبة (0–100)</span>
                  <input
                    className="sc-input"
                    type="number"
                    min={0}
                    max={100}
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    placeholder="70"
                  />
                </div>
              </>
            )}

            <button
              type="button"
              className="pub-btn pub-btn-primary"
              style={{ justifySelf: "start" }}
              disabled={savingRule}
              onClick={() => void saveRule()}
            >
              {savingRule ? "جاري الحفظ…" : "حفظ قاعدة الفتح"}
            </button>

            <p className="pub-note" style={{ margin: 0 }}>
              {lockStatus === "UNLOCKED"
                ? "الدرس مفتوح للجميع — القاعدة مش هتتطبق غير لما تحوّل الحالة لـ «مقفول»."
                : unlockType === "NONE"
                  ? "الدرس مقفول بدون قاعدة — الطالب مش هيقدر يفتحه."
                  : "القاعدة هتتطبق على كل طالب لوحده، وأول ما يحققها الدرس يفتح له."}
            </p>
          </div>
        </article>
      )}

      {lesson && activeStep === 0 && lesson.type === "VIDEO" && (
        <article className="tc-panel pub-course">
          <h2 className="pub-course-title">محتوى الفيديو</h2>
          <p className="pub-sub" style={{ marginBottom: "var(--space-4)" }}>
            اربط فيديو يوتيوب (غير مدرج) أو ارفع فيديو — وبعد الحفظ الطالب يشوفه
            في صفحة الدرس.
          </p>
          <VideoLessonEditor
            lessonId={lesson.id}
            initialData={{
              title: lesson.title,
              description: lesson.description ?? undefined,
              videoId: lesson.videoId ?? undefined,
              duration: lesson.duration ?? undefined,
            }}
          />
        </article>
      )}

      {lesson && activeStep === 2 && (
        <article id="wizard-step-2" className="tc-panel pub-course">
          <h2 className="pub-course-title">الواجب</h2>
          {lesson.type === "ASSIGNMENT" ? (
            <>
              <AssignmentLessonEditor
                lessonId={lesson.id}
                assignmentId={lesson.assignment?.id}
                initialData={{
                  title: lesson.assignment?.title ?? lesson.title,
                  timerMinutes: lesson.assignment?.timerMinutes,
                }}
                onSaved={() => void load()}
              />
              {lesson.assignment ? (
                <div className="pub-course-links">
                  <Link
                    className="pub-btn pub-btn-primary"
                    href={`/teacher/assignments/${lesson.assignment.id}`}
                  >
                    فتح صفحة تصحيح الواجب
                  </Link>
                </div>
              ) : null}
            </>
          ) : siblingAssignmentLesson ? (
            <div className="pub-course-links">
              <p className="pub-note" style={{ marginTop: 0 }}>
                الواجب موجود في هذه الوحدة كدرس منفصل:{" "}
                <strong>
                  <bdi>{siblingAssignmentLesson.title}</bdi>
                </strong>{" "}
                <span className="pub-chip">
                  {siblingAssignmentLesson.status === "PUBLISHED"
                    ? "منشور"
                    : "مسودة"}
                </span>
              </p>
              <Link
                className="pub-btn pub-btn-primary"
                href={`/teacher/lessons/${siblingAssignmentLesson.id}`}
              >
                فتح الواجب
              </Link>
              <button
                type="button"
                className="pub-btn"
                onClick={() => setActiveStep(0)}
              >
                العودة لدرس الفيديو
              </button>
            </div>
          ) : (
            <>
              <p className="pub-note" style={{ marginTop: 0 }}>
                لم يُضَف واجب. يمكن ترك هذه الخطوة فارغة.
              </p>
              {lesson.type === "VIDEO" ? (
                <button
                  type="button"
                  className="pub-btn"
                  onClick={() => void createSiblingLesson("ASSIGNMENT")}
                >
                  إنشاء واجب
                </button>
              ) : null}
            </>
          )}
        </article>
      )}

      {lesson && activeStep === 3 && (
        <article id="wizard-step-3" className="tc-panel pub-course">
          <h2 className="pub-course-title">الاختبار</h2>
          {lesson.type === "EXAM" ? (
            <>
              <ExamLessonEditor
                lessonId={lesson.id}
                examId={lesson.exam?.id}
                initialData={{
                  title: lesson.exam?.title ?? lesson.title,
                  timerMinutes: lesson.exam?.timerMinutes,
                }}
                onSaved={() => void load()}
              />
              {lesson.exam ? (
                <div className="pub-course-links">
                  <Link
                    className="pub-btn pub-btn-primary"
                    href={`/teacher/exams/${lesson.exam.id}`}
                  >
                    فتح صفحة الامتحان والتصحيح
                  </Link>
                </div>
              ) : null}
            </>
          ) : siblingExamLesson ? (
            <div className="pub-course-links">
              <p className="pub-note" style={{ marginTop: 0 }}>
                الاختبار موجود في هذه الوحدة كدرس منفصل:{" "}
                <strong>
                  <bdi>{siblingExamLesson.title}</bdi>
                </strong>{" "}
                <span className="pub-chip">
                  {siblingExamLesson.status === "PUBLISHED" ? "منشور" : "مسودة"}
                </span>
              </p>
              <Link
                className="pub-btn pub-btn-primary"
                href={`/teacher/lessons/${siblingExamLesson.id}`}
              >
                فتح الاختبار
              </Link>
              <button
                type="button"
                className="pub-btn"
                onClick={() => setActiveStep(0)}
              >
                العودة لدرس الفيديو
              </button>
            </div>
          ) : (
            <>
              <p className="pub-note" style={{ marginTop: 0 }}>
                لم يُضَف اختبار. يمكن ترك هذه الخطوة فارغة.
              </p>
              {lesson.type === "VIDEO" ? (
                <button
                  type="button"
                  className="pub-btn"
                  onClick={() => void createSiblingLesson("EXAM")}
                >
                  إنشاء اختبار
                </button>
              ) : null}
            </>
          )}
        </article>
      )}

      {lesson && activeStep === 1 && (
        <article id="wizard-step-1" className="tc-panel pub-course">
          <h2 className="pub-course-title">الملفات</h2>
          {hasFiles ? (
            <p className="pub-note" style={{ marginTop: 0 }}>
              توجد ملفات مضافة لهذا الدرس.
            </p>
          ) : (
            <EmptyState
              title="مفيش ملفات"
              body="الملفات اختيارية. تقدر تنشر الدرس من غيرها، أو ترجع للدرس وتضيف مرفقاته."
              actionLabel="ارجع للدرس"
              onAction={() => setActiveStep(0)}
            />
          )}
        </article>
      )}

      {lesson && activeStep === 4 && (
        <article id="wizard-step-4" className="tc-panel pub-course">
          <h2 className="pub-course-title">المراجعة والنشر</h2>
          {justPublished && lesson.status === "PUBLISHED" ? (
            <div className="lp-publish-success" role="status">
              <span className="lp-publish-check" aria-hidden="true">
                ✓
              </span>
              <div>
                <h3>تم نشر الدرس</h3>
                <p>
                  الخادم أكّد النشر. الطالب هيشوف الدرس لو الكورس منشور والوصول
                  مسموح.
                </p>
                <div className="lp-publish-success-actions">
                  <button
                    type="button"
                    className="pub-btn pub-btn-primary"
                    disabled={creatingNext}
                    onClick={() => void addAnotherLesson()}
                  >
                    {creatingNext ? "لحظة…" : "أضف درسًا آخر"}
                  </button>
                  <button
                    type="button"
                    className="pub-btn"
                    onClick={() =>
                      router.push(`/teacher/courses/${lesson.section.courseId}`)
                    }
                  >
                    العودة لخريطة الكورس
                  </button>
                </div>
              </div>
            </div>
          ) : null}
          <PrePublishSummary
            course={course}
            lesson={lesson}
            hasVideo={hasVideo}
            hasFiles={hasFiles}
            hasSection={Boolean(sectionTitle)}
            lessonTitle={title}
            lessonDescription={description}
            examQuestionCount={examQuestionCount}
            assignmentHasContent={assignmentHasContent}
            onFixStep={goToFixStep}
          />
          <div className="pub-course-links" style={{ marginTop: 16 }}>
            <button
              type="button"
              className={
                lesson.status === "PUBLISHED"
                  ? "pub-btn pub-btn-warn"
                  : "pub-btn pub-btn-primary"
              }
              disabled={
                lesson.status === "PUBLISHED"
                  ? busyPublish
                  : busyPublish || Boolean(publishBlockedReason)
              }
              onClick={() => void togglePublish()}
            >
              {busyPublish
                ? "لحظة…"
                : lesson.status === "PUBLISHED"
                  ? "إلغاء نشر الدرس"
                  : "نشر الدرس"}
            </button>
          </div>
          {lesson.status !== "PUBLISHED" ? (
            <p className="pub-note">
              {publishBlockedReason ??
                "الدرس مش منشور — انشره علشان يظهر للطالب في المنهج وفي صفحات الواجبات والاختبارات."}
            </p>
          ) : null}
        </article>
      )}

      {lesson &&
        activeStep === 0 &&
        !["VIDEO", "EXAM", "ASSIGNMENT"].includes(lesson.type) && (
          <p className="pub-note">
            نوع الدرس ده لسه مش واخد محرر مخصص — أنواع الرفع المتاحة دلوقتي: درس
            فيديو، امتحان، واجب.
          </p>
        )}
    </section>
  );
}
