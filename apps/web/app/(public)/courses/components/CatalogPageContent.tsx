"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLang } from "@/app/components/landing/i18n";
import { api, ApiError, type CatalogTeacherFacet, type EnrollmentItem, type PublicCatalog, type PublicCatalogCourse } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth";
import { catalogCopy } from "../lib/copy";
import { applyCatalogView, clearCatalogFilters, distinctValues, hasActiveFilters, parseCatalogFilters, serializeCatalogFilters, withCatalogFilters, type CatalogFilters } from "../lib/catalog";
import { subjectLabel, subjectMeta } from "../lib/registry";
import { CourseCard } from "./CourseCard";
import type { CardProgress } from "./CourseProgression";
import { CourseShelf } from "./CourseShelf";
import { CourseSkeleton } from "./CourseSkeleton";
import { FilterBar } from "./FilterBar";
import { SubjectRail } from "./SubjectRail";
import { TeacherRail } from "./TeacherRail";
import { ContinueLearning, GuestRuleStrip, type ContinueLearningData } from "./ContinueLearning";

const SEARCH_DEBOUNCE_MS = 250;

export function CatalogPageContent() {
  const { lang } = useLang();
  const { token } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const copy = catalogCopy(lang);

  const filters = useMemo(() => parseCatalogFilters(new URLSearchParams(searchParams.toString())), [searchParams]);
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [queryDraft, setQueryDraft] = useState(filters.q);
  const lastPushedQuery = useRef(filters.q);
  const searchRef = useRef<HTMLInputElement | null>(null);

  /* ---- catalog fetch (public, no personal data in this request) ---- */
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getPublicCatalog()
      .then((data) => { if (!cancelled) { setCatalog(data); setError(null); } })
      .catch((e) => { if (!cancelled) { setError(e instanceof ApiError ? e.message : copy.errorBody); setCatalog(null); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- per-user state is separate; never inside the cached public catalog ---- */
  const [enrolledIds, setEnrolledIds] = useState<Set<string>>(new Set());
  const [progressById, setProgressById] = useState<Record<string, number>>({});
  const [completedById, setCompletedById] = useState<Record<string, boolean>>({});
  const [nextById, setNextById] = useState<Record<string, { title: string | null; state: "open" | "locked" }>>({});
  const [enrollmentCourseById, setEnrollmentCourseById] = useState<Map<string, EnrollmentItem>>(new Map());

  useEffect(() => {
    if (!token) { setEnrolledIds(new Set()); setProgressById({}); setCompletedById({}); setNextById({}); setEnrollmentCourseById(new Map()); return; }
    let cancelled = false;
    api.getMyEnrollments(token).then(async (list) => {
      if (cancelled) return;
      const active = (Array.isArray(list) ? list : []).filter((e) => e.status === "ACTIVE");
      const ids = active.map((e) => e.course.id);
      setEnrolledIds(new Set(ids));
      setEnrollmentCourseById(new Map(active.map((e) => [e.course.id, e])));
      const [progressResults, progressionResults] = await Promise.all([
        Promise.allSettled(ids.map((id) => api.getCourseProgress(token, id))),
        Promise.allSettled(ids.map((id) => api.getStudentProgression(token, id))),
      ]);
      if (cancelled) return;
      const progress: Record<string, number> = {};
      const completed: Record<string, boolean> = {};
      progressResults.forEach((r, i) => { if (r.status === "fulfilled") { progress[ids[i]] = r.value.progressPercent; completed[ids[i]] = r.value.completed; } });
      const next: Record<string, { title: string | null; state: "open" | "locked" }> = {};
      progressionResults.forEach((r, i) => {
        if (r.status !== "fulfilled") return;
        const items = r.value.progression ?? [];
        const open = items.find((it) => it.isUnlocked || it.isAvailable);
        next[ids[i]] = { title: open?.title ?? null, state: open ? "open" : "locked" };
      });
      setProgressById(progress); setCompletedById(completed); setNextById(next);
    }).catch(() => { /* catalog still works without personal state */ });
    return () => { cancelled = true; };
  }, [token, catalog]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- URL is the single source of truth ---- */
  const updateFilters = useCallback((patch: Partial<CatalogFilters>, mode: "push" | "replace" = "push") => {
    const next = withCatalogFilters(filters, patch);
    const qs = serializeCatalogFilters(next);
    const href = qs ? `${pathname}?${qs}` : pathname;
    if (mode === "push") router.push(href, { scroll: false });
    else router.replace(href, { scroll: false });
  }, [filters, pathname, router]);

  /* sync query draft with URL (back/forward, clear) */
  useEffect(() => {
    if (filters.q !== lastPushedQuery.current) { lastPushedQuery.current = filters.q; setQueryDraft(filters.q); }
  }, [filters.q]);

  /* debounce search, replace while typing, cancel stale timers */
  useEffect(() => {
    if (queryDraft === filters.q) return;
    const timer = setTimeout(() => { lastPushedQuery.current = queryDraft; updateFilters({ q: queryDraft }, "replace"); }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [queryDraft, filters.q, updateFilters]);

  /* `/` and Cmd/Ctrl+K focus search */
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault(); searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const courses = catalog?.courses ?? [];
  const visible = useMemo(() => applyCatalogView(courses, filters), [courses, filters]);
  const discover = !hasActiveFilters(filters);

  /* ---- facets derived from the complete, non-paginated public catalog ---- */
  const subjects = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of courses) if (c.subject) counts.set(c.subject, (counts.get(c.subject) ?? 0) + 1);
    return [...counts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  }, [courses]);

  const teachers = useMemo<CatalogTeacherFacet[]>(() => {
    const map = new Map<string, CatalogTeacherFacet>();
    for (const c of courses) {
      if (!c.teacher) continue;
      const cur = map.get(c.teacher.id);
      if (cur) cur.count += 1; else map.set(c.teacher.id, { id: c.teacher.id, name: c.teacher.name, count: 1 });
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [courses]);

  const subjectsByTeacher = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const c of courses) {
      if (!c.teacher || !c.subject) continue;
      const list = map.get(c.teacher.id) ?? [];
      if (!list.includes(subjectLabel(c.subject, lang))) list.push(subjectLabel(c.subject, lang));
      map.set(c.teacher.id, list);
    }
    return map;
  }, [courses, lang]);

  const grades = useMemo(() => distinctValues(courses, (c) => c.grade).map((value) => ({ value, count: courses.filter((x) => x.grade === value).length })), [courses]);
  const terms = useMemo(() => distinctValues(courses, (c) => c.term).map((value) => ({ value, count: courses.filter((x) => x.term === value).length })), [courses]);
  const levels = useMemo(() => distinctValues(courses, (c) => c.level).map((value) => ({ value, count: courses.filter((x) => x.level === value).length })), [courses]);
  const languages = useMemo(() => distinctValues(courses, (c) => c.language).map((value) => ({ value, count: courses.filter((x) => x.language === value).length })), [courses]);
  const priceCounts = useMemo(() => { const free = courses.filter((c) => Number(c.price) <= 0).length; return { free, paid: courses.length - free }; }, [courses]);

  /* ---- enrollment state per card ---- */
  const enrolledById = useMemo(() => {
    const map = new Map<string, CardProgress>();
    for (const id of enrolledIds) {
      map.set(id, { progressPct: progressById[id] ?? 0, completed: completedById[id] ?? false, nextLessonTitle: nextById[id]?.title ?? null, nextLessonState: nextById[id]?.state ?? "locked" });
    }
    return map;
  }, [enrolledIds, progressById, completedById, nextById]);

  /* ---- continue learning ---- */
  const continueData = useMemo<ContinueLearningData | null>(() => {
    if (!token || enrolledIds.size === 0) return null;
    const candidates = [...enrolledIds].map((id) => {
      const enrollment = enrollmentCourseById.get(id);
      const course = courses.find((c) => c.id === id) ?? null;
      return { id, enrollment, course };
    });
    const pick = candidates.find((c) => c.course && !completedById[c.id]) ?? candidates.find((c) => c.course) ?? null;
    if (!pick || !pick.course) return null;
    return {
      course: pick.course,
      courseId: pick.id,
      progressPct: progressById[pick.id] ?? 0,
      completed: completedById[pick.id] ?? false,
      nextLessonTitle: nextById[pick.id]?.title ?? null,
      nextLessonState: nextById[pick.id]?.state ?? "locked",
    };
  }, [token, enrolledIds, enrollmentCourseById, courses, completedById, progressById, nextById]);

  /* ---- discover shelves ---- */
  const freeCourses = useMemo(() => courses.filter((c) => Number(c.price) <= 0), [courses]);
  const bySubject = useMemo(() => {
    const groups = new Map<string, PublicCatalogCourse[]>();
    for (const c of courses) { const key = c.subject ?? "__unclassified"; const list = groups.get(key) ?? []; list.push(c); groups.set(key, list); }
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [courses]);

  const numberLocale = lang === "ar" ? "ar-EG" : "en";

  return (
    <main className="cat-page">
      <header className="cat-header">
        <p className="cat-eyebrow">{copy.eyebrow}</p>
        <h1 className="cat-title">{copy.title}</h1>
        <p className="cat-lead">{copy.lead}</p>
        <label className="cat-search">
          <span className="cat-search-icon" aria-hidden="true">ðŸ”</span>
          <input
            ref={searchRef}
            type="search"
            value={queryDraft}
            onChange={(e) => setQueryDraft(e.target.value)}
            placeholder={copy.searchPlaceholder}
            aria-label={copy.searchPlaceholder}
            maxLength={100}
          />
          <span className="cat-search-kbd" aria-hidden="true">{copy.searchHint}</span>
        </label>
        {!loading && !error && catalog ? (
          <p className="cat-counters">
            <span>{catalog.total.toLocaleString(numberLocale)} {copy.courses}</span>
            <span>{teachers.length.toLocaleString(numberLocale)} {teachers.length === 1 ? copy.teacherOne : copy.teacherMany}</span>
            <span>{subjects.length.toLocaleString(numberLocale)} {subjects.length === 1 ? copy.subjectOne : copy.subjectMany}</span>
          </p>
        ) : null}
      </header>

      {loading ? (
        <section className="cat-controls" aria-label={copy.loading}>
          <div className="cat-grid"><CourseSkeleton count={3} /></div>
        </section>
      ) : error ? (
        <div className="cat-zone-error" role="alert">
          <h2>{copy.errorTitle}</h2><p>{error}</p><p className="cat-muted">{copy.errorBody}</p>
          <button type="button" className="cat-retry" onClick={() => setReloadKey((k) => k + 1)}>{copy.retry}</button>
        </div>
      ) : courses.length === 0 ? (
        <div className="cat-zone-empty"><h2>{copy.emptyTitle}</h2><p>{copy.emptyBody}</p></div>
      ) : (
        <>
          <div className="cat-controls">
            <SubjectRail subjects={subjects} active={filters.subject} total={courses.length} onSelect={(subject) => updateFilters({ subject }, "push")} />
            <FilterBar
              filters={filters}
              options={{ grades, teachers, terms, levels, languages, priceCounts }}
              resultCount={discover ? courses.length : visible.length}
              onChange={updateFilters}
              onClear={() => { setQueryDraft(""); lastPushedQuery.current = ""; const qs = serializeCatalogFilters(clearCatalogFilters()); router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }); }}
            />
          </div>

          {discover ? (
            <section className="cat-discover" aria-label={copy.discoverMode}>
              {token ? (continueData ? <ContinueLearning data={continueData} /> : null) : <GuestRuleStrip />}
              {freeCourses.length > 0 ? (
                <CourseShelf id="start-free" title={copy.startFree} count={freeCourses.length} courses={freeCourses} icon="other" enrolledById={enrolledById} />
              ) : null}
              <div className="cat-shelves">
                <h2 className="cat-section-title">{copy.shelfSubjects}</h2>
                {bySubject.map(([subjectId, list]) => {
                  const meta = subjectMeta(subjectId);
                  return (
                    <CourseShelf
                      key={subjectId}
                      id={`subject-${subjectId}`}
                      title={lang === "ar" ? meta.labelAr : meta.labelEn}
                      count={list.length}
                      courses={list}
                      icon={meta.icon}
                      accent={meta.accent}
                      enrolledById={enrolledById}
                      onSeeAll={() => updateFilters({ subject: subjectId === "__unclassified" ? "" : subjectId }, "push")}
                    />
                  );
                })}
              </div>
              <TeacherRail
                teachers={teachers}
                active={filters.teacher}
                subjectsByTeacher={subjectsByTeacher}
                onSelect={(teacherId) => updateFilters({ teacher: teacherId }, "push")}
              />
            </section>
          ) : (
            <section className="cat-results" aria-label={copy.resultsMode}>
              <p className="cat-results-head" aria-live="polite">
                {visible.length.toLocaleString(numberLocale)} {visible.length === 1 ? copy.courseOne : copy.courses}
                {filters.subject ? ` Â· ${subjectLabel(filters.subject, lang)}` : ""}
              </p>
              {visible.length === 0 ? (
                <div className="cat-zone-empty">
                  <h2>{copy.noResultsTitle}</h2><p>{copy.noResultsBody}</p>
                  <button type="button" className="cat-retry" onClick={() => { setQueryDraft(""); lastPushedQuery.current = ""; router.push(pathname, { scroll: false }); }}>{copy.clearAll}</button>
                </div>
              ) : (
                <div className={`cat-grid${filters.view === "list" ? " cat-grid-list" : ""}`} role="list">
                  {visible.map((course, index) => <div role="listitem" key={course.id}><CourseCard course={course} enrolled={enrolledById.get(course.id) ?? null} eager={index === 0} /></div>)}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}

