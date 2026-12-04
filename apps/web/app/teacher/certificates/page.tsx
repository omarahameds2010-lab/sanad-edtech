"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  ApiError,
  type TeacherCertificate,
  type TeacherCourse,
  type TeacherStudent,
} from "@/app/lib/api";
import {
  CERTIFICATE_SUBJECTS,
  COURSE_LEVELS,
  PERFORMANCE_LEVELS,
  certificateCopy,
  type CertificateSubject,
  type CourseLevel,
  type PerformanceLevel,
} from "@/app/components/certificates/certificate-types";
import styles from "./page.module.css";

const SUBJECT_LABELS = certificateCopy.ar.subjects;
const PERFORMANCE_LABELS = certificateCopy.ar.performance;

const COURSE_STATUS_LABELS: Record<string, string> = {
  PUBLISHED: "منشور",
  DRAFT: "مسودة",
  ARCHIVED: "مؤرشف",
};

function levelLabel(level: CourseLevel): string {
  return level === "X" ? "مستوى إضافي (X)" : `المستوى ${level}`;
}

function formatIssuedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function TeacherCertificatesPage() {
  const { token } = useAuth();

  const [courses, setCourses] = useState<TeacherCourse[] | null>(null);
  const [students, setStudents] = useState<TeacherStudent[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [courseId, setCourseId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [studentName, setStudentName] = useState("");
  const [subject, setSubject] = useState<CertificateSubject>("arabic");
  const [performanceLevel, setPerformanceLevel] =
    useState<PerformanceLevel>("gold");
  const [courseLevel, setCourseLevel] = useState<CourseLevel>("2");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [issued, setIssued] = useState<TeacherCertificate | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    if (!token) return;
    setLoadError(null);
    setCourses(null);
    setStudents(null);
    Promise.all([api.listTeacherCourses(token), api.listStudents(token)])
      .then(([courseRows, studentRows]) => {
        setCourses(courseRows);
        setStudents(studentRows);
      })
      .catch((error) =>
        setLoadError(
          error instanceof ApiError
            ? error.message
            : "تعذر تحميل الكورسات والطلاب.",
        ),
      );
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  // Pick a sensible default course once the list arrives (never overrides a
  // selection the teacher already made).
  useEffect(() => {
    if (!courses || courses.length === 0) return;
    setCourseId((current) => {
      if (current) return current;
      const published = courses.find((course) => course.status === "PUBLISHED");
      return (published ?? courses[0]).id;
    });
  }, [courses]);

  // Selecting a student prefills the editable name field.
  useEffect(() => {
    if (!studentId || !students) return;
    const selected = students.find((student) => student.id === studentId);
    if (selected) setStudentName(selected.name);
  }, [studentId, students]);

  const selectedCourse = useMemo(
    () => courses?.find((course) => course.id === courseId) ?? null,
    [courses, courseId],
  );

  const canSubmit =
    Boolean(token) &&
    Boolean(courseId) &&
    studentName.trim().length > 0 &&
    !submitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !courseId) return;

    const name = studentName.trim();
    if (!name) {
      setSubmitError("اكتب اسم الطالب قبل إصدار الشهادة.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setIssued(null);
    setCopied(false);

    try {
      const result = await api.createTeacherCertificate(token, courseId, {
        studentUserId: studentId || null,
        studentName: name,
        subject,
        performanceLevel,
        courseLevel,
      });
      setIssued(result.certificate);
    } catch (error) {
      setSubmitError(
        error instanceof ApiError
          ? error.message
          : "تعذر إصدار الشهادة. حاول تاني.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function copyCode() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (!token) {
    return (
      <section className="tx-shell">
        <div className="tx-state">
          <h2 className="tx-state-title">سجّل الدخول أولًا</h2>
          <p className="tx-state-body">
            عشان تصدر شهادات لطلابك، محتاج تكون مسجل دخول بحساب مدرس.
          </p>
          <Link className="tx-cta tx-cta-outline" href="/login">
            تسجيل الدخول
          </Link>
        </div>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="tx-shell">
        <div className="tx-state">
          <h2 className="tx-state-title">تعذر تحميل البيانات</h2>
          <p className="tx-state-body">{loadError}</p>
          <button type="button" className="tx-cta" onClick={load}>
            حاول تاني
          </button>
        </div>
      </section>
    );
  }

  if (courses === null || students === null) {
    return (
      <section className="tx-shell" aria-busy="true" aria-live="polite">
        <header className="tx-head">
          <div>
            <span className="tx-eyebrow">
              <span className="tx-eyebrow-dot" aria-hidden />
              إصدار الشهادات
            </span>
            <h1 className="tx-title">الشهادات</h1>
            <p className="tx-sub">بنجهّز كورساتك وقائمة الطلاب…</p>
          </div>
        </header>
        <div className={styles.skeleton} aria-hidden>
          <span className="tx-skeleton-line" />
          <span className="tx-skeleton-line" />
          <span className="tx-skeleton-line" />
        </div>
      </section>
    );
  }

  if (courses.length === 0) {
    return (
      <section className="tx-shell">
        <div className="tx-state">
          <h2 className="tx-state-title">محتاج كورس أولًا</h2>
          <p className="tx-state-body">
            الشهادة بتترتبط بكورس من كورساتك. أنشئ كورس وطلّعه للطلاب، وبعدها
            ارجع هنا لإصدار الشهادات.
          </p>
          <Link className="tx-cta" href="/teacher/courses/new">
            إنشاء كورس جديد
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="tx-shell">
      <header className="tx-head">
        <div className="tx-head-copy">
          <span className="tx-eyebrow">
            <span className="tx-eyebrow-dot" aria-hidden />
            إصدار الشهادات
          </span>
          <h1 className="tx-title">الشهادات</h1>
          <p className="tx-sub">
            أصدر شهادة حقيقية لطالب على كورس من كورساتك. الشهادة بتتحفظ برمز
            فريد، وأي حد يقدر يتحقق منها من صفحة التحقق.
          </p>
        </div>
      </header>

      <div className={styles.layout}>
        <form className={styles.card} onSubmit={handleSubmit} aria-label="نموذج إصدار الشهادة">
          <h2 className={styles.cardTitle}>بيانات الشهادة</h2>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="certificate-course">
              الكورس
            </label>
            <select
              id="certificate-course"
              className={styles.select}
              value={courseId}
              onChange={(event) => setCourseId(event.target.value)}
              required
            >
              {courses.map((course) => (
                <option value={course.id} key={course.id}>
                  {course.title} —{" "}
                  {COURSE_STATUS_LABELS[course.status] ?? course.status}
                </option>
              ))}
            </select>
            {selectedCourse ? (
              <span className={styles.hint}>
                الشهادة هتتربط بكورس «{selectedCourse.title}».
              </span>
            ) : null}
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="certificate-student">
              الطالب
            </label>
            <select
              id="certificate-student"
              className={styles.select}
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
            >
              <option value="">بدون ربط بحساب — اكتب الاسم يدويًا</option>
              {students.map((student) => (
                <option value={student.id} key={student.id}>
                  {student.name}
                  {student.phone ? ` — ${student.phone}` : ""}
                </option>
              ))}
            </select>
            <span className={styles.hint}>
              ربط الشهادة بحساب طالب بيحفظ الاسم الرسمي، لكن الاسم قابل للتعديل
              قبل الإصدار.
            </span>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="certificate-name">
              اسم الطالب على الشهادة
            </label>
            <input
              id="certificate-name"
              className={styles.input}
              type="text"
              value={studentName}
              onChange={(event) => setStudentName(event.target.value)}
              placeholder="مثال: محمد أحمد علي"
              required
            />
          </div>

          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="certificate-subject">
                المجال
              </label>
              <select
                id="certificate-subject"
                className={styles.select}
                value={subject}
                onChange={(event) =>
                  setSubject(event.target.value as CertificateSubject)
                }
              >
                {CERTIFICATE_SUBJECTS.map((value) => (
                  <option value={value} key={value}>
                    {SUBJECT_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="certificate-performance">
                مستوى الأداء
              </label>
              <select
                id="certificate-performance"
                className={styles.select}
                value={performanceLevel}
                onChange={(event) =>
                  setPerformanceLevel(event.target.value as PerformanceLevel)
                }
              >
                {PERFORMANCE_LEVELS.map((value) => (
                  <option value={value} key={value}>
                    {PERFORMANCE_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="certificate-level">
                مستوى الدورة
              </label>
              <select
                id="certificate-level"
                className={styles.select}
                value={courseLevel}
                onChange={(event) =>
                  setCourseLevel(event.target.value as CourseLevel)
                }
              >
                {COURSE_LEVELS.map((value) => (
                  <option value={value} key={value}>
                    {levelLabel(value)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {submitError ? (
            <p className={styles.error} role="alert">
              {submitError}
            </p>
          ) : null}

          <button
            type="submit"
            className="tx-cta"
            disabled={!canSubmit}
            aria-busy={submitting}
          >
            {submitting ? "جارٍ إصدار الشهادة…" : "إصدار الشهادة"}
          </button>
        </form>

        <aside className={styles.side} aria-live="polite">
          {issued ? (
            <div className={styles.result}>
              <span className={styles.resultBadge}>صادرة</span>
              <h2 className={styles.resultTitle}>تم إصدار الشهادة وحفظها</h2>
              <p className={styles.resultBody}>
                الشهادة محفوظة باسم «{issued.studentName}» على كورس{" "}
                {selectedCourse ? `«${selectedCourse.title}»` : "محدد"}.
              </p>

              <div className={styles.codeBlock}>
                <span className={styles.codeLabel}>رمز الشهادة</span>
                <code className={styles.code} dir="ltr">
                  {issued.code}
                </code>
              </div>

              <dl className={styles.meta}>
                <div>
                  <dt>تاريخ الإصدار</dt>
                  <dd>{formatIssuedAt(issued.issuedAt)}</dd>
                </div>
                <div>
                  <dt>الحالة</dt>
                  <dd>{issued.status === "ISSUED" ? "سارية" : issued.status}</dd>
                </div>
              </dl>

              <div className={styles.resultActions}>
                <button
                  type="button"
                  className="tx-cta tx-cta-outline"
                  onClick={copyCode}
                >
                  {copied ? "تم النسخ ✓" : "نسخ الرمز"}
                </button>
                <Link
                  className="tx-cta"
                  href={`/verify/${encodeURIComponent(issued.code)}`}
                >
                  فتح صفحة التحقق
                </Link>
              </div>
            </div>
          ) : (
            <div className={styles.sideNote}>
              <h2 className={styles.sideNoteTitle}>إيه اللي بيحصل بعد الإصدار؟</h2>
              <ul className={styles.sideNoteList}>
                <li>بتتحفظ الشهادة في قاعدة بيانات منصتك برمز فريد.</li>
                <li>الطالب أو أي حد معاه الرمز يقدر يتحقق منها.</li>
                <li>الإلغاء أو التعديل مش متاح من الشاشة دي حاليًا.</li>
              </ul>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
