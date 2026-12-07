"use client";

import Link from "next/link";
import type { CourseStructure } from "@/app/lib/api";
import {
  lectureChapters,
  nextStep,
  summarizeCurriculum,
  taskCountLabel,
  taskFinished,
  taskHref,
  taskMeta,
  taskNote,
  taskStatus,
  type CurriculumTask,
  typeIconKind,
} from "@/app/student/courses/lib/curriculum";
import { TaskGlyph } from "@/app/student/components/TaskGlyph";
import { TaskStatusCapsule } from "@/app/student/components/TaskStatusCapsule";

interface CurriculumBoardProps {
  courseId: string;
  structure: CourseStructure;
  tasks: CurriculumTask[];
  enriching: boolean;
  /**
   * Optional destination override (teacher preview). Returning null renders
   * the row as non-clickable, exactly like a locked student task.
   */
  linkForTask?: (task: CurriculumTask) => string | null;
}

function TaskRow({
  task,
  courseId,
  isNext,
  linkForTask,
}: {
  task: CurriculumTask;
  courseId: string;
  isNext: boolean;
  linkForTask?: (task: CurriculumTask) => string | null;
}) {
  const locked =
    task.lesson.lockStatus === "LOCKED" || task.lesson.lockStatus === "EXPIRED";
  const href = linkForTask ? linkForTask(task) : taskHref(task, courseId);
  const status = taskStatus(task);
  const icon = typeIconKind(task.lesson.type);
  const note = taskNote(task);

  const body = (
    <>
      <span className="lc-task-main">
        <span className="lc-task-title-line">
          <span className="lc-task-title">{task.lesson.title}</span>
          {isNext && <span className="lc-task-tag">ابدأ من هنا</span>}
          {task.lesson.isFree && <span className="lc-task-tag">مجاني</span>}
        </span>
        <span className="lc-task-meta">{taskMeta(task)}</span>
        {note && <span className="lc-task-note">{note}</span>}
      </span>
      <span className="lc-task-status">
        <TaskStatusCapsule status={status} />
      </span>
    </>
  );

  return (
    <div className="lc-task-row" data-locked={locked || undefined}>
      <span className="lc-task-rail" aria-hidden="true">
        <span className="lc-rail-dot">
          <TaskGlyph name={icon} size={17} />
        </span>
      </span>
      {href ? (
        <Link
          href={href}
          className="lc-task-card"
          aria-label={`${task.lesson.title} — ${status.label}`}
        >
          {body}
        </Link>
      ) : (
        <div className="lc-task-card is-locked" aria-disabled="true">
          {body}
        </div>
      )}
    </div>
  );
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
  const chapters = lectureChapters(tasks);
  const allChaptersDone =
    chapters.length > 0 &&
    chapters.every((chapter) => chapter.state === "done");
  const startTask = nextStep(tasks);
  const finishedTotal = tasks.filter(taskFinished).length;
  const finishedPercent =
    tasks.length === 0 ? 0 : Math.round((finishedTotal / tasks.length) * 100);
  const hasExpired = tasks.some((task) => task.lesson.lockStatus === "EXPIRED");
  const description = course.description ?? course.shortDescription;
  const startHref = startTask
    ? ((linkForTask ? linkForTask(startTask) : taskHref(startTask, courseId)) ??
      `/student/lessons/${startTask.lesson.id}?course=${encodeURIComponent(courseId)}`)
    : null;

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
          <p className="lc-eyebrow">فهرس الكورس · المسار الأكاديمي</p>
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

          {startTask && startHref ? (
            <div className="lc-next-step">
              <span className="lc-next-step-kicker">خطوتك الجاية</span>
              <span className="lc-next-step-title">
                {startTask.lesson.title}
              </span>
              <span className="lc-next-step-meta">
                {startTask.sectionTitle && (
                  <span>{startTask.sectionTitle}</span>
                )}
                {taskMeta(startTask) && (
                  <>
                    <span className="lc-sep" aria-hidden="true" />
                    <span>{taskMeta(startTask)}</span>
                  </>
                )}
              </span>
              <Link href={startHref} className="lc-next-step-btn">
                افتح الخطوة
                <TaskGlyph name="arrow" size={15} />
              </Link>
            </div>
          ) : summary.total > 0 ? (
            <p className="lc-next-step-empty">
              {allChaptersDone
                ? "خلصت كل المتاح ✓ — اللي جاي هيتفتح لما المستر ينشر المحاضرة الجاية."
                : "مفيش خطوة متاحة دلوقتي — الباقي هيتفتح بالتسلسل."}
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
          <p className="lc-availability-note">
            {summary.total === 0
              ? "لا توجد مهام منشورة في هذا المسار بعد."
              : allChaptersDone
                ? "خلصت كل المحاضرات المتاحة في المسار — برافو عليك! راجعها وقت ما تحب."
                : summary.open === summary.total
                  ? "جميع مهام المسار متاحة الآن."
                  : hasExpired
                    ? `${summary.open} من ${summary.total} مهام متاحة الآن — بعض المهام انتهت.`
                    : `${summary.open} من ${summary.total} مهام متاحة الآن — الباقي يُفتح بالتسلسل.`}
          </p>
        </div>
      </header>

      {structure.sections.length === 0 ? (
        <div className="lc-empty-card">
          <TaskGlyph name="book" size={26} />
          <h2>لا توجد وحدات منشورة بعد</h2>
          <p>سيظهر المسار الأكاديمي هنا فور نشر أول وحدة.</p>
        </div>
      ) : (
        <div className="lc-units" aria-busy={enriching}>
          {chapters.map((chapter, index) => {
            const sectionTasks = tasks.filter(
              (task) => task.sectionId === chapter.sectionId,
            );
            const isLecture = chapter.sectionTitle.startsWith("المحاضرة");
            return (
              <section
                className="lc-unit"
                key={chapter.sectionId}
                data-chapter-state={isLecture ? chapter.state : undefined}
              >
                <header className="lc-unit-head">
                  <div className="lc-unit-heading">
                    <p className="lc-eyebrow">
                      {isLecture ? "مسار المحاضرة" : "مسار الوحدة"}
                    </p>
                    <h2 className="lc-unit-title">{chapter.sectionTitle}</h2>
                    {isLecture && (
                      <ol
                        className="lc-chapter-steps"
                        aria-label="خطوات المحاضرة"
                      >
                        {chapter.slots.map((slot) => (
                          <li
                            key={slot.kind}
                            className="lc-chapter-step"
                            data-filled={slot.task ? "true" : undefined}
                            data-open={
                              slot.task &&
                              slot.task.lesson.lockStatus !== "LOCKED"
                                ? "true"
                                : undefined
                            }
                            data-finished={
                              slot.task && taskFinished(slot.task)
                                ? "true"
                                : undefined
                            }
                          >
                            <span
                              className="lc-chapter-step-dot"
                              aria-hidden="true"
                            />
                            {slot.kind === "lesson"
                              ? "الدرس"
                              : slot.kind === "homework"
                                ? "الواجب"
                                : "الامتحان"}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                  <div className="lc-unit-side">
                    <span className="lc-unit-index" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="lc-unit-count">
                      {taskCountLabel(sectionTasks.length)}
                    </span>
                    {isLecture && (
                      <span
                        className="lc-chapter-state"
                        data-state={chapter.state}
                      >
                        {chapter.state === "done"
                          ? "خلصتها ✓"
                          : chapter.state === "active"
                            ? "شغّال عليها"
                            : "لم تبدأ"}
                      </span>
                    )}
                    {isLecture && (
                      <span className="lc-chapter-count">
                        خلصت {chapter.finishedCount} من {chapter.totalCount}
                      </span>
                    )}
                  </div>
                </header>
                <div className="lc-unit-body">
                  {sectionTasks.map((task) => (
                    <TaskRow
                      key={task.lesson.id}
                      task={task}
                      courseId={courseId}
                      isNext={startTask?.lesson.id === task.lesson.id}
                      linkForTask={linkForTask}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
