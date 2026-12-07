"use client";

import { useState } from "react";
import "./pre-publish-summary.css";
import type { TeacherCourse, TeacherLessonDetail } from "@/app/lib/api";
import { LESSON_TYPE_LABELS } from "@/app/lib/teacher-content";

interface MissingItem {
  label: string;
  step?: number;
  optional?: boolean;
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
  const [videoThumbFailed, setVideoThumbFailed] = useState(false);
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
          optional: true,
        },
    lesson.type === "VIDEO" && !hasVideo
      ? {
          label: "فيديو الدرس (اختياري) — يمكنك إضافته لاحقًا من صفحة الدرس",
          step: 0,
          optional: true,
        }
      : null,
    !hasFiles ? { label: "ملفات (اختياري)", optional: true } : null,
    lesson.type === "ASSIGNMENT" && !hasReadyAssignment
      ? { label: "الواجب ما فيهوش أسئلة", step: 2 }
      : null,
    lesson.type === "EXAM" && !hasReadyExam
      ? { label: "الاختبار ما فيهوش أسئلة", step: 3 }
      : null,
    isPublished ? null : { label: "نشر الدرس", step: 4 },
  ].filter((item) => item !== null) as MissingItem[];

  const coursePublishMissing = [
    course?.title?.trim() ? null : "عنوان الكورس",
    course?.shortDescription?.trim() ? null : "وصف الكورس المختصر",
    course?.thumbnailUrl ? null : "غلاف الكورس",
    hasSection ? null : "وحدة واحدة على الأقل",
    isPublished ? null : "درس منشور واحد على الأقل",
  ].filter(Boolean) as string[];

  const blockingMissing = missing.filter(
    (item) => !item.optional && item.step !== undefined && item.step < 4,
  );
  const readyForPublish = blockingMissing.length === 0;
  const videoThumb =
    lesson.videoId && !videoThumbFailed
      ? `https://i.ytimg.com/vi/${lesson.videoId}/hqdefault.jpg`
      : null;
  const previewCover = videoThumb ?? course?.thumbnailUrl ?? null;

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
        ) : null}
        {readyForPublish ? (
          <p className="lp-summary-ready" role="status">
            جاهز للنشر
          </p>
        ) : null}
        {!isPublished ? (
          <p className="lp-summary-last">الخطوة الأخيرة: اضغط «نشر الدرس».</p>
        ) : null}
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
          <li>
            عنوان الدرس: <bdi>{lessonTitle || "—"}</bdi>
          </li>
          <li>نوع الدرس: {LESSON_TYPE_LABELS[lesson.type] ?? lesson.type}</li>
          <li>
            الوصف: <bdi>{lessonDescription || "لا يوجد"}</bdi>
          </li>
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

        <div className="lp-lesson-card-preview-wrap">
          <p className="lp-summary-sub">شكل بطاقة الدرس</p>
          <p className="lp-summary-preview-note">
            معاينة لبطاقة الدرس من بياناته الحقيقية — ليست معاينة لشاشة الطالب.
          </p>
          <article className="lp-lesson-card-preview">
            {previewCover ? (
              <img
                src={previewCover}
                alt=""
                aria-hidden="true"
                onError={() => setVideoThumbFailed(true)}
              />
            ) : (
              <span className="lp-lesson-card-cover-empty" aria-hidden="true">
                ع
              </span>
            )}
            <div>
              <span className="pub-chip">
                {LESSON_TYPE_LABELS[lesson.type] ?? lesson.type}
              </span>
              <h4>
                <bdi>{lessonTitle || "بدون عنوان"}</bdi>
              </h4>
              <p>
                <bdi>{lessonDescription || "بدون وصف"}</bdi>
              </p>
              <span className="lp-lesson-card-status">
                {isPublished ? "منشور" : "مسودة"}
              </span>
            </div>
          </article>
        </div>
      </section>

      <section>
        <h3>ماذا يحدث عند النشر</h3>
        <p>
          عند الضغط على «نشر الدرس» يصبح الدرس ظاهرًا للطلاب داخل منهج الكورس،
          بشرط أن يكون الكورس منشورًا وأن يكون وصول الطالب مسموحًا.
        </p>
        <p>
          نشر الكورس نفسه خطوة منفصلة من إعدادات الكورس. يتأكد النظام قبلها من
          وجود عنوان ووصف مختصر وغلاف للكورس، ومن وجود وحدة ودرس منشور واحد على
          الأقل.
        </p>
      </section>
    </div>
  );
}
