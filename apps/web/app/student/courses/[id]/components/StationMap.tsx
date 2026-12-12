"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import type { CurriculumTask } from "@/app/student/courses/lib/curriculum";
import {
  taskMeta,
  taskNote,
  taskStatus,
  taskHref,
} from "@/app/student/courses/lib/curriculum";
import {
  formatStationScore,
  normalizeExcellenceThreshold,
  previousStationHint,
  starCountLabel,
  stationCountLabel,
  stationGroups,
  stationStarCount,
  stationStatusLabel,
  type Station,
  type StationStep,
  type StationStepKind,
} from "@/app/student/courses/lib/stations";
import { TaskGlyph } from "@/app/student/components/TaskGlyph";
import { TaskStatusCapsule } from "@/app/student/components/TaskStatusCapsule";
import styles from "./StationMap.module.css";

interface StationMapProps {
  id?: string;
  courseId: string;
  stations: Station[];
  enriching: boolean;
  excellenceThreshold: number;
  linkForTask?: (task: CurriculumTask) => string | null;
}

function stepIcon(kind: StationStepKind) {
  if (kind === "homework") return "assignment" as const;
  if (kind === "exam") return "exam" as const;
  return "play" as const;
}

function markLabel(state: string): string {
  switch (state) {
    case "done":
      return "خلصت";
    case "current":
      return "الخطوة الحالية";
    case "locked":
      return "مقفولة";
    case "missing":
      return "لسه مش منشورة";
    default:
      return "لسه";
  }
}

function StationSeal({ starred }: { starred: boolean }) {
  return (
    <span className={styles.seal} aria-hidden="true">
      <TaskGlyph name="check" size={20} strokeWidth={2.2} />
      {starred && (
        <span className={styles.sealStar}>
          <StarGlyph size={17} />
        </span>
      )}
    </span>
  );
}

function StarGlyph({
  size = 16,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 2.7l2.75 5.86 6.46.82-4.75 4.45 1.23 6.4L12 17.15l-5.69 3.08 1.23-6.4L2.79 9.38l6.46-.82L12 2.7z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StationMarks({ steps }: { steps: StationStep[] }) {
  return (
    <span className={styles.stepMarks} aria-hidden="true">
      {steps.map((step) => (
        <span
          className={styles.mark}
          data-state={step.state}
          key={step.kind}
          title={`${step.label}: ${markLabel(step.state)}`}
        >
          <TaskGlyph name={stepIcon(step.kind)} size={13} strokeWidth={1.7} />
        </span>
      ))}
    </span>
  );
}

function taskHrefFor(
  task: CurriculumTask,
  courseId: string,
  linkForTask?: (task: CurriculumTask) => string | null,
): string | null {
  return linkForTask ? linkForTask(task) : taskHref(task, courseId);
}

function StationDetail({
  station,
  stations,
  courseId,
  excellenceThreshold,
  linkForTask,
}: {
  station: Station;
  stations: Station[];
  courseId: string;
  excellenceThreshold: number;
  linkForTask?: (task: CurriculumTask) => string | null;
}) {
  const index = stations.findIndex((item) => item.sectionId === station.sectionId);
  const hint = previousStationHint(stations, index);
  const copy =
    station.state === "done"
      ? station.isFull
        ? "المحطة دي مكتملة. الختم اتسجل بعد ما الخطوات الثلاثة خلصت."
        : "المحطة دي مكتملة. الختم اتسجل بعد ما الخطوات المنشورة كلها خلصت."
      : station.state === "active"
        ? "دي المحطة اللي انت فيها. الخطوات اللي تحتها بتفتح بالترتيب."
        : hint;
  const bestScore = formatStationScore(station.score.best);
  const homeworkScore = formatStationScore(station.score.homework);
  const examScore = formatStationScore(station.score.exam);

  return (
    <article className={styles.detailCard}>
      <div className={styles.detailTop}>
        <span className={styles.detailIndex}>
          المحطة {String(station.number).padStart(2, "0")}
        </span>
        <span className={styles.statePill} data-state={station.state}>
          {stationStatusLabel(station.state)}
        </span>
      </div>

      <h3 className={styles.detailTitle}>{station.title}</h3>
      <p className={styles.detailCopy}>{copy}</p>

      {station.state === "done" && bestScore && (
        station.starred ? (
          <div className={styles.excellence}>
            <span className={styles.excellenceStar} aria-hidden="true">
              <StarGlyph size={22} />
            </span>
            <span className={styles.excellenceCopy}>
              <strong className={styles.excellenceTitle}>عاش يا بطل</strong>
              <span className={styles.excellenceNote}>
                نجمة إجادة — متوسط الواجب والامتحان {bestScore}
              </span>
              {homeworkScore && examScore && (
                <span className={styles.scoreParts}>
                  الواجب {homeworkScore} · الامتحان {examScore}
                </span>
              )}
            </span>
          </div>
        ) : (
          <div className={styles.bestScore}>
            <span className={styles.bestScoreTitle}>
              أعلى درجة ليك {bestScore}
            </span>
            <span className={styles.bestScoreNote}>
              {station.score.basis === "average"
                ? `متوسط الواجب والامتحان — النجمة من ${excellenceThreshold}%`
                : "النجمة بتحتاج الواجب والامتحان مع بعض."}
            </span>
            {homeworkScore && examScore && (
              <span className={styles.scoreParts}>
                الواجب {homeworkScore} · الامتحان {examScore}
              </span>
            )}
          </div>
        )
      )}

      {station.state === "upcoming" && (
        <div className={styles.gateNote}>
          <TaskGlyph name="lock" size={17} />
          <span>{hint}</span>
        </div>
      )}

      <div className={styles.steps}>
        {station.steps.map((step) => (
          <div
            className={styles.step}
            data-state={step.state}
            key={step.kind}
          >
            <span
              className={styles.stepMark}
              data-state={step.state}
              aria-hidden="true"
            >
              <TaskGlyph
                name={stepIcon(step.kind)}
                size={15}
                strokeWidth={1.7}
              />
            </span>

            <div className={styles.stepBody}>
              <div className={styles.stepHead}>
                <span className={styles.stepLabel}>{step.label}</span>
                {step.state === "current" && (
                  <span className={styles.currentTag}>دلوقتي</span>
                )}
              </div>

              {step.tasks.length === 0 ? (
                <p className={styles.missingNote}>لسه مش منشور في المحطة دي.</p>
              ) : (
                <div className={styles.stepTasks}>
                  {step.tasks.map((task) => {
                    const href = taskHrefFor(task, courseId, linkForTask);
                    const status = taskStatus(task);
                    const note = taskNote(task);
                    const body = (
                      <>
                        <span className={styles.taskMain}>
                          <span className={styles.taskTitle}>
                            {task.lesson.title}
                          </span>
                          <span className={styles.taskMeta}>
                            {taskMeta(task)}
                          </span>
                          {note && <span className={styles.taskNote}>{note}</span>}
                        </span>
                        <TaskStatusCapsule status={status} compact />
                      </>
                    );

                    return href ? (
                      <Link
                        className={styles.taskLink}
                        href={href}
                        key={task.lesson.id}
                        aria-label={`${task.lesson.title} — ${status.label}`}
                      >
                        {body}
                      </Link>
                    ) : (
                      <div
                        className={styles.taskStatic}
                        key={task.lesson.id}
                        aria-disabled="true"
                      >
                        {body}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {station.cta && (
        <Link className={styles.cta} href={station.cta.href}>
          <TaskGlyph name={stepIcon(station.currentStep?.kind ?? "lesson")} size={18} />
          <span>{station.cta.label}</span>
          <TaskGlyph name="arrow" size={16} />
        </Link>
      )}

      {station.state === "active" && !station.cta && (
        <p className={styles.noAction}>
          مفيش خطوة متاحة دلوقتي. راجع الخطوات اللي فوق، ولو لسه مقفولة استنى
          المستر ينشرها.
        </p>
      )}

      <p className={styles.trustNote}>
        الختم بيتحسب من حالة شغلك المسجلة على السيرفر، مش من عدّاد الواجهة.
      </p>
    </article>
  );
}

export function StationMap({
  id,
  courseId,
  stations,
  enriching,
  excellenceThreshold,
  linkForTask,
}: StationMapProps) {
  const groups = stationGroups(stations);
  const threshold = normalizeExcellenceThreshold(excellenceThreshold);
  const starTotal = stationStarCount(stations);
  const active = stations.find((station) => station.state === "active") ?? null;
  const fallback = active ?? stations[stations.length - 1] ?? null;
  const [pickedId, setPickedId] = useState<string | null>(null);
  const selected =
    (pickedId
      ? stations.find((station) => station.sectionId === pickedId)
      : null) ?? fallback;
  const selectedGroupKey = selected
    ? (groups.find((group) =>
        group.stations.some(
          (station) => station.sectionId === selected.sectionId,
        ),
      )?.key ?? null)
    : null;

  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!selectedGroupKey) return;
    setOpenGroups((current) => {
      if (current.has(selectedGroupKey)) return current;
      const next = new Set(current);
      next.add(selectedGroupKey);
      return next;
    });
  }, [selectedGroupKey]);

  useEffect(() => {
    setPickedId(null);
  }, [courseId]);

  if (stations.length === 0) return null;

  return (
    <section
      className={styles.layout}
      id={id}
      aria-label="خريطة المحطات"
      aria-busy={enriching}
    >
      <div className={styles.mapPanel}>
        <header className={styles.mapHead}>
          <div>
            <p className={styles.mapEyebrow}>المسار المرسوم</p>
            <h2 className={styles.mapTitle}>خريطة المحطات</h2>
            <p className={styles.mapIntro}>
              كل محطة طريقها: درس، بعده واجب، بعده امتحان. الختم بيتحسب من شغلك
              المسجل على السيرفر. والنجمة الدهبي بتيجي لما متوسط الواجب والامتحان
              يوصل {threshold}%.
            </p>
          </div>
          <div className={styles.mapMeta}>
            {!enriching && starTotal > 0 && (
              <span
                className={styles.starCounter}
                aria-label={`نجوم الإجادة: ${starCountLabel(starTotal)}`}
              >
                <StarGlyph size={15} className={styles.starCounterIcon} />
                <span>{starCountLabel(starTotal)}</span>
              </span>
            )}
            {enriching ? (
              <span className={styles.checking}>
                <span className={styles.checkingDot} aria-hidden="true" />
                بنتحقق من حالتك…
              </span>
            ) : (
              <span className={styles.mapCount}>
                {stationCountLabel(stations.length)}
              </span>
            )}
          </div>
        </header>

        <div className={styles.legend} aria-label="دليل الخريطة">
          <span className={styles.legendItem}>
            <span className={styles.legendSeal} aria-hidden="true">
              <TaskGlyph name="check" size={11} strokeWidth={2.2} />
            </span>
            ختم = خلصت
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendRing} aria-hidden="true" />
            دايرة = انت هنا
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendFaint} aria-hidden="true" />
            باهتة = جاية
          </span>
          {starTotal > 0 && (
            <span className={styles.legendItem}>
              <StarGlyph size={16} className={styles.legendStar} />
              نجمة = أبدعت
            </span>
          )}
        </div>

        <div className={styles.groups}>
          {groups.map((group) => {
            const isOpen =
              openGroups.has(group.key) || groups.length === 1;
            return (
              <section className={styles.group} key={group.key}>
                {group.label && (
                  <header className={styles.groupHead}>
                    <div className={styles.groupTitleWrap}>
                      <span className={styles.groupTitle}>{group.label}</span>
                      <span className={styles.groupCount}>
                        {stationCountLabel(group.stations.length)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={styles.groupToggle}
                      aria-expanded={isOpen}
                      onClick={() =>
                        setOpenGroups((current) => {
                          const next = new Set(current);
                          if (next.has(group.key)) next.delete(group.key);
                          else next.add(group.key);
                          return next;
                        })
                      }
                    >
                      <span>{isOpen ? "اقفل الباب" : "افتح الباب"}</span>
                      <TaskGlyph
                        name="chevron"
                        size={14}
                        className={isOpen ? styles.chevronOpen : undefined}
                      />
                    </button>
                  </header>
                )}

                <div className={styles.groupBody} data-open={isOpen || undefined}>
                  <ol className={styles.stationList}>
                    {group.stations.map((station) => {
                      const isSelected =
                        selected?.sectionId === station.sectionId;
                      const hint = previousStationHint(
                        stations,
                        stations.findIndex(
                          (item) => item.sectionId === station.sectionId,
                        ),
                      );
                      return (
                        <li
                          className={styles.stationItem}
                          data-state={station.state}
                          data-selected={isSelected || undefined}
                          key={station.sectionId}
                          style={
                            {
                              "--stamp-delay": `${Math.min(
                                station.number * 60,
                                420,
                              )}ms`,
                            } as CSSProperties
                          }
                        >
                          <span className={styles.rail} aria-hidden="true" />
                          <span
                            className={styles.node}
                            data-state={station.state}
                            aria-hidden="true"
                          >
                            {station.state === "done" ? (
                              <StationSeal starred={station.starred} />
                            ) : (
                              <span className={styles.nodeNumber}>
                                {String(station.number).padStart(2, "0")}
                              </span>
                            )}
                          </span>

                          <button
                            type="button"
                            className={styles.stationCard}
                            data-state={station.state}
                            data-selected={isSelected || undefined}
                            aria-pressed={isSelected}
                            aria-current={
                              station.state === "active" ? "step" : undefined
                            }
                            onClick={() => setPickedId(station.sectionId)}
                          >
                            <span className={styles.cardTop}>
                              <span className={styles.cardHeadings}>
                                <span className={styles.stationIndex}>
                                  المحطة {String(station.number).padStart(2, "0")}
                                </span>
                                <span className={styles.stationTitle}>
                                  {station.title}
                                </span>
                              </span>
                              <span
                                className={styles.statePill}
                                data-state={station.state}
                              >
                                {stationStatusLabel(station.state)}
                              </span>
                            </span>

                            <StationMarks steps={station.steps} />

                            <span className={styles.cardHint}>
                              {station.state === "done"
                                ? station.starred
                                  ? "عاش يا بطل — نجمة إجادة."
                                  : "الخطوات المنشورة كلها خلصت."
                                : station.state === "active"
                                  ? "المحطة المفتوحة دلوقتي — كمّل من التفاصيل."
                                  : hint}
                            </span>
                          </button>

                          {isSelected && (
                            <div className={styles.inlineDetail}>
                              <StationDetail
                                station={station}
                                stations={stations}
                                courseId={courseId}
                                excellenceThreshold={excellenceThreshold}
                                linkForTask={linkForTask}
                              />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <aside className={styles.detailPanel} aria-label="تفاصيل المحطة">
        <div className={styles.detailSticky}>
          {selected ? (
            <StationDetail
              station={selected}
              stations={stations}
              courseId={courseId}
              excellenceThreshold={excellenceThreshold}
              linkForTask={linkForTask}
            />
          ) : (
            <div className={styles.detailCard}>
              <p className={styles.detailCopy}>اختار محطة من الخريطة.</p>
            </div>
          )}
        </div>
      </aside>
    </section>
  );
}
