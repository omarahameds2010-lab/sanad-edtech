import type { PublicCatalogCourse } from "@/app/lib/api";
import { countWord, durationLabel, priceLabel, type FormatLang } from "../../../lib/format";
import { gradeLabel, gradeNumeral, levelLabel, subjectMeta, termLabel, type SubjectMeta } from "./registry";

export interface CourseCardViewModel {
  id: string;
  slug: string;
  title: string;
  shortDescription: string | null;
  subject: SubjectMeta;
  grade: string | null;
  gradeLabel: string | null;
  gradeNumeral: string | null;
  termLabel: string | null;
  levelLabel: string | null;
  teacherName: string | null;
  teacherInitial: string | null;
  teacherId: string | null;
  isFree: boolean;
  priceLabel: string | null;
  lessonsCount: number;
  examsCount: number;
  assignmentsCount: number;
  durationMin: number;
  durationLabel: string | null;
  href: string;
  coverNumeral: string;
}

/** Pure mapping from the real API shape to the card. No fake fields. */
export function toCourseCardViewModel(
  course: PublicCatalogCourse,
  lang: FormatLang,
  fallbackDesc: string | null = null,
): CourseCardViewModel {
  const n = Number(course.price);
  const isFree = !Number.isFinite(n) || n <= 0;
  const subject = subjectMeta(course.subject);
  const gradeNum = gradeNumeral(course.grade);
  const durationMin = course.durationMin > 0 ? course.durationMin : 0;
  const teacherName = course.teacher?.name ?? null;
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    shortDescription: course.shortDescription ?? fallbackDesc,
    subject,
    grade: course.grade,
    gradeLabel: gradeLabel(course.grade, lang === "ar" ? "ar" : "en"),
    gradeNumeral: gradeNum,
    termLabel: termLabel(course.term, lang === "ar" ? "ar" : "en"),
    levelLabel: levelLabel(course.level, lang === "ar" ? "ar" : "en"),
    teacherName,
    teacherInitial: teacherName ? teacherName.trim().charAt(0).toUpperCase() : null,
    teacherId: course.teacher?.id ?? null,
    isFree,
    priceLabel: isFree ? null : priceLabel(course.price, course.currency, lang),
    lessonsCount: course.lessonsCount,
    examsCount: course.examsCount,
    assignmentsCount: course.assignmentsCount ?? 0,
    durationMin,
    durationLabel: durationMin > 0 ? durationLabel(durationMin * 60, lang) : null,
    href: `/courses/${course.slug}`,
    coverNumeral: gradeNum ?? subject.labelAr.charAt(0) ?? "ع",
  };
}

export function lessonsCountLabel(count: number, lang: FormatLang): string {
  return countWord(count, lang, "lesson");
}

export function examsCountLabel(count: number, lang: FormatLang): string {
  return countWord(count, lang, "exam");
}
