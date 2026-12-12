"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  ApiError,
  SERVICE_ERROR_MESSAGE,
  type TeacherAnalyticsOverview,
} from "@/app/lib/api";
import {
  AnalyticsIcon,
  AssignmentsIcon,
  CheckIcon,
  CoursesIcon,
  ExamsIcon,
  InboxIcon,
  StudentsIcon,
} from "../components/TeacherIcons";
import styles from "./analytics.module.css";

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];

const STATUS_LABELS: Record<string, string> = {
  SUBMITTED: "تم التسليم",
  GRADED: "مصحح",
  LATE: "متأخر",
  RETURNED: "معاد للمراجعة",
  REJECTED: "مرفوض",
  TIMED_OUT: "انتهى الوقت",
  IN_PROGRESS: "قيد الحل",
};

function formatScore(value: number | null) {
  return value === null ? "—" : `${value}%`;
}

function formatCount(value: number) {
  return value.toLocaleString("en-US");
}

function formatShortDate(value: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
  }).format(date);
}

function analyticsErrorMessage(cause: unknown) {
  if (cause instanceof ApiError) {
    if (cause.code === "FEATURE_DISABLED") {
      return "التحليلات غير متاحة في خطة أكاديميتك الحالية. تواصل مع إدارة المنصة لترقية الخطة.";
    }
    if (cause.status === 403) {
      return "مالكش صلاحية الوصول لتحليلات الأكاديمية.";
    }
    if (cause.status >= 500 || cause.status === 0) {
      return SERVICE_ERROR_MESSAGE;
    }
  }
  return "تعذر تحميل تحليلات المعلم";
}

function AnalyticsState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="tx-shell">
      <div className={styles.stateCard}>
        <span className={styles.kicker}>تحليلات المعلم</span>
        <h2 className={styles.stateTitle}>{title}</h2>
        <p className={styles.stateBody}>{body}</p>
        {action}
      </div>
    </section>
  );
}

function Ring({ percent }: { percent: number }) {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <svg
      className={styles.ring}
      width="44"
      height="44"
      viewBox="0 0 44 44"
      aria-hidden="true"
    >
      <circle className={styles.ringTrack} cx="22" cy="22" r={radius} />
      <circle
        className={styles.ringFill}
        cx="22"
        cy="22"
        r={radius}
        strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`}
      />
      <text className={styles.ringText} x="22" y="22">
        {clamped}%
      </text>
    </svg>
  );
}

interface KpiData {
  label: string;
  value: number;
  foot: string;
  Icon: typeof AnalyticsIcon;
  tone?: "plain" | "amber";
  ring?: number;
  href?: string;
}

function KpiCard({ kpi }: { kpi: KpiData }) {
  const Icon = kpi.Icon;
  const body = (
    <>
      <span className={styles.kpiTop}>
        <span className={styles.kpiLabel}>{kpi.label}</span>
        <span className={styles.kpiIcon} aria-hidden>
          <Icon />
        </span>
      </span>
      <span className={styles.kpiValueRow}>
        <span className={styles.kpiValue}>{formatCount(kpi.value)}</span>
        {kpi.ring !== undefined ? <Ring percent={kpi.ring} /> : null}
      </span>
      <span className={styles.kpiFoot}>{kpi.foot}</span>
    </>
  );

  return kpi.href ? (
    <Link className={styles.kpi} href={kpi.href} data-tone={kpi.tone}>
      {body}
    </Link>
  ) : (
    <div className={styles.kpi} data-tone={kpi.tone}>
      {body}
    </div>
  );
}

function TrendChart({
  trend,
  windowDays,
}: {
  trend: TeacherAnalyticsOverview["enrollmentTrend"];
  windowDays: number;
}) {
  const width = 680;
  const height = 170;
  const padX = 6;
  const padTop = 14;
  const padBottom = 8;

  const max = trend.reduce((value, day) => Math.max(value, day.count), 0);
  const total = trend.reduce((sum, day) => sum + day.count, 0);
  const peak = trend.find((day) => day.count === max) ?? null;
  const average = windowDays > 0 ? total / windowDays : 0;

  const points = trend.map((day, index) => {
    const x =
      trend.length <= 1
        ? width / 2
        : padX + (index / (trend.length - 1)) * (width - padX * 2);
    const y =
      height -
      padBottom -
      (max > 0 ? (day.count / max) * (height - padTop - padBottom) : 0);
    return { ...day, x, y };
  });

  const line = points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
    )
    .join(" ");
  const area =
    points.length > 0
      ? `${line} L${points[points.length - 1].x.toFixed(1)} ${height - padBottom} L${points[0].x.toFixed(1)} ${height - padBottom} Z`
      : "";

  return (
    <div className={styles.trendWrap}>
      <svg
        className={styles.trendSvg}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`حركة الالتحاق اليومية خلال ${windowDays} يومًا`}
      >
        <defs>
          <linearGradient id="ta-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            className={styles.trendGridLine}
            x1={padX}
            x2={width - padX}
            y1={padTop + ratio * (height - padTop - padBottom)}
            y2={padTop + ratio * (height - padTop - padBottom)}
          />
        ))}
        {area ? <path className={styles.trendArea} d={area} /> : null}
        {line ? <path className={styles.trendLine} d={line} /> : null}
        {points.map((point) => (
          <circle
            key={point.date}
            className={`${styles.trendDot} ${point.count === max && max > 0 ? styles.trendDotPeak : ""}`}
            cx={point.x}
            cy={point.y}
            r={point.count === max && max > 0 ? 3.6 : 2.4}
          >
            <title>{`${formatShortDate(point.date)}: ${point.count}`}</title>
          </circle>
        ))}
      </svg>

      <div className={styles.trendAxis}>
        <span>{formatShortDate(trend[0]?.date ?? "")}</span>
        <span>{formatShortDate(trend[trend.length - 1]?.date ?? "")}</span>
      </div>

      <div className={styles.trendFoot}>
        <span className={styles.legend}>
          <span className={styles.legendDot} aria-hidden />
          إجمالي الالتحاق: <strong>{formatCount(total)}</strong>
        </span>
        <span>
          متوسط يومي: <strong>{average.toFixed(1)}</strong>
        </span>
        {peak && max > 0 ? (
          <span>
            أعلى يوم: <strong>{formatShortDate(peak.date)}</strong> (
            {formatCount(max)})
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Donut({
  rate,
  passed,
  graded,
}: {
  rate: number | null;
  passed: number;
  graded: number;
}) {
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, rate ?? 0));

  return (
    <div className={styles.donutWrap}>
      <svg
        className={styles.donut}
        width="140"
        height="140"
        viewBox="0 0 120 120"
        role="img"
        aria-label={
          rate === null
            ? "نسبة النجاح غير متاحة: لا توجد محاولات مصححة"
            : `نسبة النجاح ${clamped}%`
        }
      >
        <circle className={styles.donutTrack} cx="60" cy="60" r={radius} />
        <circle
          className={styles.donutFill}
          cx="60"
          cy="60"
          r={radius}
          strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`}
        />
        <text className={styles.donutValue} x="60" y="58">
          {rate === null ? "—" : `${clamped}%`}
        </text>
        <text className={styles.donutCaption} x="60" y="78">
          نسبة النجاح
        </text>
      </svg>
      <p className={styles.donutLegend}>
        {rate === null ? (
          "لسه مفيش محاولات مصححة"
        ) : (
          <>
            <span>
              <strong>{formatCount(passed)}</strong> ناجح من{" "}
              <strong>{formatCount(graded)}</strong> محاولة مصححة
            </span>
          </>
        )}
      </p>
    </div>
  );
}

type SortKey = "title" | "enrollments" | "lessons" | "completionRate";

function CourseLedger({
  courses,
}: {
  courses: TeacherAnalyticsOverview["courses"];
}) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("enrollments");

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = needle
      ? courses.filter(
          (course) =>
            course.title.toLowerCase().includes(needle) ||
            course.slug.toLowerCase().includes(needle),
        )
      : courses;
    return [...filtered].sort((a, b) => {
      if (sortKey === "title") return a.title.localeCompare(b.title, "ar");
      return b[sortKey] - a[sortKey];
    });
  }, [courses, query, sortKey]);

  function exportCsv() {
    const header = [
      "course",
      "slug",
      "lessons",
      "enrollments",
      "completed_lessons",
      "completion_rate",
    ];
    const lines = rows.map((course) =>
      [
        course.title,
        course.slug,
        course.lessons,
        course.enrollments,
        course.completedLessons,
        course.completionRate,
      ]
        .map((value) => {
          const text = String(value);
          return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(","),
    );
    const blob = new Blob(
      [`\uFEFF${[header.join(","), ...lines].join("\n")}`],
      {
        type: "text/csv;charset=utf-8",
      },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "sanad-course-analytics.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const ariaSort = (key: SortKey): "ascending" | "descending" | "none" => {
    if (sortKey !== key) return "none";
    return key === "title" ? "ascending" : "descending";
  };

  const sortHeader = (key: SortKey, label: string) => (
    <button
      type="button"
      className={styles.sortBtn}
      data-active={sortKey === key}
      onClick={() => setSortKey(key)}
    >
      {label}
      {sortKey === key ? " ↓" : ""}
    </button>
  );

  return (
    <article className={styles.panel} aria-label="خريطة الكورسات">
      <header className={styles.panelHead}>
        <div className={styles.panelHeadCopy}>
          <span className={styles.panelKicker}>دفتر الكورسات</span>
          <h2 className={styles.panelTitle}>خريطة الكورسات</h2>
        </div>
        <span className={styles.panelNote}>
          {formatCount(rows.length)} من {formatCount(courses.length)} كورس
        </span>
      </header>

      <div className={styles.tools}>
        <input
          className={styles.search}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث باسم الكورس أو الـslug"
          aria-label="البحث في الكورسات"
          maxLength={100}
          dir="auto"
        />
        <button type="button" className={styles.toolBtn} onClick={exportCsv}>
          تصدير CSV
        </button>
      </div>

      {rows.length === 0 ? (
        <p className={styles.empty}>
          {courses.length === 0
            ? "لا توجد كورسات منشورة بعد. انشر أول كورس عشان تبدأ التحليلات."
            : "مفيش كورسات مطابقة للبحث."}
        </p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col" aria-sort={ariaSort("title")}>
                  {sortHeader("title", "الكورس")}
                </th>
                <th scope="col" aria-sort={ariaSort("lessons")}>
                  {sortHeader("lessons", "الدروس")}
                </th>
                <th scope="col" aria-sort={ariaSort("enrollments")}>
                  {sortHeader("enrollments", "الالتحاق")}
                </th>
                <th scope="col">دروس مكتملة</th>
                <th scope="col" aria-sort={ariaSort("completionRate")}>
                  {sortHeader("completionRate", "نسبة الإنجاز")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((course) => (
                <tr key={course.id}>
                  <td>
                    <span className={styles.courseCell}>
                      <span className={styles.courseName}>
                        <bdi>{course.title}</bdi>
                      </span>
                      <span className={styles.courseSlug}>{course.slug}</span>
                    </span>
                  </td>
                  <td className={styles.num}>{formatCount(course.lessons)}</td>
                  <td className={styles.num}>
                    {formatCount(course.enrollments)}
                  </td>
                  <td className={styles.num}>
                    {formatCount(course.completedLessons)}
                  </td>
                  <td>
                    <span className={styles.barCell}>
                      <span className={styles.barTrack}>
                        <span
                          className={styles.barFill}
                          style={{ width: `${course.completionRate}%` }}
                        />
                      </span>
                      <span className={styles.pct}>
                        {course.completionRate}%
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

function AssessmentLedger({
  assignments,
  exams,
}: {
  assignments: TeacherAnalyticsOverview["assignments"];
  exams: TeacherAnalyticsOverview["exams"];
}) {
  const bar = (value: number, total: number, amber = false) => (
    <span className={styles.miniTrack}>
      <span
        className={`${styles.miniFill} ${amber ? styles.miniFillAmber : ""}`}
        style={{
          width:
            total > 0
              ? `${Math.min(100, Math.round((value / total) * 100))}%`
              : "0%",
        }}
      />
    </span>
  );

  const assignmentTotal = Math.max(assignments.submitted, 1);
  const examTotal = Math.max(exams.attempts, 1);

  return (
    <article className={styles.panel} aria-label="دفتر التقييمات">
      <header className={styles.panelHead}>
        <div className={styles.panelHeadCopy}>
          <span className={styles.panelKicker}>التقييمات</span>
          <h2 className={styles.panelTitle}>دفتر التقييمات</h2>
        </div>
        <span className={styles.panelNote}>كورسات منشورة فقط</span>
      </header>

      <div className={styles.assessGrid}>
        <div className={styles.assessBlock}>
          <div className={styles.assessHead}>
            <span className={styles.assessTitle}>الواجبات</span>
            <span className={styles.assessAvg}>
              متوسط <strong>{formatScore(assignments.averageScore)}</strong>
            </span>
          </div>
          <div className={styles.assessRow}>
            <span className={styles.assessLabel}>تسليمات</span>
            {bar(assignments.submitted, assignmentTotal)}
            <span className={styles.assessValue}>
              {formatCount(assignments.submitted)}
            </span>
          </div>
          <div className={styles.assessRow}>
            <span className={styles.assessLabel}>مصححة</span>
            {bar(assignments.graded, assignmentTotal)}
            <span className={styles.assessValue}>
              {formatCount(assignments.graded)}
            </span>
          </div>
          <div className={styles.assessRow}>
            <span className={styles.assessLabel}>بانتظار</span>
            {bar(assignments.pending, assignmentTotal, true)}
            <span className={styles.assessValue}>
              {formatCount(assignments.pending)}
            </span>
          </div>
        </div>

        <div className={styles.assessBlock}>
          <div className={styles.assessHead}>
            <span className={styles.assessTitle}>الاختبارات</span>
            <span className={styles.assessAvg}>
              متوسط <strong>{formatScore(exams.averageScore)}</strong>
            </span>
          </div>
          <div className={styles.assessRow}>
            <span className={styles.assessLabel}>محاولات</span>
            {bar(exams.attempts, examTotal)}
            <span className={styles.assessValue}>
              {formatCount(exams.attempts)}
            </span>
          </div>
          <div className={styles.assessRow}>
            <span className={styles.assessLabel}>مصححة</span>
            {bar(exams.graded, examTotal)}
            <span className={styles.assessValue}>
              {formatCount(exams.graded)}
            </span>
          </div>
          <div className={styles.assessRow}>
            <span className={styles.assessLabel}>ناجحة</span>
            {bar(exams.passed, examTotal)}
            <span className={styles.assessValue}>
              {formatCount(exams.passed)}
            </span>
          </div>
          <div className={styles.assessRow}>
            <span className={styles.assessLabel}>بانتظار</span>
            {bar(exams.pending, examTotal, true)}
            <span className={styles.assessValue}>
              {formatCount(exams.pending)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

function ActivityTimeline({
  activity,
}: {
  activity: TeacherAnalyticsOverview["recentActivity"];
}) {
  return (
    <article className={styles.panel} aria-label="آخر النشاط">
      <header className={styles.panelHead}>
        <div className={styles.panelHeadCopy}>
          <span className={styles.panelKicker}>السجل</span>
          <h2 className={styles.panelTitle}>آخر النشاط</h2>
        </div>
        <span className={styles.panelNote}>
          {formatCount(activity.length)} عنصر
        </span>
      </header>

      {activity.length === 0 ? (
        <p className={styles.empty}>
          لا يوجد نشاط بعد. أول ما الطلاب يسلّموا واجبات أو اختبارات هيظهر هنا.
        </p>
      ) : (
        <ol className={styles.timeline}>
          {activity.map((item) => (
            <li className={styles.tlRow} key={item.id}>
              <span className={styles.tlDot} aria-hidden>
                {item.kind === "assignment" ? (
                  <AssignmentsIcon />
                ) : (
                  <ExamsIcon />
                )}
              </span>
              <span className={styles.tlBody}>
                <span className={styles.tlTitle}>
                  <bdi>{item.title}</bdi>
                </span>
                <span className={styles.tlMeta}>
                  <bdi>{item.studentName}</bdi> ·{" "}
                  {STATUS_LABELS[item.status] ?? item.status} ·{" "}
                  {formatShortDate(item.at)}
                </span>
              </span>
              <span className={styles.tlScore}>
                {item.score === null ? "بانتظار" : `${item.score}%`}
              </span>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export default function TeacherAnalyticsPage() {
  const { token } = useAuth();
  const [days, setDays] = useState<Range>(30);
  const [overview, setOverview] = useState<TeacherAnalyticsOverview | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(() => {
    if (!token) return;
    const request = requestRef.current + 1;
    requestRef.current = request;
    setError(null);
    setOverview(null);
    api
      .getTeacherAnalytics(token, days)
      .then((data) => {
        if (requestRef.current === request) setOverview(data);
      })
      .catch((cause) => {
        if (requestRef.current === request) {
          setError(analyticsErrorMessage(cause));
        }
      });
  }, [token, days]);

  useEffect(() => {
    load();
  }, [load]);

  if (!token) {
    return (
      <AnalyticsState
        title="سجّل الدخول أولًا"
        body="عشان تشوف تحليلات أكاديميتك، محتاج تكون مسجل دخول بحساب مدرس."
        action={
          <Link className="tx-cta tx-cta-outline" href="/login">
            تسجيل الدخول
          </Link>
        }
      />
    );
  }

  if (error && !overview) {
    return (
      <AnalyticsState
        title="تعذر تحميل التحليلات"
        body={error}
        action={
          <button type="button" className="tx-cta" onClick={load}>
            حاول تاني
          </button>
        }
      />
    );
  }

  if (!overview) {
    return (
      <section className="tx-shell" aria-busy="true" aria-live="polite">
        <div className={styles.shell}>
          <div className={styles.hero}>
            <div className={styles.heroCopy}>
              <span className={styles.kicker}>تحليلات المعلم</span>
              <h1 className={styles.title}>التحليلات</h1>
              <p className={styles.sub}>
                بنجهّز أرقام أكاديميتك من الكورسات والطلاب والتقييمات…
              </p>
            </div>
          </div>
          <div className={styles.kpis} aria-hidden>
            {[0, 1, 2, 3].map((index) => (
              <div className={styles.kpi} key={index}>
                <span className={styles.skeletonLine} />
                <span className={styles.skeletonLineShort} />
                <span className={styles.skeletonLine} />
              </div>
            ))}
          </div>
          <div className={styles.skeleton}>
            <span className={styles.skeletonBlock} />
            <span className={styles.skeletonBlock} />
          </div>
        </div>
      </section>
    );
  }

  const kpis: KpiData[] = [
    {
      label: "طلاب نشطون",
      value: overview.totals.activeStudents,
      foot: `${formatCount(overview.totals.newStudents)} طالب جديد خلال ${overview.windowDays} يومًا`,
      Icon: StudentsIcon,
    },
    {
      label: "التحاقات نشطة",
      value: overview.totals.activeEnrollments,
      foot: "على الكورسات المنشورة",
      Icon: CoursesIcon,
    },
    {
      label: "دروس مكتملة",
      value: overview.totals.completedLessons,
      foot: "نسبة إنجاز المحتوى",
      Icon: CheckIcon,
      ring: overview.totals.lessonCompletionRate,
    },
    {
      label: "بانتظار التصحيح",
      value: overview.totals.pendingGrading,
      foot: `${formatCount(overview.assignments.pending)} واجب + ${formatCount(overview.exams.pending)} اختبار`,
      Icon: InboxIcon,
      tone: overview.totals.pendingGrading > 0 ? "amber" : "plain",
      href: "#ta-grading",
    },
  ];

  return (
    <section className="tx-shell">
      <div className={styles.shell}>
        <header className={styles.hero}>
          <div className={styles.heroCopy}>
            <span className={styles.kicker}>تحليلات المعلم</span>
            <h1 className={styles.title}>دفتر الأكاديمية</h1>
            <p className={styles.sub}>
              صورة حقيقية عن التحاق الطلاب، إنجاز الدروس، ونتائج التقييمات — كل
              رقم محسوب من بيانات أكاديميتك.
            </p>
            <div className={styles.heroMeta}>
              <span>
                آخر تحديث:{" "}
                <strong>{formatShortDate(overview.generatedAt)}</strong>
              </span>
              <span>
                نافذة التحليل: <strong>{overview.windowDays} يومًا</strong>
              </span>
              <span>
                أقصى نافذة للخطة:{" "}
                <strong>{overview.maxWindowDays} يومًا</strong>
              </span>
            </div>
          </div>

          <div className={styles.heroSide}>
            <div
              className={styles.rangeGroup}
              role="group"
              aria-label="مدة التحليل"
            >
              {RANGES.map((range) => {
                const allowed = range <= overview.maxWindowDays;
                return (
                  <button
                    key={range}
                    type="button"
                    className={styles.rangeBtn}
                    data-active={days === range}
                    aria-pressed={days === range}
                    disabled={!allowed}
                    title={
                      allowed
                        ? undefined
                        : `خطتك الحالية تحتفظ بآخر ${overview.maxWindowDays} يومًا فقط`
                    }
                    onClick={() => setDays(range)}
                  >
                    {range === 7
                      ? "٧ أيام"
                      : range === 30
                        ? "٣٠ يومًا"
                        : "٩٠ يومًا"}
                  </button>
                );
              })}
            </div>
            {overview.maxWindowDays < 90 ? (
              <p className={styles.rangeNote}>
                خطتك الحالية تحتفظ بآخر {overview.maxWindowDays} يومًا من
                التحليلات.
              </p>
            ) : null}
            <button type="button" className={styles.refreshBtn} onClick={load}>
              تحديث الأرقام
            </button>
          </div>
        </header>

        <div className={styles.kpis}>
          {kpis.map((kpi) => (
            <KpiCard key={kpi.label} kpi={kpi} />
          ))}
        </div>

        <div className={styles.gridTwo}>
          <article className={styles.panel} aria-label="حركة الالتحاق">
            <header className={styles.panelHead}>
              <div className={styles.panelHeadCopy}>
                <span className={styles.panelKicker}>اليوم بيوم</span>
                <h2 className={styles.panelTitle}>حركة الالتحاق</h2>
              </div>
              <span className={styles.panelNote}>
                {overview.windowDays} يومًا · {overview.totals.publishedCourses}{" "}
                كورس منشور
              </span>
            </header>
            <TrendChart
              trend={overview.enrollmentTrend}
              windowDays={overview.windowDays}
            />
          </article>

          <article className={styles.panel} aria-label="نسبة النجاح">
            <header className={styles.panelHead}>
              <div className={styles.panelHeadCopy}>
                <span className={styles.panelKicker}>الاختبارات</span>
                <h2 className={styles.panelTitle}>نسبة النجاح</h2>
              </div>
              <span className={styles.panelNote}>
                {formatCount(overview.exams.attempts)} محاولة
              </span>
            </header>
            <Donut
              rate={overview.exams.passRate}
              passed={overview.exams.passed}
              graded={overview.exams.graded}
            />
          </article>
        </div>

        <CourseLedger courses={overview.courses} />

        <div className={styles.gridTwo}>
          <div id="ta-grading">
            <AssessmentLedger
              assignments={overview.assignments}
              exams={overview.exams}
            />
          </div>
          <ActivityTimeline activity={overview.recentActivity} />
        </div>
      </div>
    </section>
  );
}
