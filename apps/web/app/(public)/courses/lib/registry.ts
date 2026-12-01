import type { CourseStructure, PublicCatalogCourse, PublicCourseCard } from "../../../lib/api";

/** The public subject registry for /courses.
 *
 * `id` is the stored `courses.subject` value. Labels/colors/icons are UI
 * metadata only; we never infer `subject` from a course title. Unknown real
 * values fall back to a neutral style and show the raw value.
 *
 * Six colors come from the landing-page subjects. Biology and Science are the
 * two new accessible colors; this page's registry keeps them local to the
 * catalog and does not alter the landing tokens.
 */
export type SubjectIconKey =
  | "arabic"
  | "math"
  | "science"
  | "physics"
  | "chemistry"
  | "biology"
  | "english"
  | "cs"
  | "other";

export interface SubjectMeta {
  id: string;
  labelAr: string;
  labelEn: string;
  accent: string;
  accentSoft: string;
  icon: SubjectIconKey;
  /** Applicable school stages for this subject. */
  stages: Array<"prep" | "secondary" | "all">;
}

export const SUBJECT_REGISTRY: readonly SubjectMeta[] = [
  { id: "arabic", labelAr: "اللغة العربية", labelEn: "Arabic", accent: "#047857", accentSoft: "#ecfdf5", icon: "arabic", stages: ["all"] },
  { id: "mathematics", labelAr: "الرياضيات", labelEn: "Mathematics", accent: "#4F46E5", accentSoft: "#eef2ff", icon: "math", stages: ["all"] },
  { id: "science", labelAr: "علوم", labelEn: "Science", accent: "#6B21A8", accentSoft: "#f5f3ff", icon: "science", stages: ["prep", "secondary"], },
  { id: "physics", labelAr: "الفيزياء", labelEn: "Physics", accent: "#0891B2", accentSoft: "#ecfeff", icon: "physics", stages: ["secondary"] },
  { id: "chemistry", labelAr: "الكيمياء", labelEn: "Chemistry", accent: "#0F766E", accentSoft: "#f0fdfa", icon: "chemistry", stages: ["secondary"] },
  { id: "biology", labelAr: "الأحياء", labelEn: "Biology", accent: "#9D174D", accentSoft: "#fdf2f8", icon: "biology", stages: ["secondary"] },
  { id: "english", labelAr: "اللغة الإنجليزية", labelEn: "English", accent: "#B45309", accentSoft: "#fffbeb", icon: "english", stages: ["all"] },
  { id: "computer-science", labelAr: "الحاسب والبرمجة", labelEn: "Computer Science", accent: "#4D7C0F", accentSoft: "#f7fee7", icon: "cs", stages: ["all"] },
];

export const NEUTRAL_SUBJECT: SubjectMeta = {
  id: "__unclassified",
  labelAr: "غير مصنف",
  labelEn: "Unclassified",
  accent: "#5b6270",
  accentSoft: "#f1ece4",
  icon: "other",
  stages: ["all"],
};

export function subjectMeta(value: string | null | undefined): SubjectMeta {
  if (!value) return NEUTRAL_SUBJECT;
  return SUBJECT_REGISTRY.find((s) => s.id === value) ?? { ...NEUTRAL_SUBJECT, id: value, labelAr: value, labelEn: value };
}

export function subjectLabel(value: string | null | undefined, lang: "ar" | "en"): string {
  const meta = subjectMeta(value);
  return lang === "ar" ? meta.labelAr : meta.labelEn;
}

/** Display mapping for real grade keys; never parses grade out of titles. */
const GRADE_META: Record<string, { ar: string; en: string; numeral?: string; stage: "prep" | "secondary" | null }> = {
  "prep-1": { ar: "الأول الإعدادي", en: "Preparatory 1", numeral: "١", stage: "prep" },
  "prep-2": { ar: "الثاني الإعدادي", en: "Preparatory 2", numeral: "٢", stage: "prep" },
  "prep-3": { ar: "الثالث الإعدادي", en: "Preparatory 3", numeral: "٣", stage: "prep" },
  "الأول الإعدادي": { ar: "الأول الإعدادي", en: "Preparatory 1", numeral: "١", stage: "prep" },
  "الثاني الإعدادي": { ar: "الثاني الإعدادي", en: "Preparatory 2", numeral: "٢", stage: "prep" },
  "الثالث الإعدادي": { ar: "الثالث الإعدادي", en: "Preparatory 3", numeral: "٣", stage: "prep" },
  "sec-1": { ar: "أولى ثانوي", en: "Secondary 1", numeral: "١", stage: "secondary" },
  "أولى ثانوي": { ar: "أولى ثانوي", en: "Secondary 1", numeral: "١", stage: "secondary" },
  "sec-2": { ar: "تانية ثانوي", en: "Secondary 2", numeral: "٢", stage: "secondary" },
  "تانية ثانوي": { ar: "تانية ثانوي", en: "Secondary 2", numeral: "٢", stage: "secondary" },
  "bac-1": { ar: "أولى بكالوريا", en: "Baccalaureate 1", numeral: "١", stage: "secondary" },
  "أولى بكالوريا": { ar: "أولى بكالوريا", en: "Baccalaureate 1", numeral: "١", stage: "secondary" },
  "bac-2": { ar: "تانية بكالوريا", en: "Baccalaureate 2", numeral: "٢", stage: "secondary" },
  "تانية بكالوريا": { ar: "تانية بكالوريا", en: "Baccalaureate 2", numeral: "٢", stage: "secondary" },
};

export function gradeLabel(value: string | null | undefined, lang: "ar" | "en"): string | null {
  if (!value) return null;
  const meta = GRADE_META[value];
  if (!meta) return value; // a real but unknown value; never invent a stage
  return lang === "ar" ? meta.ar : meta.en;
}

export function gradeNumeral(value: string | null | undefined): string | null {
  if (!value) return null;
  return GRADE_META[value]?.numeral ?? null;
}

export function gradeStage(value: string | null | undefined): "prep" | "secondary" | null {
  if (!value) return null;
  return GRADE_META[value]?.stage ?? null;
}

const LEVEL_META: Record<string, { ar: string; en: string }> = {
  BEGINNER: { ar: "مبتدئ", en: "Beginner" },
  INTERMEDIATE: { ar: "متوسط", en: "Intermediate" },
  ADVANCED: { ar: "متقدم", en: "Advanced" },
  beginner: { ar: "مبتدئ", en: "Beginner" },
  intermediate: { ar: "متوسط", en: "Intermediate" },
  advanced: { ar: "متقدم", en: "Advanced" },
  prep: { ar: "إعدادي", en: "Preparatory" },
  secondary: { ar: "ثانوي", en: "Secondary" },
  secondary_level: { ar: "ثانوي", en: "Secondary" },
};

export function levelLabel(value: string | null | undefined, lang: "ar" | "en"): string | null {
  if (!value) return null;
  const meta = LEVEL_META[value];
  return meta ? (lang === "ar" ? meta.ar : meta.en) : value;
}

const TERM_META: Record<string, { ar: string; en: string }> = {
  "term-1": { ar: "الترم الأول", en: "Term 1" },
  "term-2": { ar: "الترم الثاني", en: "Term 2" },
  term: { ar: "ترم", en: "Term" },
  month: { ar: "مسار شهر", en: "Month track" },
  "term-1-2": { ar: "ترم + شهر", en: "Term + month" },
};

export function termLabel(value: string | null | undefined, lang: "ar" | "en"): string | null {
  if (!value) return null;
  const meta = TERM_META[value];
  return meta ? (lang === "ar" ? meta.ar : meta.en) : value;
}

export function languageLabel(value: string | null | undefined, lang: "ar" | "en"): string {
  if (!value) return lang === "ar" ? "غير محدد" : "Unspecified";
  const v = value.toLowerCase();
  if (v === "ar" || v === "arabic") return lang === "ar" ? "عربي" : "Arabic";
  if (v === "en" || v === "english") return lang === "ar" ? "إنجليزي" : "English";
  return value;
}

export type AnyCourse = PublicCatalogCourse | PublicCourseCard | CourseStructure["course"];

export function courseSubject(course: AnyCourse): string | null {
  return (course as PublicCatalogCourse).subject ?? null;
}

export function courseTerm(course: AnyCourse): string | null {
  return (course as PublicCatalogCourse).term ?? null;
}

export function courseGrade(course: AnyCourse): string | null {
  return (course as PublicCatalogCourse).grade ?? null;
}
