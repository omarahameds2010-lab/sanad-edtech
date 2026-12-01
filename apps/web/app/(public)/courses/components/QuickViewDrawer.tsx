"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/app/components/landing/i18n";
import { useAuth } from "@/app/lib/auth";
import { api, ApiError, type CourseStructure, type StructureLesson } from "@/app/lib/api";
import { durationLabel, priceLabel } from "@/app/lib/format";
import { catalogCopy } from "../lib/copy";
import { gradeLabel, levelLabel, subjectLabel, subjectMeta, termLabel } from "../lib/registry";
import { CourseCover } from "./CourseCover";
import { SubjectGlyph } from "./SubjectGlyph";

const LESSON_TYPE_LABELS: Record<string, { ar: string; en: string }> = {
  VIDEO: { ar: "فيديو", en: "Video" },
  PDF: { ar: "PDF", en: "PDF" },
  RESOURCE: { ar: "مصدر", en: "Resource" },
  LIVE: { ar: "مباشر", en: "Live" },
  QUIZ: { ar: "كويز", en: "Quiz" },
  EXAM: { ar: "امتحان", en: "Exam" },
  ASSIGNMENT: { ar: "واجب", en: "Assignment" },
};

function lessonTypeLabel(type: string, lang: "ar" | "en"): string {
  const meta = LESSON_TYPE_LABELS[type];
  return meta ? (lang === "ar" ? meta.ar : meta.en) : type;
}

export function QuickViewDrawer({ slug }: { slug: string }) {
  const { lang } = useLang();
  const { token } = useAuth();
  const router = useRouter();
  const copy = catalogCopy(lang);
  const [data, setData] = useState<CourseStructure | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enrolled, setEnrolled] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push("/courses");
  }, [router]);

  /* fetch public structure; only what the server returns */
  useEffect(() => {
    let cancelled = false;
    setData(null); setError(null);
    api.getCourseStructureBySlug(slug)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError ? e.message : copy.detailError); });
    return () => { cancelled = true; };
  }, [slug, copy.detailError]);

  /* separate per-user enrollment check */
  useEffect(() => {
    if (!token || !data) return;
    let cancelled = false;
    api.getMyEnrollments(token).then((list) => {
      if (!cancelled) setEnrolled(Array.isArray(list) && list.some((e) => e.course?.id === data.course.id && e.status === "ACTIVE"));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [token, data]);

  /* focus management + scroll lock + trap + Esc */
  useEffect(() => {
    const drawer = drawerRef.current;
    if (!drawer) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusables = () => Array.from(drawer.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);
    focusables()[0]?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0]; const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [close]);

  async function handleCta() {
    if (!data) return;
    const course = data.course;
    if (enrolled) { router.push(`/student/courses/${course.id}`); return; }
    if (!token) { router.push("/login"); return; }
    const price = Number(course.price);
    if (Number.isFinite(price) && price > 0) { router.push(`/checkout/${course.slug}`); return; }
    setEnrolling(true); setToast(null);
    try {
      await api.enrollCourse(token, course.id);
      setEnrolled(true); setToast(copy.enrollSuccess);
      router.push(`/student/courses/${course.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) { setEnrolled(true); setToast(copy.alreadyEnrolledToast); }
      else if (e instanceof ApiError && e.status === 402) router.push(`/checkout/${course.slug}`);
      else setToast(e instanceof ApiError ? e.message : copy.enrollError);
    } finally { setEnrolling(false); }
  }

  const course = data?.course;
  const priceNum = course ? Number(course.price) : 0;
  const isFree = !Number.isFinite(priceNum) || priceNum <= 0;
  const priceText = course ? (isFree ? copy.free : priceLabel(course.price, course.currency, lang) ?? "") : "";
  const subject = subjectMeta(course?.subject ?? null);
  const subjectName = subjectLabel(course?.subject ?? null, lang);
  const lessons = data?.sections.flatMap((s) => s.lessons) ?? [];
  const hasAssignment = lessons.some((l) => l.type === "ASSIGNMENT");
  const hasExam = lessons.some((l) => l.type === "EXAM" || l.type === "QUIZ");
  const titleId = `cat-drawer-title-${slug}`;

  return (
    <div className="cat-drawer-root" role="presentation">
      <div className="cat-drawer-backdrop" aria-hidden="true" onClick={close} />
      <aside
        ref={drawerRef}
        className="cat-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={!data && !error}
      >
        <div className="cat-drawer-head">
          <div><span className="cat-eyebrow">{copy.quickViewTitle}</span><h2 id={titleId}>{course?.title ?? copy.quickViewTitle}</h2></div>
          <button type="button" data-close className="cat-drawer-close" onClick={close} aria-label={copy.close}>×</button>
        </div>

        {error ? (
          <div className="cat-zone-error"><p>{error}</p><button type="button" className="cat-retry" onClick={close}>{copy.backToCatalog}</button></div>
        ) : !data || !course ? (
          <div className="cat-drawer-loading" aria-busy="true"><p>{copy.loadingDetail}</p></div>
        ) : (
          <div className="cat-drawer-body">
            <CourseCover subject={subject} numeral={gradeNumeralFor(course.grade, lang)} gradeLabel={gradeLabel(course.grade, lang)} levelLabel={levelLabel(course.level, lang)} lang={lang} thumbnailUrl={course.thumbnailUrl} title={course.title} />
            <div className="cat-drawer-tags">
              <span className="cat-subject-pill"><SubjectGlyph icon={subject.icon} size={14} />{subjectName}</span>
              {course.grade ? <span className="cat-grade-chip">{gradeLabel(course.grade, lang) ?? course.grade}</span> : null}
              {course.term ? <span className="cat-grade-chip">{termLabel(course.term, lang) ?? course.term}</span> : null}
            </div>
            {course.shortDescription ? <p className="cat-drawer-desc">{course.shortDescription}</p> : null}
            <dl className="cat-drawer-meta">
              <div><dt>{copy.courseTeacher}</dt><dd>{course.teacher?.name ?? copy.noTeacher}</dd></div>
              <div><dt>{copy.coursePrice}</dt><dd>{priceText}</dd></div>
              <div><dt>{copy.lessonsCount}</dt><dd>{lessons.length.toLocaleString(lang === "ar" ? "ar-EG" : "en")}</dd></div>
            </dl>

            {hasAssignment && hasExam ? <ol className="cat-rule-steps"><li>{copy.ruleAssignment} → {copy.ruleExam}</li><li>{copy.ruleExam} → {copy.ruleNext}</li></ol> : null}

            <section className="cat-outline" aria-labelledby={`${titleId}-outline`}>
              <h3 id={`${titleId}-outline`}>{copy.lessonOutline}</h3>
              {lessons.length === 0 ? <p>{copy.noLessons}</p> : (
                <div className="cat-outline-sections">
                  {data?.sections.map((section) => (
                    <div key={section.id} className="cat-outline-section">
                      <h4>{section.title}</h4>
                      <ol>
                        {section.lessons.map((lesson: StructureLesson) => {
                          const locked = lesson.lockStatus === "LOCKED";
                          return (
                            <li key={lesson.id} className={locked ? "is-locked" : ""}>
                              <span className="cat-outline-type">{lessonTypeLabel(lesson.type, lang)}</span>
                              <span className="cat-outline-title">{lesson.title}</span>
                              <span className="cat-outline-meta">
                                {lesson.duration && lesson.duration > 0 ? durationLabel(lesson.duration, lang) : ""}
                                {lesson.isFree ? ` · ${copy.freePreview}` : ""}
                                {locked ? ` · ${copy.locked}` : ""}
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="cat-drawer-actions">
              <button type="button" className="cat-apply" onClick={handleCta} disabled={enrolling}>
                {enrolled ? copy.continueCourse : !token ? copy.loginToEnroll : enrolling ? copy.enrolling : isFree ? copy.enrollFree : copy.paidCta}
              </button>
              <Link className="cat-clear-all" href={`/courses/${course.slug}`}>{copy.fullPage}</Link>
            </div>
            {toast ? <p className="cat-drawer-toast" role="status">{toast}</p> : null}
            {enrolled ? <p className="cat-drawer-toast" role="status">{copy.alreadyEnrolled}</p> : null}
          </div>
        )}
      </aside>
    </div>
  );
}

function gradeNumeralFor(grade: string | null | undefined, lang: "ar" | "en"): string {
  if (!grade) return "ع";
  const g = grade.trim();
  const map: Record<string, string> = { "prep-1": "١", "prep-2": "٢", "prep-3": "٣", "الأول الإعدادي": "١", "الثاني الإعدادي": "٢", "الثالث الإعدادي": "٣", "أولى ثانوي": "١", "تانية بكالوريا": "٢", "sec-1": "١", "bac-2": "٢" };
  const n = map[g] ?? "ع";
  if (lang === "en") return n.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
  return n;
}
