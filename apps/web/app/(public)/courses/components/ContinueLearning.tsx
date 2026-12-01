import Link from "next/link";
import { useLang } from "@/app/components/landing/i18n";
import type { PublicCatalogCourse } from "@/app/lib/api";
import { catalogCopy } from "../lib/copy";
import { toCourseCardViewModel } from "../lib/view-model";
import { subjectMeta } from "../lib/registry";
import { CourseCover } from "./CourseCover";
import { ProgressRing } from "./ProgressRing";

export interface ContinueLearningData {
  course: PublicCatalogCourse;
  courseId: string;
  progressPct: number;
  completed: boolean;
  nextLessonTitle: string | null;
  nextLessonState: "open" | "locked";
}

export function ContinueLearning({ data }: { data: ContinueLearningData }) {
  const { lang } = useLang();
  const copy = catalogCopy(lang);
  const vm = toCourseCardViewModel(data.course, lang);
  const subject = subjectMeta(data.course.subject);
  return (
    <article className="cat-continue" aria-label={copy.continueLearning}>
      <div className="cat-continue-cover">
        <CourseCover subject={subject} numeral={vm.coverNumeral} gradeLabel={vm.gradeLabel} levelLabel={vm.levelLabel} lang={lang} thumbnailUrl={data.course.thumbnailUrl} title={vm.title} />
      </div>
      <div className="cat-continue-body">
        <p className="cat-eyebrow">{copy.continueLearning}</p>
        <h2>{vm.title}</h2>
        {vm.teacherName ? <p className="cat-continue-teacher">{vm.teacherName}</p> : null}
        <div className="cat-continue-progress">
          <ProgressRing pct={data.progressPct} label={copy.progress} size={44} />
          <div>
            <p>{data.completed ? copy.completed : `${copy.progress}: ${data.progressPct.toLocaleString(lang === "ar" ? "ar-EG" : "en")}${lang === "ar" ? "٪" : "%"}`}</p>
            <p className="cat-continue-next">
              {data.nextLessonTitle ? `${copy.yourNext}: ${data.nextLessonTitle}` : data.nextLessonState === "locked" ? copy.locked : copy.open}
            </p>
          </div>
        </div>
      </div>
      <Link className="cat-continue-cta" href={`/student/courses/${data.courseId}`}>{data.completed ? copy.completed : copy.continueCta}</Link>
    </article>
  );
}

export function GuestRuleStrip() {
  const { lang } = useLang();
  const copy = catalogCopy(lang);
  return (
    <aside className="cat-guest-rule" aria-label={copy.guestRuleTitle}>
      <div><strong>{copy.guestRuleTitle}</strong><p>{copy.guestRuleBody}</p></div>
      <ol className="cat-rule-steps">
        <li>{copy.ruleAssignment} → {copy.ruleExam}</li>
        <li>{copy.ruleExam} → {copy.ruleNext}</li>
      </ol>
    </aside>
  );
}
