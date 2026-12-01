import { useLang } from "@/app/components/landing/i18n";
import { catalogCopy } from "../lib/copy";
import { ProgressRing } from "./ProgressRing";

export interface CardProgress {
  progressPct: number;
  nextLessonState: "open" | "locked";
  nextLessonTitle: string | null;
  completed: boolean;
}

export function CourseProgression({
  examsCount,
  assignmentsCount = 0,
  enrolled,
}: {
  examsCount: number;
  assignmentsCount?: number;
  enrolled?: CardProgress | null;
}) {
  const { lang } = useLang();
  const copy = catalogCopy(lang);

  if (enrolled) {
    return (
      <div className="cat-progression cat-progression-enrolled" aria-label={copy.progressionLabel}>
        <ProgressRing pct={enrolled.progressPct} label={copy.progress} size={32} />
        <span className="cat-progression-text">
          {enrolled.completed
            ? copy.completed
            : enrolled.nextLessonTitle
              ? `${copy.nextLesson}: ${enrolled.nextLessonTitle}`
              : enrolled.nextLessonState === "locked"
                ? copy.locked
                : copy.open}
        </span>
      </div>
    );
  }

  // Static, labeled illustration of the real rule; shown only when the course
  // actually has published assignment + exam lessons. Nothing is claimed per-student.
  if (assignmentsCount <= 0 || examsCount <= 0) {
    return (
      <div className="cat-progression cat-progression-empty" aria-label={copy.progressionLabel}>
        <span>{copy.noExams}</span>
      </div>
    );
  }

  return (
    <ol className="cat-progression cat-progression-steps" aria-label={copy.progressionLabel}>
      <li><span className="cat-step-num" aria-hidden="true">1</span>{copy.ruleAssignment}</li>
      <li><span className="cat-step-num" aria-hidden="true">2</span>{copy.ruleExam}</li>
      <li><span className="cat-step-num" aria-hidden="true">3</span>{copy.ruleNext}</li>
    </ol>
  );
}
