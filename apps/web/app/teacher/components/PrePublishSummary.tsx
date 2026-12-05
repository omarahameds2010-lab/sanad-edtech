"use client";

import "./pre-publish-summary.css";
import type { TeacherCourse, TeacherLessonDetail } from "@/app/lib/api";
import { LESSON_TYPE_LABELS } from "@/app/lib/teacher-content";

interface PrePublishSummaryProps {
  course: TeacherCourse | null;
  lesson: TeacherLessonDetail | null;
  hasVideo: boolean;
  hasFiles: boolean;
  hasSection: boolean;
  lessonTitle: string;
  lessonDescription: string;
}

export default function PrePublishSummary({
  course,
  lesson,
  hasVideo,
  hasFiles,
  hasSection,
  lessonTitle,
  lessonDescription,
}: PrePublishSummaryProps) {
  if (!lesson) return null;

  const hasAssignment = Boolean(lesson.assignment);
  const hasExam = Boolean(lesson.exam);
  const isPublished = lesson.status === "PUBLISHED";

  const done = [
    lessonTitle.trim() ? "عنوان الدرس" : null,
    lessonDescription.trim() ? "وصف الدرس" : null,
    lesson.type === "VIDEO" && hasVideo ? "فيديو" : null,
    hasFiles ? "ملفات" : null,
    hasAssignment ? "واجب" : null,
    hasExam ? "اختبار" : null,
    isPublished ? "الدرس منشور" : null,
    course?.thumbnailUrl ? "غلاف الكورس" : null,
  ].filter(Boolean) as string[];

  const missing = [
    lessonTitle.trim() ? null : "عنوان الدرس",
    lessonDescription.trim()
      ? null
      : "وصف الدرس (اختياري للدرس، لكن يحسن الفهم)",
    lesson.type === "VIDEO" && !hasVideo
      ? "فيديو (اختياري عند نشر الدرس، لكن الطالب ما يشوفش فيديو)"
      : null,
    !hasFiles ? "ملفات (اختياري)" : null,
    !hasAssignment && lesson.type === "ASSIGNMENT" ? "بيانات الواجب" : null,
    !hasExam && lesson.type === "EXAM" ? "الامتحان وأسئلته" : null,
    isPublished ? null : "نشر الدرس",
  ].filter(Boolean) as string[];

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
            {missing.map((x) => (
              <li key={x}>{x}</li>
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
          <li>{hasAssignment ? "واجب" : "بدون واجب"}</li>
          <li>{hasExam ? "اختبار" : "بدون اختبار"}</li>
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
