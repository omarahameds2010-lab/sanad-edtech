import type { CurriculumTask } from "./curriculum";
import { taskFinished, taskHref } from "./curriculum";

/**
 * Station-map model over the server curriculum.
 *
 * A station is one authored section. Its three marks are the section's own
 * lesson / homework / exam tasks. Nothing here invents a status: completion
 * is `taskFinished()` for every task in the section, and that helper reads
 * only the student-lesson, assignment and exam payloads returned by the API.
 */

export type StationStepKind = "lesson" | "homework" | "exam";

export type StationStepState =
  "done" | "current" | "upcoming" | "locked" | "missing";

export type StationState = "done" | "active" | "upcoming";

export interface StationStep {
  kind: StationStepKind;
  label: string;
  tasks: CurriculumTask[];
  /** True only when at least one task exists and every task is finished. */
  done: boolean;
  state: StationStepState;
}

export interface StationCta {
  label: string;
  href: string;
  task: CurriculumTask;
}

/** Scores the server actually recorded for a station's homework and exam. */
export interface StationScore {
  homework: number | null;
  exam: number | null;
  /**
   * The average of both best scores when both exist; otherwise the single
   * recorded score. Null means nothing has been graded yet.
   */
  best: number | null;
  basis: "average" | "single" | null;
}

export interface Station {
  sectionId: string;
  title: string;
  orderIndex: number;
  number: number;
  steps: StationStep[];
  tasks: CurriculumTask[];
  totalCount: number;
  finishedCount: number;
  state: StationState;
  /** The station has all three authored steps, not only a preview. */
  isFull: boolean;
  currentStep: StationStep | null;
  currentTask: CurriculumTask | null;
  cta: StationCta | null;
  /** Real homework/exam bests; never estimated from the UI. */
  score: StationScore;
  /** True only for a completed station whose real average meets the course threshold. */
  starred: boolean;
}

export interface StationGroup {
  key: string;
  label: string;
  stations: Station[];
}

const STEP_ORDER: StationStepKind[] = ["lesson", "homework", "exam"];

const STEP_LABELS: Record<StationStepKind, string> = {
  lesson: "الدرس",
  homework: "الواجب",
  exam: "الامتحان",
};

const GROUP_ORDINALS = [
  "الأول",
  "الثاني",
  "الثالث",
  "الرابع",
  "الخامس",
  "السادس",
  "السابع",
  "الثامن",
  "التاسع",
  "العاشر",
];

function stepKind(type: string): StationStepKind {
  if (type === "ASSIGNMENT") return "homework";
  if (type === "EXAM" || type === "QUIZ") return "exam";
  return "lesson";
}

function isOpen(task: CurriculumTask): boolean {
  return (
    task.lesson.lockStatus !== "LOCKED" &&
    task.lesson.lockStatus !== "EXPIRED"
  );
}

/**
 * The minute shown on the current-station CTA. It comes from the server's
 * saved video position, rounds down to the minute the student has reached and
 * never appears for a completed or untouched video.
 */
export function resumeMinute(task: CurriculumTask): number | null {
  const progress = task.details?.studentLesson?.progress;
  if (!progress || progress.completed) return null;
  if (
    progress.lastPosition === null ||
    progress.lastPosition === undefined ||
    progress.lastPosition <= 0
  ) {
    return null;
  }
  return Math.max(1, Math.floor(progress.lastPosition / 60));
}

export function stationCtaLabel(
  task: CurriculumTask,
  kind: StationStepKind,
): string {
  if (kind === "lesson") {
    const minute = resumeMinute(task);
    return minute ? `كمّل من الدقيقة ${minute}` : "ابدأ الدرس";
  }

  if (kind === "homework") {
    return task.details?.assignmentView?.activeSubmission
      ? "كمّل الواجب"
      : "افتح الواجب";
  }

  return task.details?.examView?.activeAttempt
    ? "كمّل الامتحان"
    : "ابدأ الامتحان";
}

export function stationStatusLabel(state: StationState): string {
  if (state === "done") return "خلصت";
  if (state === "active") return "انت هنا";
  return "المحطة الجاية";
}

export function stationCountLabel(count: number): string {
  if (count === 1) return "محطة واحدة";
  if (count === 2) return "محطتان";
  if (count >= 3 && count <= 10) return `${count} محطات`;
  return `${count} محطة`;
}

/** Product default; the course can override it (0-100). */
export const DEFAULT_EXCELLENCE_THRESHOLD = 85;

export function normalizeExcellenceThreshold(
  value?: number | null,
): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return DEFAULT_EXCELLENCE_THRESHOLD;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

function taskBestScore(
  task: CurriculumTask,
  kind: StationStepKind,
): number | null {
  const value =
    kind === "homework"
      ? task.details?.assignmentView?.bestScore
      : kind === "exam"
        ? task.details?.examView?.bestScore
        : null;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function stepBestScore(step: StationStep | null): number | null {
  if (!step) return null;
  const scores = step.tasks
    .map((task) => taskBestScore(task, step.kind))
    .filter((score): score is number => score !== null);
  return scores.length > 0 ? Math.max(...scores) : null;
}

/** `84%` or `84.5%`, never a guessed value. */
export function formatStationScore(value: number | null): string | null {
  if (value === null) return null;
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`;
}

export function stationStarCount(stations: Station[]): number {
  return stations.filter((station) => station.starred).length;
}

export function starCountLabel(count: number): string {
  if (count === 1) return "نجمة واحدة";
  if (count === 2) return "نجمتان";
  if (count >= 3 && count <= 10) return `${count} نجوم`;
  return `${count} نجمة`;
}

export function stationGroupLabel(index: number): string {
  const ordinal = GROUP_ORDINALS[index];
  return ordinal ? `الباب ${ordinal}` : `الباب ${index + 1}`;
}

/**
 * Groups the map into mobile doors. A short course stays as one unlabeled
 * group; only courses longer than one door get generated chapter labels.
 */
export function stationGroups(
  stations: Station[],
  size = 4,
): StationGroup[] {
  const width = Math.max(2, size);
  if (stations.length <= width) {
    return [{ key: "all", label: "", stations }];
  }

  const groups: StationGroup[] = [];
  for (let index = 0; index < stations.length; index += width) {
    groups.push({
      key: `door-${index / width + 1}`,
      label: stationGroupLabel(index / width),
      stations: stations.slice(index, index + width),
    });
  }
  return groups;
}

export function previousStationHint(
  stations: Station[],
  index: number,
): string {
  if (index <= 0) return "ابدأ من أول محطة في المسار.";
  const previous = stations[index - 1];
  if (!previous || previous.state === "done") {
    return "المحطة دي في الترتيب بعد اللي قبلها.";
  }

  const pending = previous.currentStep;
  if (pending?.kind === "homework") {
    return "حل واجب المحطة اللي قبلها.";
  }
  if (pending?.kind === "exam") {
    return "خلّص امتحان المحطة اللي قبلها.";
  }
  if (pending?.kind === "lesson") {
    return "كمّل درس المحطة اللي قبلها.";
  }
  return "كمّل المحطة اللي قبلها.";
}

/**
 * Builds the whole map from the enriched curriculum. `hrefForTask` lets the
 * teacher preview reuse the same map with preview destinations.
 * `options.excellenceThreshold` is the course's star threshold; it defaults to
 * the product value and is never read from the client's local state.
 */
export interface BuildStationOptions {
  excellenceThreshold?: number | null;
}

export function buildStations(
  tasks: CurriculumTask[],
  courseId: string,
  hrefForTask?: (task: CurriculumTask) => string | null,
  options: BuildStationOptions = {},
): Station[] {
  const excellenceThreshold = normalizeExcellenceThreshold(
    options.excellenceThreshold,
  );
  const bySection = new Map<string, CurriculumTask[]>();
  const sectionOrder: string[] = [];

  for (const task of tasks) {
    const list = bySection.get(task.sectionId);
    if (list) {
      list.push(task);
    } else {
      bySection.set(task.sectionId, [task]);
      sectionOrder.push(task.sectionId);
    }
  }

  const hrefOf = (task: CurriculumTask): string | null =>
    hrefForTask ? hrefForTask(task) : taskHref(task, courseId);

  const stations: Station[] = sectionOrder.map((sectionId, index) => {
    const stationTasks = bySection.get(sectionId) ?? [];
    const first = stationTasks[0];
    const steps = STEP_ORDER.map((kind): StationStep => {
      const matching = stationTasks.filter(
        (task) => stepKind(task.lesson.type) === kind,
      );
      return {
        kind,
        label: STEP_LABELS[kind],
        tasks: matching,
        done: matching.length > 0 && matching.every(taskFinished),
        state: "missing",
      };
    });

    const finishedCount = stationTasks.filter(taskFinished).length;
    const done =
      stationTasks.length > 0 && finishedCount === stationTasks.length;

    const homeworkBest = stepBestScore(
      steps.find((step) => step.kind === "homework") ?? null,
    );
    const examBest = stepBestScore(
      steps.find((step) => step.kind === "exam") ?? null,
    );
    const bothScored = homeworkBest !== null && examBest !== null;
    const best =
      homeworkBest !== null && examBest !== null
        ? (homeworkBest + examBest) / 2
        : (homeworkBest ?? examBest);
    const score: StationScore = {
      homework: homeworkBest,
      exam: examBest,
      best,
      basis: bothScored ? "average" : best !== null ? "single" : null,
    };

    return {
      sectionId,
      title: first?.sectionTitle || `محطة ${index + 1}`,
      orderIndex: first?.sectionOrderIndex ?? index,
      number: index + 1,
      steps,
      tasks: stationTasks,
      totalCount: stationTasks.length,
      finishedCount,
      state: done ? "done" : "upcoming",
      isFull: steps.every((step) => step.tasks.length > 0),
      currentStep: null,
      currentTask: null,
      cta: null,
      score,
      starred:
        done &&
        bothScored &&
        best !== null &&
        best >= excellenceThreshold,
    };
  });

  stations.sort((a, b) => a.orderIndex - b.orderIndex);
  stations.forEach((station, index) => {
    station.number = index + 1;
  });

  const activeIndex = stations.findIndex((station) => station.state !== "done");
  stations.forEach((station, index) => {
    if (station.state !== "done") {
      station.state = index === activeIndex ? "active" : "upcoming";
    }
  });

  for (const station of stations) {
    const active = station.state === "active";
    const upcoming = station.state === "upcoming";
    let foundCurrent = false;

    for (const step of station.steps) {
      if (step.tasks.length === 0) {
        step.state = "missing";
        continue;
      }
      if (step.done) {
        step.state = "done";
        continue;
      }

      const hasOpenTask = step.tasks.some(isOpen);
      if (active && !foundCurrent) {
        step.state = hasOpenTask ? "current" : "locked";
        foundCurrent = true;
        station.currentStep = step;
      } else if (upcoming) {
        step.state = hasOpenTask ? "upcoming" : "locked";
      } else {
        step.state = "upcoming";
      }
    }

    if (active && station.currentStep) {
      const pending = station.currentStep.tasks.filter(
        (task) => !taskFinished(task),
      );
      const openTask = pending.find(isOpen) ?? null;
      station.currentTask = openTask;
      if (openTask) {
        const href = hrefOf(openTask);
        if (href) {
          station.cta = {
            label: stationCtaLabel(openTask, station.currentStep.kind),
            href,
            task: openTask,
          };
        }
      }
    }

    // Keep the current station selection meaningful when a station has no
    // open task: the detail panel shows the server's own lock guidance.
    if (active && !station.currentStep) {
      station.currentStep =
        station.steps.find((step) => step.tasks.length > 0) ?? null;
    }
  }

  return stations;
}
