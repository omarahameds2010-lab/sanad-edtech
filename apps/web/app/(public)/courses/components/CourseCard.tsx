import Link from "next/link";
import { useLang } from "@/app/components/landing/i18n";
import type { PublicCatalogCourse } from "@/app/lib/api";
import { catalogCopy } from "../lib/copy";
import { toCourseCardViewModel, lessonsCountLabel, examsCountLabel } from "../lib/view-model";
import { CourseCover } from "./CourseCover";
import { CourseProgression, type CardProgress } from "./CourseProgression";
import { teacherPhotoSrc } from "@/app/lib/teacher-photos";

export function CourseCard({
  course,
  enrolled,
  className = "",
  shelf = false,
  eager = false,
}: {
  course: PublicCatalogCourse;
  enrolled?: CardProgress | null;
  className?: string;
  shelf?: boolean;
  eager?: boolean;
}) {
  const { lang } = useLang();
  const copy = catalogCopy(lang);
  const vm = toCourseCardViewModel(course, lang, copy.lead);
  const teacherPhoto = course.teacher ? teacherPhotoSrc(course.teacher) : null;
  const meta = [
    vm.lessonsCount > 0 ? lessonsCountLabel(vm.lessonsCount, lang) : null,
    vm.durationLabel,
    vm.termLabel,
  ].filter(Boolean) as string[];

  return (
    <Link
      href={vm.href}
      className={`cat-card${shelf ? " cat-card-shelf" : ""}${enrolled ? " cat-card-enrolled" : ""}${className ? ` ${className}` : ""}`}
      aria-label={`${vm.title} — ${copy.quickView}`}
      data-quickview-trigger="true"
      data-quickview-slug={vm.slug}
      prefetch={false}
      scroll={false}
    >
      <CourseCover
        subject={vm.subject}
        numeral={vm.coverNumeral}
        gradeLabel={vm.gradeLabel}
        levelLabel={vm.levelLabel}
        lang={lang}
        thumbnailUrl={course.thumbnailUrl}
        title={vm.title}
        loading={eager ? "eager" : "lazy"}
      />
      <div className="cat-card-body">
        <div className="cat-card-top">
          <span className="cat-subject-pill">
            <span className="cat-subject-dot" aria-hidden="true" />
            {lang === "ar" ? vm.subject.labelAr : vm.subject.labelEn}
          </span>
          {vm.gradeLabel ? <span className="cat-grade-chip">{vm.gradeLabel}</span> : null}
        </div>
        <h3 className="cat-card-title">{vm.title}</h3>
        <p className="cat-card-desc">{vm.shortDescription ?? copy.lead}</p>
        {vm.teacherName ? (
          <p className="cat-card-teacher">
            {teacherPhoto ? (
              <img className="cat-teacher-avatar object-cover object-top rounded-2xl" src={teacherPhoto} alt={vm.teacherName ?? ""} width={22} height={22} />
            ) : (
              <span className="cat-teacher-avatar" aria-hidden="true">{vm.teacherInitial}</span>
            )}
            <span className="cat-teacher-name">{vm.teacherName}</span>
          </p>
        ) : null}
        {meta.length > 0 ? <p className="cat-card-meta">{meta.join(" · ")}</p> : null}
        <CourseProgression examsCount={vm.examsCount} enrolled={enrolled} />
        <div className="cat-card-foot">
          <span className="cat-price">
            {enrolled ? <span className="cat-enrolled-label">{copy.enrolled}</span> : vm.isFree ? copy.free : vm.priceLabel}
          </span>
          <span className="cat-card-cta">{enrolled ? copy.continueCta : copy.viewDetails}</span>
        </div>
      </div>
    </Link>
  );
}

/** Exposed for tests / reuse; keeps meta construction pure. */
export function courseMetaLabels(course: PublicCatalogCourse, lang: "ar" | "en"): string[] {
  const vm = toCourseCardViewModel(course, lang);
  return [
    vm.lessonsCount > 0 ? lessonsCountLabel(vm.lessonsCount, lang) : null,
    vm.durationLabel,
    vm.termLabel,
    vm.examsCount > 0 ? examsCountLabel(vm.examsCount, lang) : null,
  ].filter(Boolean) as string[];
}
