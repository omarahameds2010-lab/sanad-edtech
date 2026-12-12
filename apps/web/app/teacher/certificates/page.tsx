"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  ApiError,
  type CertificateRecord,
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
  const [issued, setIssued] = useState<CertificateRecord | null>(null);
  const [copied, setCopied] = useState(false);
  const [certificates, setCertificates] = useState<CertificateRecord[] | null>(
    null,
  );
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyFilter, setHistoryFilter] = useState<
    "all" | "active" | "revoked"
  >("all");
  const [historyCourseId, setHistoryCourseId] = useState("all");
  const [historyStudent, setHistoryStudent] = useState("all");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copyFailedCode, setCopyFailedCode] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    setLoadError(null);
    setCourses(null);
    setStudents(null);
    setCertificates(null);
    Promise.all([
      api.listTeacherCourses(token),
      api.listStudents(token),
      api.listTeacherCertificates(token),
    ])
      .then(([courseRows, studentRows, certificateRows]) => {
        setCourses(courseRows);
        setStudents(studentRows);
        setCertificates(certificateRows.certificates);
      })
      .catch((error) =>
        setLoadError(
          error instanceof ApiError
            ? error.message
            : "تعذر تحميل الكورسات والطلاب والشهادات.",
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

  const certificateCounts = useMemo(() => {
    const total = certificates?.length ?? 0;
    const revoked =
      certificates?.filter((certificate) => certificate.status === "REVOKED")
        .length ?? 0;
    return { total, revoked, active: total - revoked };
  }, [certificates]);

  const courseTitleOf = useCallback(
    (certificate: CertificateRecord) =>
      certificate.course?.title ??
      courses?.find((course) => course.id === certificate.courseId)?.title ??
      "كورس غير معروف",
    [courses],
  );

  const historyCourseOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const certificate of certificates ?? []) {
      if (!seen.has(certificate.courseId)) {
        seen.set(certificate.courseId, courseTitleOf(certificate));
      }
    }
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], "ar"));
  }, [certificates, courseTitleOf]);

  const historyStudentOptions = useMemo(() => {
    const names = new Set(
      (certificates ?? []).map((certificate) => certificate.studentName),
    );
    return [...names].sort((a, b) => a.localeCompare(b, "ar"));
  }, [certificates]);

  const filteredCertificates = useMemo(() => {
    if (!certificates) return [];
    const query = historyQuery.trim().toLowerCase();
    return certificates.filter((certificate) => {
      if (historyFilter === "active" && certificate.status === "REVOKED")
        return false;
      if (historyFilter === "revoked" && certificate.status !== "REVOKED")
        return false;
      if (historyCourseId !== "all" && certificate.courseId !== historyCourseId)
        return false;
      if (
        historyStudent !== "all" &&
        certificate.studentName !== historyStudent
      )
        return false;
      if (!query) return true;
      return [
        certificate.studentName,
        certificate.code,
        courseTitleOf(certificate),
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [
    certificates,
    courseTitleOf,
    historyCourseId,
    historyFilter,
    historyQuery,
    historyStudent,
  ]);

  async function copyVerifyLink(code: string) {
    const url = `${window.location.origin}/verify/${encodeURIComponent(code)}`;
    setCopyFailedCode(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      window.setTimeout(
        () => setCopiedCode((current) => (current === code ? null : current)),
        2000,
      );
    } catch {
      setCopiedCode(null);
      setCopyFailedCode(code);
      window.setTimeout(
        () =>
          setCopyFailedCode((current) => (current === code ? null : current)),
        2500,
      );
    }
  }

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
      setCertificates((current) =>
        current ? [result.certificate, ...current] : [result.certificate],
      );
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

  async function handleRevoke(certificateId: string) {
    if (!token) return;
    setRevokingId(certificateId);
    setRevokeError(null);
    try {
      const result = await api.revokeTeacherCertificate(token, certificateId);
      setCertificates((current) =>
        current
          ? current.map((row) =>
              row.id === certificateId ? result.certificate : row,
            )
          : current,
      );
      setIssued((current) =>
        current && current.id === certificateId ? result.certificate : current,
      );
      setConfirmRevokeId(null);
    } catch (error) {
      setRevokeError(
        error instanceof ApiError
          ? error.message
          : "تعذر إلغاء الشهادة. حاول تاني.",
      );
    } finally {
      setRevokingId(null);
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

  if (courses === null || students === null || certificates === null) {
    return (
      <section className="tx-shell" aria-busy="true" aria-live="polite">
        <header className="tx-head">
          <div>
            <span className="tx-eyebrow">
              <span className="tx-eyebrow-dot" aria-hidden />
              إصدار الشهادات
            </span>
            <h1 className="tx-title">الشهادات</h1>
            <p className="tx-sub">بنجهّز كورساتك وقائمة الطلاب والشهادات…</p>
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
        <form
          className={styles.card}
          onSubmit={handleSubmit}
          aria-label="نموذج إصدار الشهادة"
        >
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
                الشهادة هتتربط بكورس «<bdi>{selectedCourse.title}</bdi>».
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
              <span
                className={
                  issued.status === "REVOKED"
                    ? styles.resultBadgeRevoked
                    : styles.resultBadge
                }
              >
                {issued.status === "REVOKED" ? "ملغاة" : "صادرة"}
              </span>
              <h2 className={styles.resultTitle}>تم إصدار الشهادة وحفظها</h2>
              <p className={styles.resultBody}>
                الشهادة محفوظة باسم «<bdi>{issued.studentName}</bdi>» على كورس{" "}
                {selectedCourse ? (
                  <>
                    «<bdi>{selectedCourse.title}</bdi>»
                  </>
                ) : (
                  "محدد"
                )}
                .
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
                  <dd>{issued.status === "REVOKED" ? "ملغاة" : "سارية"}</dd>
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
                {issued.status === "REVOKED" ? null : (
                  <Link
                    className="tx-cta tx-cta-outline"
                    href={`/certificates/${encodeURIComponent(issued.code)}/print`}
                  >
                    طباعة / حفظ PDF
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className={styles.sideNote}>
              <h2 className={styles.sideNoteTitle}>
                إيه اللي بيحصل بعد الإصدار؟
              </h2>
              <ul className={styles.sideNoteList}>
                <li>بتتحفظ الشهادة في قاعدة بيانات منصتك برمز فريد.</li>
                <li>الطالب أو أي حد معاه الرمز يقدر يتحقق منها.</li>
                <li>
                  لو احتجت، تقدر تلغي الشهادة من قائمة «آخر الشهادات» تحت.
                </li>
              </ul>
            </div>
          )}
        </aside>
      </div>

      <section className={styles.history} aria-label="آخر الشهادات">
        <div className={styles.historyHead}>
          <h2 className={styles.cardTitle}>آخر الشهادات الصادرة</h2>
          <span className={styles.historyCount}>
            {certificateCounts.total} شهادة · {certificateCounts.active} سارية ·{" "}
            {certificateCounts.revoked} ملغاة
          </span>
        </div>

        {revokeError ? (
          <p className={styles.error} role="alert">
            {revokeError}
          </p>
        ) : null}

        {certificates.length === 0 ? (
          <p className={styles.hint}>
            لسه مفيش شهادات صادرة من المساحة دي. أول شهادة هتظهر هنا بعد
            الإصدار.
          </p>
        ) : (
          <>
            <div className={styles.historyTools}>
              <input
                className={`${styles.input} ${styles.historySearch}`}
                type="search"
                value={historyQuery}
                onChange={(event) => setHistoryQuery(event.target.value)}
                placeholder="ابحث بالاسم أو رمز الشهادة أو الكورس"
                aria-label="البحث في الشهادات"
                dir="auto"
                maxLength={100}
              />
              {(
                [
                  ["all", "الكل"],
                  ["active", "سارية"],
                  ["revoked", "ملغاة"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={styles.filterPill}
                  data-active={historyFilter === value}
                  aria-pressed={historyFilter === value}
                  onClick={() => setHistoryFilter(value)}
                >
                  {label}
                </button>
              ))}
              <select
                className={`${styles.select} ${styles.historySelect}`}
                value={historyCourseId}
                onChange={(event) => setHistoryCourseId(event.target.value)}
                aria-label="فلترة بالكورس"
              >
                <option value="all">كل الكورسات</option>
                {historyCourseOptions.map(([id, title]) => (
                  <option value={id} key={id}>
                    {title}
                  </option>
                ))}
              </select>
              <select
                className={`${styles.select} ${styles.historySelect}`}
                value={historyStudent}
                onChange={(event) => setHistoryStudent(event.target.value)}
                aria-label="فلترة بالطالب"
              >
                <option value="all">كل الطلاب</option>
                {historyStudentOptions.map((name) => (
                  <option value={name} key={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {filteredCertificates.length === 0 ? (
              <p className={styles.hint}>مفيش شهادات مطابقة للبحث أو الفلتر.</p>
            ) : (
              <ul className={styles.historyList}>
                {filteredCertificates.map((certificate) => {
                  const revoked = certificate.status === "REVOKED";
                  const courseTitle =
                    certificate.course?.title ??
                    courses.find((course) => course.id === certificate.courseId)
                      ?.title;

                  return (
                    <li key={certificate.id} className={styles.historyRow}>
                      <div className={styles.historyMain}>
                        <span className={styles.historyName}>
                          <bdi>{certificate.studentName}</bdi>
                        </span>
                        <span className={styles.historyMeta}>
                          {courseTitle ? (
                            <>
                              <bdi>{courseTitle}</bdi> —{" "}
                            </>
                          ) : (
                            ""
                          )}
                          <code dir="ltr">{certificate.code}</code>
                          {" — "}
                          {formatIssuedAt(certificate.issuedAt)}
                        </span>
                      </div>

                      <span
                        className={
                          revoked ? styles.badgeRevoked : styles.badgeIssued
                        }
                      >
                        {revoked ? "ملغاة" : "سارية"}
                      </span>

                      <div className={styles.historyActions}>
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          onClick={() => void copyVerifyLink(certificate.code)}
                          aria-live="polite"
                        >
                          {copiedCode === certificate.code
                            ? "تم النسخ ✓"
                            : copyFailedCode === certificate.code
                              ? "تعذر النسخ"
                              : "نسخ رابط التحقق"}
                        </button>
                        <Link
                          className={styles.rowLink}
                          href={`/verify/${encodeURIComponent(certificate.code)}`}
                        >
                          تحقق
                        </Link>

                        {revoked ? null : (
                          <Link
                            className={styles.rowLink}
                            href={`/certificates/${encodeURIComponent(
                              certificate.code,
                            )}/print`}
                          >
                            طباعة
                          </Link>
                        )}

                        {revoked ? null : confirmRevokeId === certificate.id ? (
                          <>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              onClick={() => handleRevoke(certificate.id)}
                              disabled={revokingId === certificate.id}
                            >
                              {revokingId === certificate.id
                                ? "جارٍ الإلغاء…"
                                : "تأكيد الإلغاء"}
                            </button>
                            <button
                              type="button"
                              className={styles.ghostBtn}
                              onClick={() => setConfirmRevokeId(null)}
                              disabled={revokingId === certificate.id}
                            >
                              تراجع
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className={styles.ghostBtn}
                            onClick={() => setConfirmRevokeId(certificate.id)}
                          >
                            إلغاء الشهادة
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>
    </section>
  );
}
