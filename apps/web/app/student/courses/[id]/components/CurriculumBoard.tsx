"use client";

import Link from "next/link";
import type { CourseStructure } from "@/app/lib/api";
import {
  summarizeCurriculum,
  taskCountLabel,
  taskFinished,
  taskMeta,
  type CurriculumTask,
} from "@/app/student/courses/lib/curriculum";
import {
  buildStations,
  normalizeExcellenceThreshold,
} from "@/app/student/courses/lib/stations";
import { TaskGlyph } from "@/app/student/components/TaskGlyph";
import { StationMap } from "./StationMap";

interface CurriculumBoardProps {
  courseId: string;
  structure: CourseStructure;
  tasks: CurriculumTask[];
  enriching: boolean;
  /**
   * Optional destination override (teacher preview). Returning null renders
   * the item as non-clickable, exactly like a locked student task.
   */
  linkForTask?: (task: CurriculumTask) => string | null;
}

export function CurriculumBoard({
  courseId,
  structure,
  tasks,
  enriching,
  linkForTask,
}: CurriculumBoardProps) {
  const { course } = structure;
  const summary = summarizeCurriculum(tasks);
  const excellenceThreshold = normalizeExcellenceThreshold(
    course.excellenceThreshold,
  );
  const stations = buildStations(tasks, courseId, linkForTask, {
    excellenceThreshold,
  });
  const activeStation =
    stations.find((station) => station.state === "active") ?? null;
  const currentTask = activeStation?.currentTask ?? null;
  const currentMeta = currentTask ? taskMeta(currentTask) : null;
  const allStationsDone =
    stations.length > 0 &&
    stations.every((station) => station.state === "done");
  const finishedTotal = tasks.filter(taskFinished).length;
  const finishedPercent =
    tasks.length === 0 ? 0 : Math.round((finishedTotal / tasks.length) * 100);
  const description = course.description ?? course.shortDescription;

  return (
    <div className="lc-course">
      <nav className="lc-breadcrumb" aria-label="مسار الصفحة">
        <Link href="/student/courses">كورساتي</Link>
        <TaskGlyph name="chevron" size={12} />
        <span aria-current="page">{course.title}</span>
      </nav>

      <header className="lc-hero">
        <div className="lc-hero-glow" aria-hidden="true" />
        <div className="lc-hero-copy">
          <p className="lc-eyebrow">خريطة المحطات · المسار الأكاديمي</p>
          <h1 className="lc-hero-title">{course.title}</h1>
          {description && <p className="lc-hero-desc">{description}</p>}
          <div className="lc-hero-meta">
            <span>إعداد: {course.teacher.name}</span>
            {summary.total > 0 && (
              <>
                <span className="lc-sep" aria-hidden="true" />
                <span>{taskCountLabel(summary.total)} في المسار</span>
              </>
            )}
          </div>

          {activeStation ? (
            <div className="lc-next-step">
              <span className="lc-next-step-kicker">المحطة الحالية</span>
              <span className="lc-next-step-title">{activeStation.title}</span>
              <span className="lc-next-step-meta">
                {activeStation.cta?.label ?? "الخطوة الجاية مقفولة مؤقتًا"}
                {currentMeta && (
                  <>
                    <span className="lc-sep" aria-hidden="true" />
                    <span>{currentMeta}</span>
                  </>
                )}
              </span>
              <a href="#lc-stations" className="lc-next-step-btn">
                افتح الخريطة
                <TaskGlyph name="arrow" size={15} />
              </a>
            </div>
          ) : allStationsDone ? (
            <p className="lc-next-step-empty">
              خلصت كل المحطات ✓ — الختم اتسجل من شغلك على السيرفر.
            </p>
          ) : stations.length > 0 ? (
            <p className="lc-next-step-empty">
              مفيش محطة متاحة دلوقتي — الباقي هيتفتح بالتسلسل.
            </p>
          ) : null}
        </div>

        <div className="lc-hero-stats" aria-label="ملخص المسار">
          <div className="lc-stat">
            <span className="lc-stat-value">{summary.total}</span>
            <span className="lc-stat-label">إجمالي المهام</span>
          </div>
          <div className="lc-stat">
            <span className="lc-stat-value">{finishedTotal}</span>
            <span className="lc-stat-label">خلصتها</span>
          </div>
          <div className="lc-stat">
            <span className="lc-stat-value">{summary.open}</span>
            <span className="lc-stat-label">متاحة الآن</span>
          </div>
        </div>

        <div className="lc-hero-track">
          <div className="lc-availability-head">
            <span>التقدم في المسار</span>
            <strong>{finishedPercent}%</strong>
          </div>
          <div
            className="lc-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={finishedPercent}
            aria-label="نسبة المهام اللي خلصتها في المسار"
          >
            <span
              className="lc-track-fill"
              style={{ width: `${finishedPercent}%` }}
            />
          </div>
          {(summary.total === 0 || allStationsDone) && (
            <p className="lc-availability-note">
              {summary.total === 0
                ? "لا توجد مهام منشورة في هذا المسار بعد."
                : "خلصت كل المحطات المتاحة في المسار — برافو عليك! راجعها وقت ما تحب."}
            </p>
          )}
        </div>
      </header>

      {structure.sections.length === 0 ? (
        <div className="lc-empty-card">
          <TaskGlyph name="book" size={26} />
          <h2>لا توجد وحدات منشورة بعد</h2>
          <p>سيظهر المسار الأكاديمي هنا فور نشر أول وحدة.</p>
        </div>
      ) : (
        <StationMap
          id="lc-stations"
          courseId={courseId}
          stations={stations}
          enriching={enriching}
          excellenceThreshold={excellenceThreshold}
          linkForTask={linkForTask}
        />
      )}
    </div>
  );
}
