export type Rating = 1 | 2 | 3 | 4 | 5;

export interface Testimonial {
  id: string;
  /** Real testimonial text; do not "fix" student wording. */
  text: string;
  /** Real author name as supplied; no invented role/avatar/date. */
  author: string;
  /** Optional integer 1–5 rating supplied by that student. */
  rating?: Rating;
  /** Manual ordering field; lower numbers render first. */
  order: number;
}

/** Real student testimonials; supplied words are preserved and each has an explicit 5/5 rating. */
export const testimonials: readonly Testimonial[] = [
  {
    id: "omar",
    order: 1,
    text: "المنصة رائعة و مفيدة و متميزة و ألوانها واضحة و system are distictive  و مفيدة للطلاب و المدرسين 🤩🤯",
    author: "عمر",
    rating: 5,
  },
  {
    id: "nour",
    order: 2,
    text: "بجد حبيت فكرة المنصة وطريقة تنظيمها \nواضح إن فيه اهتمام بتقديم تجربة تعليمية متكاملة تجمع بين الدروس والواجبات والاختبارات في مكان واحد وخصوصًا فكرة التقييم الذكي للإجابات مع الاحتفاظ بدور المدرس في المراجعة والاعتماد\n كمان التصميم بسيط ومريح والتنقل بين الأقسام واضحفكرة جميلة ومفيدة جدًا لطلاب الثانوية العامة وبالتوفيق في تطوير سند وتحقيق انتشار أكبر",
    author: "نور",
    rating: 5,
  },
  {
    id: "hamza",
    order: 3,
    text: "المنصة جميلة جدًا للأمانة وسهلة التعامل، والتصميم والألوان ما شاء الله شغل عالي. وفكرة التصحيح الذكي للمقالي مع مراجعة المدرس فكرة حلوة جدًا، هتساعدني مش بس أعرف الإجابة دي غلط أو صح، كمان هعرف أنا غلطت في إيه ومحتاج أركز في إيه وأنا بذاكر الدرس.",
    author: "حمزة أشرف",
    rating: 5,
  },
  {
    id: "makl",
    order: 4,
    text: "المنصة ممتازة جدًا ومفيش اختلاف عن بقية المنصات، بجد حلوة أوي، وأنا اخترت مدرس وجربت أحضر معاه والمنصة جميلة جدًا.",
    author: "مالك",
    rating: 5,
  },
  {
    id: "mustafa-yasser",
    order: 5,
    text: "المنصة بجد جميلة جدًا ما شاء الله، وتجربة الاستخدام وتصميم الواجهة (UI/UX) تحفة جدًا، تسلم إيدك.",
    author: "مصطفى ياسر",
    rating: 5,
  },
  {
    id: "mohamed-tariq",
    order: 6,
    text: "بسم الله ما شاء الله، المنصة شكلها وتصميمها كويس جدًا، والخط المستخدم فيها وكل حاجة منظمة ومريحة جدًا.",
    author: "محمد طارق",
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

/** Hide extras behind "Show all" only above this many real testimonials. */
export const TESTIMONIALS_COLLAPSE_MIN_COUNT = 9;

/** 12-column grid; card width is derived from real text length, clamped to readable spans. */
export const TESTIMONIAL_MIN_SPAN = 3;
export const TESTIMONIAL_MAX_SPAN = 12;
export const TESTIMONIAL_FULL_WIDTH_LENGTH = 600;

export function testimonialCardSpan(text: string): number {
  const length = Array.from(text.replace(/\s/g, "")).length;
  const span = Math.ceil((length / TESTIMONIAL_FULL_WIDTH_LENGTH) * TESTIMONIAL_MAX_SPAN);
  return Math.min(TESTIMONIAL_MAX_SPAN, Math.max(TESTIMONIAL_MIN_SPAN, span));
}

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
