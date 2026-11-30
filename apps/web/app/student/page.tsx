"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/lib/auth";
import { useLang } from "@/app/components/landing/i18n";
import { studentDict } from "./i18n";
import {
  api,
  type AssignmentListItem,
  type CourseProgressSummary,
  type AssignmentSubmissionSummary,
  type EnrollmentItem,
  type ExamListItem,
  type ProgressionItem,
  type PublicCourseCard,
  type StudentAttemptSummary,
} from "@/app/lib/api";
import {
  buildActivityEvents,
  buildAgenda,
  bucketEventsByDay,
  computeBadges,
  computeCourseProgress,
  countOpenContent,
  enrolledCoursesLabel,
  findResumeTarget,
  firstNameOf,
  latestFeedback,
  overallPercent,
  streakDays,
  type CourseFeed,
} from "@/app/lib/dashboard";
import {
  AgendaTimeline,
  BadgeShelf,
  ChainSimulator,
  DashboardSkeleton,
  EmptyCourses,
  FeedbackCard,
  PassportCard,
  ResumeCard,
  SignalChart,
  StatStrip,
} from "./components/command-center/widgets";
import ProgressRing from "./components/command-center/ProgressRing";
import SiteFooter from "@/app/components/landing/SiteFooter";

interface DashData {
  enrollments: EnrollmentItem[];
  exams: ExamListItem[];
  assignments: AssignmentListItem[];
  publicCourses: PublicCourseCard[];
  progressionByCourse: Record<string, ProgressionItem[]>;
  progressByCourse: Record<string, CourseProgressSummary>;
  attemptsByExam: Record<string, StudentAttemptSummary[]>;
  submissionsByAssignment: Record<string, AssignmentSubmissionSummary[]>;
}

export default function StudentDashboard() {
  const { token, userName, ready } = useAuth();
  const { lang } = useLang();
  const copy = studentDict[lang];
  const [data, setData] = useState<DashData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState(false);

  // Focus mode is toggled from the dock; the event keeps both in sync.
  useEffect(() => {
    function onFocus(e: Event) {
      setFocus(Boolean((e as CustomEvent).detail));
    }
    window.addEventListener("sanad:focus", onFocus);
    return () => window.removeEventListener("sanad:focus", onFocus);
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const [enr, asg, exm, publics] = await Promise.all([
          api.getMyEnrollments(token),
          api.listAssignments(token).then((r) => r.assignments),
          api.listExams(token).then((r) => r.exams),
          api.listPublicCourses().catch(() => [] as PublicCourseCard[]),
        ]);
        const progSettled = await Promise.allSettled(
          enr.map((e) => api.getStudentProgression(token, e.course.id)),
        );
        const progressSettled = await Promise.allSettled(
          enr.map((e) => api.getCourseProgress(token, e.course.id)),
        );
        const attemptsSettled = await Promise.allSettled(
          exm.map((e) => api.getMyAttempts(token, e.id)),
        );
        const subsSettled = await Promise.allSettled(
          asg.map((a) => api.getMySubmissions(token, a.id)),
        );
        if (cancelled) return;

        const progressionByCourse: Record<string, ProgressionItem[]> = {};
        progSettled.forEach((s, i) => {
          const enrollment = enr[i];
          if (s.status === "fulfilled" && enrollment) {
            progressionByCourse[enrollment.course.id] = s.value.progression;
          }
        });
        const progressByCourse: Record<string, CourseProgressSummary> = {};
        progressSettled.forEach((s, i) => {
          const enrollment = enr[i];
          if (s.status === "fulfilled" && enrollment) {
            progressByCourse[enrollment.course.id] = s.value;
          }
        });
        const attemptsByExam: Record<string, StudentAttemptSummary[]> = {};
        attemptsSettled.forEach((s, i) => {
          const exam = exm[i];
          if (s.status === "fulfilled" && exam) {
            attemptsByExam[exam.id] = s.value;
          }
        });
        const submissionsByAssignment: Record<
          string,
          AssignmentSubmissionSummary[]
        > = {};
        subsSettled.forEach((s, i) => {
          const assignment = asg[i];
          if (s.status === "fulfilled" && assignment) {
            submissionsByAssignment[assignment.id] = s.value;
          }
        });

        setData({
          enrollments: enr,
          exams: exm,
          assignments: asg,
          publicCourses: publics,
          progressionByCourse,
          progressByCourse,
          attemptsByExam,
          submissionsByAssignment,
        });
      } catch {
        if (!cancelled) {
          setError("load");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const derived = useMemo(() => {
    if (!data) return null;
    const {
      enrollments,
      exams,
      assignments,
      publicCourses,
      progressionByCourse,
      progressByCourse,
      attemptsByExam,
      submissionsByAssignment,
    } = data;

    const courses: CourseFeed[] = enrollments.map((e) => ({
      courseId: e.course.id,
      courseTitle: e.course.title,
      items: progressionByCourse[e.course.id] ?? [],
    }));
    const percents = courses.map((c) => computeCourseProgress(c.items).percent);
    const overall = overallPercent(percents);
    const openContent = courses.reduce(
      (sum, c) => sum + countOpenContent(c.items),
      0,
    );

    // Server-derived lesson completion for `ProgressRing`; never infer
    // completion from `lockStatus`, which only describes access.
    const progressByCourseRows = courses.map((c) => {
      const serverProgress = progressByCourse[c.courseId];
      const total = Math.max(0, serverProgress?.totalLessons ?? c.items.length);
      const completed = Math.max(
        0,
        Math.min(total, serverProgress?.completedLessons ?? 0),
      );
      const openNotCompletedRaw = c.items.filter(
        (i) => i.lockStatus !== "LOCKED",
      ).length;
      const openNotCompleted = Math.max(
        0,
        Math.min(openNotCompletedRaw - completed, total - completed),
      );
      return {
        total,
        completed,
        openNotCompleted,
        locked: Math.max(0, total - completed - openNotCompleted),
      };
    });
    const progressTotal = progressByCourseRows.reduce(
      (sum, row) => sum + row.total,
      0,
    );
    const progressCompleted = progressByCourseRows.reduce(
      (sum, row) => sum + row.completed,
      0,
    );
    const progressOpenNotCompleted = progressByCourseRows.reduce(
      (sum, row) => sum + row.openNotCompleted,
      0,
    );

    const submissionsCount =
      Object.values(attemptsByExam).reduce((n, rows) => n + rows.length, 0) +
      Object.values(submissionsByAssignment).reduce(
        (n, rows) => n + rows.length,
        0,
      );

    const events = buildActivityEvents({
      courses,
      enrollments: enrollments.map((e) => ({
        startsAt: e.startsAt,
        label: e.course.title,
      })),
      attempts: exams.flatMap((ex) =>
        (attemptsByExam[ex.id] ?? []).map((a) => ({
          submittedAt: a.submittedAt,
          label: ex.title,
        })),
      ),
      submissions: assignments.flatMap((as) =>
        (submissionsByAssignment[as.id] ?? []).map((s) => ({
          submittedAt: s.submittedAt,
          label: as.title,
        })),
      ),
    });
    const now = new Date();
    const dayBuckets = bucketEventsByDay(events, now, 7);
    const streak = streakDays(events, now);

    const grants = courses.flatMap((c) =>
      c.items
        .map((i) => i.unlockInfo?.unlockedAt)
        .filter((at): at is string => Boolean(at))
        .map((at) => ({ at })),
    );
    const badges = computeBadges(
      {
        attempts: exams.flatMap((ex) =>
          (attemptsByExam[ex.id] ?? []).map((a) => ({
            submittedAt: a.submittedAt,
            passed: a.passed,
          })),
        ),
        submissions: assignments.flatMap((as) =>
          (submissionsByAssignment[as.id] ?? []).map((s) => ({
            submittedAt: s.submittedAt,
          })),
        ),
        grants,
        streak,
      },
      lang,
    );

    const resume = findResumeTarget(courses);

    const courseTitleByLessonId: Record<string, string> = {};
    const courseIdByLessonId: Record<string, string> = {};
    for (const c of courses)
      for (const i of c.items) {
        courseTitleByLessonId[i.id] = c.courseTitle;
        courseIdByLessonId[i.id] = c.courseId;
      }

    const agenda = buildAgenda(
      {
        exams,
        assignments,
        attemptsByExam,
        submissionsByAssignment,
        courseTitleByLessonId,
      },
      lang,
    );

    const feedback = latestFeedback(assignments, submissionsByAssignment);
    let feedbackTeacher: string | null = null;
    let feedbackCourse: string | null = null;
    if (feedback) {
      const courseId = courseIdByLessonId[feedback.lessonId];
      if (courseId) {
        feedbackTeacher =
          publicCourses.find((p) => p.id === courseId)?.teacher?.name ?? null;
        feedbackCourse =
          enrollments.find((e) => e.course.id === courseId)?.course.title ??
          null;
      }
    }

    const courseRows = enrollments.map((e) => {
      const items = progressionByCourse[e.course.id];
      return {
        courseId: e.course.id,
        title: e.course.title,
        href: `/student/courses/${e.course.id}`,
        percent: items ? computeCourseProgress(items).percent : null,
      };
    });

    return {
      overall,
      openContent,
      progressTotal,
      progressCompleted,
      progressOpenNotCompleted,
      submissionsCount,
      dayBuckets,
      badges,
      resume,
      agenda,
      feedback,
      feedbackTeacher,
      feedbackCourse,
      courseRows,
    };
  }, [data, lang]);

  if (!ready) {
    return (
      <div className="cc-root">
        <DashboardSkeleton />
      </div>
    );
  }

  if (!token) {
    return (
      <div className="card">
        <p>
          {copy.dashboard.loginPrompt}{" "}
          <Link href="/login">{copy.dashboard.loginLink}</Link>
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card">
        <p style={{ color: "#ef4444" }}>{copy.dashboard.loadError}</p>
      </div>
    );
  }

  if (!data || !derived) {
    return (
      <div className="cc-root">
        <div className="cc-ambient" aria-hidden="true">
          <span className="cc-orb cc-orb--a" />
          <span className="cc-orb cc-orb--b" />
        </div>
        <DashboardSkeleton />
      </div>
    );
  }

  const hasCourses = data.enrollments.length > 0;
  const heroCtaHref = derived.resume
    ? `/student/lessons/${derived.resume.lessonId}`
    : "/student/courses";

  return (
    <div className="cc-root">
      <div className="cc-ambient" aria-hidden="true">
        <span className="cc-orb cc-orb--a" />
        <span className="cc-orb cc-orb--b" />
      </div>
      <div className={`cc-bento${focus ? " cc-bento--focus" : ""}`}>
        <section className="cc-card cc-hero cc-keep">
          <div className="cc-hero-inner">
            <span className="cc-eyebrow">{copy.dashboard.eyebrow}</span>
            <h1 className="cc-hero-title">
              {copy.dashboard.greeting(
                firstNameOf(userName, copy.dashboard.friend),
              )}
            </h1>
            <p className="cc-hero-sub">
              {hasCourses
                ? copy.dashboard.enrolled(
                    enrolledCoursesLabel(data.enrollments.length, lang),
                  )
                : copy.dashboard.noCourses}
            </p>
            <Link
              href={hasCourses ? heroCtaHref : "/courses"}
              className="cc-cta cc-cta--glow"
            >
              {hasCourses
                ? copy.dashboard.continueLearning
                : copy.dashboard.browseCourses}
            </Link>
          </div>
        </section>

        {hasCourses ? (
          <>
            <ProgressRing
              className="cc-card cc-orbit"
              completed={derived.progressCompleted}
              open={derived.progressOpenNotCompleted}
              total={derived.progressTotal}
              locale={lang}
            />

            <section className="cc-card cc-stats">
              <StatStrip
                stats={[
                  { label: copy.dashboard.statCourses, value: data.enrollments.length },
                  { label: copy.dashboard.statOpen, value: derived.openContent },
                  { label: copy.dashboard.statSubmissions, value: derived.submissionsCount },
                ]}
              />
            </section>

            <section className="cc-card cc-resume cc-keep">
              <ResumeCard target={derived.resume} />
            </section>

            <section className="cc-card cc-agenda">
              <div className="cc-agenda-head">
                <h2 className="cc-card-title">{copy.dashboard.agendaTitle}</h2>
                <div className="cc-agenda-actions">
                  <Link href="/student/assignments" className="cc-ghost-btn">
                    {copy.dashboard.assignments}
                  </Link>
                  <Link href="/student/exams" className="cc-ghost-btn">
                    {copy.dashboard.exams}
                  </Link>
                </div>
              </div>
              <AgendaTimeline items={derived.agenda} />
            </section>

            <section className="cc-card cc-chart">
              <div className="cc-chart-head">
                <h2 className="cc-card-title">{copy.dashboard.chartTitle}</h2>
                <span className="cc-chart-sub">{copy.dashboard.chartSub}</span>
              </div>
              <SignalChart buckets={derived.dayBuckets} />
            </section>

            <section className="cc-card cc-passports">
              <h2 className="cc-card-title">{copy.dashboard.passportsTitle}</h2>
              <div className="cc-passport-list">
                {derived.courseRows.map((r) => (
                  <PassportCard
                    key={r.courseId}
                    title={r.title}
                    href={r.href}
                    percent={r.percent}
                  />
                ))}
              </div>
            </section>

            <section className="cc-card cc-badges">
              <h2 className="cc-card-title">{copy.dashboard.badgesTitle}</h2>
              <BadgeShelf badges={derived.badges} />
            </section>

            {derived.feedback && (
              <section className="cc-card cc-feedback">
                <FeedbackCard
                  entry={derived.feedback}
                  teacherName={derived.feedbackTeacher}
                  courseTitle={derived.feedbackCourse}
                />
              </section>
            )}

            <section className="cc-card cc-chain">
              <h2 className="cc-card-title">{copy.dashboard.chainTitle}</h2>
              <ChainSimulator />
            </section>
          </>
        ) : (
          <section className="cc-card cc-empty">
            <EmptyCourses />
          </section>
        )}
      </div>

      <div className="cc-footer">
        <SiteFooter compact theme="dark" />
      </div>
    </div>
  );
}
