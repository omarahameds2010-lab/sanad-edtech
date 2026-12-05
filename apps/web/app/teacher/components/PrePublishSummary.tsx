"use client";

import "./pre-publish-summary.css";
import type { TeacherCourse, TeacherLessonDetail } from "@/app/lib/api";
import { LESSON_TYPE_LABELS } from "@/app/lib/teacher-content";

interface MissingItem {
  label: string;
  step?: number;
}

interface PrePublishSummaryProps {
  course: TeacherCourse | null;
  lesson: TeacherLessonDetail | null;
  hasVideo: boolean;
  hasFiles: boolean;
  hasSection: boolean;
  lessonTitle: string;
  lessonDescription: string;
  /** Real `ExamQuestion[]` count fetched from the existing teacher exam read. */
  examQuestionCount?: number | null;
  /** True only when the assignment exists and has real instructions. */
  assignmentHasContent?: boolean;
  /** Moves the teacher to the step that fixes a missing item. */
  onFixStep?: (stepIndex: number) => void;
}

export default function PrePublishSummary({
  course,
  lesson,
  hasVideo,
  hasFiles,
  hasSection,
  lessonTitle,
  lessonDescription,
  examQuestionCount = null,
  assignmentHasContent = false,
  onFixStep,
}: PrePublishSummaryProps) {
  if (!lesson) return null;

  const hasAssignment = Boolean(lesson.assignment);
  const hasExam = Boolean(lesson.exam);
  const isPublished = lesson.status === "PUBLISHED";
  const examHasQuestions =
    lesson.type === "EXAM" ? (examQuestionCount ?? 0) > 0 : true;
  const assignmentHasQuestions =
    lesson.type === "ASSIGNMENT" ? assignmentHasContent : true;
  const hasReadyAssignment = hasAssignment && assignmentHasQuestions;
  const hasReadyExam = hasExam && examHasQuestions;

  const done = [
    lessonTitle.trim() ? "عنوان الدرس" : null,
    lessonDescription.trim() ? "وصف الدرس" : null,
    lesson.type === "VIDEO" && hasVideo ? "فيديو" : null,
    hasFiles ? "ملفات" : null,
    hasReadyAssignment ? "واجب" : null,
    hasReadyExam ? "اختبار" : null,
    isPublished ? "الدرس منشور" : null,
    course?.thumbnailUrl ? "غلاف الكورس" : null,
  ].filter(Boolean) as string[];

  const missing: MissingItem[] = [
    lessonTitle.trim() ? null : { label: "عنوان الدرس", step: 0 },
    lessonDescription.trim()
      ? null
      : {
          label: "وصف الدرس (اختياري للدرس، لكن يحسن الفهم)",
          step: 0,
        },
    lesson.type === "VIDEO" && !hasVideo
      ? {
          label: "فيديو (اختياري عند نشر الدرس، لكن الطالب ما يشوفش فيديو)",
          step: 0,
        }
      : null,
    !hasFiles ? { label: "ملفات (اختياري)" } : null,
    lesson.type === "ASSIGNMENT" && !hasReadyAssignment
      ? { label: "الواجب ما فيهوش أسئلة", step: 2 }
      : null,
    lesson.type === "EXAM" && !hasReadyExam
      ? { label: "الاختبار ما فيهوش أسئلة", step: 3 }
      : null,
    isPublished ? null : { label: "نشر الدرس", step: 4 },
  ].filter((item): item is MissingItem => item !== null);

  const coursePublishMissing = [
    course?.title?.trim() ? null : "عنوان الكورس",
    course?.shortDescription?.trim() ? null : "وصف الكورس المختصر",
    course?.thumbnailUrl ? null : "غلاف الكورس",
    hasSection ? null : "وحدة واحدة على الأقل",
    isPublished ? null : "درس منشور واحد على الأقل",
  ].filter(Boolean) as string[];

  return (
    <div className="lp-summary">
      <section>
        <h3>ما هو مكتمل</h3>
        {done.length ? (
          <ul>
            {done.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        ) : (
          <p>لم يكتمل بعد.</p>
        )}
      </section>

      <section>
        <h3>ما ينقص</h3>
        {missing.length ? (
          <ul>
            {missing.map((item) => (
              <li key={item.label}>
                <span>{item.label}</span>
                {onFixStep && item.step !== undefined && item.step < 4 ? (
                  <button
                    type="button"
                    className="lp-summary-fix"
                    onClick={() => onFixStep(item.step!)}
                  >
                    إصلاح
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p>لا شيء ينقص لنشر الدرس.</p>
        )}
        <p className="lp-summary-sub">لنشر الكورس يلزم أيضًا:</p>
        {coursePublishMissing.length ? (
          <ul>
            {coursePublishMissing.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        ) : (
          <p>متطلبات نشر الكورس مكتملة.</p>
        )}
      </section>

      <section>
        <h3>ما سيراه الطالب</h3>
        <ul>
          <li>عنوان الدرس: {lessonTitle || "—"}</li>
          <li>نوع الدرس: {LESSON_TYPE_LABELS[lesson.type] ?? lesson.type}</li>
          <li>الوصف: {lessonDescription || "لا يوجد"}</li>
          <li>{hasVideo ? "فيديو داخل الدرس" : "بدون فيديو"}</li>
          <li>{hasFiles ? "ملفات داخل الدرس" : "بدون ملفات"}</li>
          <li>
            {hasAssignment
              ? assignmentHasQuestions
                ? "واجب"
                : "واجب بدون أسئلة"
              : "بدون واجب"}
          </li>
          <li>
            {hasExam
              ? examHasQuestions
                ? "اختبار"
                : "اختبار بدون أسئلة"
              : "بدون اختبار"}
          </li>
          <li>{course?.thumbnailUrl ? "غلاف الكورس" : "بدون غلاف"}</li>
          <li>
            {lesson.lockStatus === "LOCKED"
              ? "مقفول حسب القاعدة"
              : "مفتوح للطالب"}
          </li>
        </ul>
      </section>

      <section>
        <h3>ماذا يحدث عند النشر</h3>
        <p>
          زر «نشر الدرس» يستدعي{" "}
          <code>POST /api/v1/teacher/lessons/:id/publish</code>. نشر الدرس يجعل
          الطالب يشوفه في المنهج إذا كان الكورس منشورًا وكان الوصول مسموحًا. نشر
          الكورس منفصل عبر <code>POST /api/v1/teacher/courses/:id/publish</code>{" "}
          ويتحقق الخادم من العنوان والوصف المختصر وصورة الكورس ووجود وحدة ودرس
          منشور.
        </p>
      </section>
    </div>
  );
}
