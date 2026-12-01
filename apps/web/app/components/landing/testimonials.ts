export type Rating = 1 | 2 | 3 | 4 | 5;

export interface Testimonial {
  id: string;
  /** Real testimonial text; do not "fix" student wording. */
  text: string;
  /** Real author name as supplied; no invented role/avatar/date. */
  author: string;
  /** Optional integer 1–5 rating supplied by that student. */
  rating?: Rating;
}

/** First three real student testimonials, supplied with explicit 5/5 ratings. */
export const testimonials: readonly Testimonial[] = [
  {
    id: "omar",
    text: "المنصة رائعة و مفيدة و متميزة و ألوانها واضحة و system are distictive  و مفيدة للطلاب و المدرسين 🤩🤯",
    author: "عمر",
    rating: 5,
  },
  {
    id: "nour",
    text: "بجد حبيت فكرة المنصة وطريقة تنظيمها \nواضح إن فيه اهتمام بتقديم تجربة تعليمية متكاملة تجمع بين الدروس والواجبات والاختبارات في مكان واحد وخصوصًا فكرة التقييم الذكي للإجابات مع الاحتفاظ بدور المدرس في المراجعة والاعتماد\n كمان التصميم بسيط ومريح والتنقل بين الأقسام واضحفكرة جميلة ومفيدة جدًا لطلاب الثانوية العامة وبالتوفيق في تطوير سند وتحقيق انتشار أكبر",
    author: "نور",
    rating: 5,
  },
  {
    id: "hamza",
    text: "ما شاء الله شغل عال\nكله بيرفكت مفيش تعديل",
    author: "حمزه",
    rating: 5,
  },
];

export interface RatingSummary {
  /** Arithmetic mean over rated items only. 0 when count is 0. */
  average: number;
  /** Number of valid 1–5 integer ratings. */
  count: number;
}

export type RatingsInput = ReadonlyArray<{ rating?: number | null } | Pick<Testimonial, "rating">>;

function isValidRating(value: unknown): value is Rating {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

/** Summarize real ratings. Missing/unknown values are ignored, never invented. */
export function summarizeRatings(items: RatingsInput): RatingSummary {
  let total = 0;
  let count = 0;
  for (const item of items) {
    const rating = (item as { rating?: unknown })?.rating;
    if (!isValidRating(rating)) continue;
    total += rating;
    count += 1;
  }
  return { average: count > 0 ? total / count : 0, count };
}

export interface RatingDistributionBucket {
  rating: Rating;
  count: number;
  /** count / rated count * 100. */
  percentage: number;
}

/** Distribution from real ratings, ordered 5★→1★. Not rendered until threshold. */
export function ratingDistribution(items: RatingsInput): RatingDistributionBucket[] {
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  for (const item of items) {
    const rating = (item as { rating?: unknown })?.rating;
    if (!isValidRating(rating)) continue;
    counts[rating] += 1;
    total += 1;
  }
  return ([5, 4, 3, 2, 1] as Rating[]).map((rating) => ({
    rating,
    count: counts[rating],
    percentage: total > 0 ? (counts[rating] / total) * 100 : 0,
  }));
}

/** Show distribution only once enough real ratings exist. */
export const RATING_DISTRIBUTION_MIN_COUNT = 10;
