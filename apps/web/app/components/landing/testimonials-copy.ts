export type TestimonialsLang = "ar" | "en";

const ar = {
  title: "أراء طلاب حقيقيين",
  lead: "كلام الطلاب من غير تعديل، ومع التقييم اللي ادوه بأنفسهم.",
  summaryLabel: "التقييم العام",
  fromReviews: "من {count} تقييمات",
  distributionTitle: "توزيع النجوم",
  starAria: "التقييم {value} من 5",
  outOf: "من 5",
  bucketLabel: "{rating} نجوم",
  readOnly: "تقييمات للقراءة فقط",
  showAll: "عرض الكل / Show all",
  scrollableListLabel: "قائمة آراء الطلاب",
};

const en: typeof ar = {
  title: "Real student voices",
  lead: "Unedited student words with the rating each student gave.",
  summaryLabel: "Overall rating",
  fromReviews: "from {count} ratings",
  distributionTitle: "Star distribution",
  starAria: "Rating {value} out of 5",
  outOf: "out of 5",
  bucketLabel: "{rating} stars",
  readOnly: "Read-only ratings",
  showAll: "عرض الكل / Show all",
  scrollableListLabel: "Student testimonials",
};

export const testimonialsCopy = { ar, en } as const;
export type TestimonialsCopy = typeof ar;

export function testimonialsCopyFor(lang: TestimonialsLang): TestimonialsCopy {
  return lang === "ar" ? ar : en;
}

export function formatRating(value: number, lang: TestimonialsLang): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatCount(value: number, lang: TestimonialsLang): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en").format(value);
}

export function replaceCount(template: string, count: number, lang: TestimonialsLang): string {
  return template.replace("{count}", formatCount(count, lang));
}
