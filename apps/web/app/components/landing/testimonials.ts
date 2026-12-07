export type Rating = 1 | 2 | 3 | 4 | 5;

export interface TestimonialAuthor {
  /** Real name in Arabic as supplied. */
  ar: string;
  /** English version when supplied; otherwise render the Arabic name. */
  en?: string;
}

export interface TestimonialSchool {
  ar?: string;
  en?: string;
}

export interface Testimonial {
  id: string;
  /** Real testimonial text; do not "fix" student wording. */
  text: string;
  /** English version when supplied; otherwise render the original text. */
  textEn?: string;
  /** Real author name in Arabic + English; no invented role/avatar/date. */
  author: TestimonialAuthor;
  /** Optional subtitle/school shown elegantly next to or under the name. */
  school?: TestimonialSchool;
  /** Optional integer 1–5 rating supplied by that student. */
  rating?: Rating;
  /** Manual ordering field; lower numbers render first. */
  order: number;
}

/** Real student testimonials; supplied words are preserved. */
export const testimonials: readonly Testimonial[] = [
  {
    id: "mazen",
    order: 1,
    text: "اللهم بارك المنصة جميلة جدًا، وفكرة التقييم الذكي للإجابات باستخدام الذكاء الاصطناعي مع ترك المراجعة والتأكيد النهائي للمعلم أضافت قيمة حقيقية وزودت دقة النتائج، وتصميم الواجهة وتجربة المستخدم (UI/UX) ممتازين ومفيدين جدًا لطلاب الثانوية العامة والبكالوريا.",
    textEn:
      "Masha'Allah, the platform is truly impressive. Combining AI-powered smart evaluation with final teacher review and verification adds real value and increases result accuracy. The UI/UX is clean and well-crafted, making it super helpful for high school and Baccalaureate students.",
    author: { ar: "مازن أشرف", en: "Mazen Ashraf" },
    school: {
      ar: "طالب بالفرقة الرابعة · كلية الحاسبات والمعلومات",
      en: "4th Year Computer Science Student",
    },
  },
  {
    id: "omar",
    order: 2,
    text: "المنصة رائعة و مفيدة و متميزة و ألوانها واضحة و system are distictive  و مفيدة للطلاب و المدرسين 🤩🤯",
    textEn:
      "The platform is wonderful, useful, and distinctive; its colors are clear, the system is distinctive, and it is useful for students and teachers. 🤩🤯",
    author: { ar: "عمر أمين", en: "Omar Amin" },
    school: { ar: "طالب بالمرحلة الثانوية", en: "Secondary Stage Student" },
    rating: 5,
  },
  {
    id: "nour",
    order: 3,
    text: "بجد حبيت فكرة المنصة وطريقة تنظيمها \nواضح إن فيه اهتمام بتقديم تجربة تعليمية متكاملة تجمع بين الدروس والواجبات والاختبارات في مكان واحد وخصوصًا فكرة التقييم الذكي للإجابات مع الاحتفاظ بدور المدرس في المراجعة والاعتماد\n كمان التصميم بسيط ومريح والتنقل بين الأقسام واضح. فكرة جميلة ومفيدة جدًا لطلاب الثانوية العامة.",
    textEn:
      "I really loved the platform's concept and organization.\nIt's clear there's care in providing a complete educational experience that brings lessons, assignments, and exams together in one place, especially the smart grading of answers while keeping the teacher's role in review and approval.\nThe design is also simple and comfortable, navigation between sections is clear, and it's a lovely, very useful idea for secondary-school students.",
    author: { ar: "نور محمد", en: "Nour Mohamed" },
    school: { ar: "طالبة بالمرحلة الثانوية", en: "Secondary Stage Student" },
    rating: 5,
  },
  {
    id: "hamza",
    order: 4,
    text: "المنصة جميلة جدًا للأمانة وسهلة التعامل، والتصميم والألوان ما شاء الله شغل عالي. وفكرة التصحيح الذكي للمقالي مع مراجعة المدرس فكرة حلوة جدًا، هتساعدني مش بس أعرف الإجابة دي غلط أو صح، كمان هعرف أنا غلطت في إيه ومحتاج أركز في إيه وأنا بذاكر الدرس.",
    textEn:
      "Honestly, the platform is very beautiful and easy to use, and the design and colors are incredible. The smart essay grading combined with teacher review is a great idea; it will help me not just know whether this answer is wrong or right, but also see what I got wrong and what I need to focus on while studying the lesson.",
    author: { ar: "حمزة أشرف", en: "Hamza Ashraf" },
    school: {
      ar: "طالب بالصف الثاني البكالوريا",
      en: "2nd Year Baccalaureate Student",
    },
    rating: 5,
  },
  {
    id: "makl",
    order: 5,
    text: "المنصة ممتازة جدًا ومنافسة بقوة لأكبر المنصات التعليمية من حيث التنظيم وسهولة الاستخدام، وتجربة الحضور والمتابعة مع المدرس عليها سلسة جدًا.",
    textEn:
      "An excellent platform that rivals major educational platforms in organization and ease of use, making attending and following up with teachers seamless.",
    author: { ar: "مالك", en: "Malek" },
    school: {
      ar: "طالب بالصف الثاني الثانوي العام",
      en: "2nd Year High School Student",
    },
    rating: 5,
  },
  {
    id: "mustafa-yasser",
    order: 6,
    text: "المنصة بجد جميلة جدًا ما شاء الله، وتجربة الاستخدام وتصميم الواجهة (UI/UX) تحفة جدًا، تسلم إيدك.",
    textEn:
      "Masha'Allah, the platform is truly very beautiful, and the user experience and UI/UX design are amazing. Bless you.",
    author: { ar: "مصطفى ياسر", en: "Mostafa Yasser" },
    school: {
      ar: "طالب بالصف الثاني البكالوريا · مدرسة السعيدية الثانوية",
      en: "2nd Year Baccalaureate · El-Saeedia Secondary School",
    },
    rating: 5,
  },
  {
    id: "mohamed-tariq",
    order: 7,
    text: "بسم الله ما شاء الله، المنصة شكلها وتصميمها كويس جدًا، والخط المستخدم فيها وكل حاجة منظمة ومريحة جدًا.",
    textEn:
      "In the name of God, Masha'Allah, the platform's look and design are really good, and the font used in it, everything is organized and comfortable.",
    author: { ar: "محمد طارق", en: "Mohamed Tarek" },
    school: {
      ar: "طالب بالصف الثالث الثانوي",
      en: "3rd Year High School Student",
    },
    rating: 5,
  },
  {
    id: "abdulrahman-mohamed",
    order: 8,
    text: "ما شاء الله شغل عالي جدًا، التصميم وتجربة المستخدم (UI/UX) ممتازة ومريحة ومنظمة، وفكرة تصحيح المقالي بالذكاء الاصطناعي مع مراجعة المدرس ممتازة ومفيدة جدًا لطلاب ثانوي.",
    textEn:
      "Masha'Allah, truly high-level work. The UI/UX design is clean, comfortable, and well-organized, and the AI essay grading combined with teacher review is brilliant and super helpful for high school students.",
    author: { ar: "عبد الرحمن محمد", en: "Abdulrahman Mohamed" },
    school: {
      ar: "طالب بالصف الثالث الثانوي",
      en: "3rd Year High School Student",
    },
    rating: 5,
  },
  {
    id: "hossam-hassan",
    order: 9,
    text: "منصة جميلة ما شاء الله، كل حاجة موجودة وسهلة الوصول، والألوان كلها هادية ومريحة للعين، واسم جميل (سند).",
    textEn:
      "A wonderful platform, Masha'Allah. Everything is available and easy to access, the colors are calm and easy on the eyes, and 'Sanad' is a lovely name.",
    author: { ar: "حسام حسن", en: "Hossam Hassan" },
    school: {
      ar: "طالب بالصف الأول الثانوي",
      en: "1st Year High School Student",
    },
    rating: 5,
  },
  {
    id: "eyad-islam",
    order: 10,
    text: "منصة منظمة ومريحة جدًا في الاستخدام، وتجربة التعلم عليها سلسة وواضحة من أول دخول.",
    textEn:
      "A very well-organized and comfortable platform to use, with a smooth and clear learning experience right from the start.",
    author: { ar: "إياد إسلام", en: "Eyad Islam" },
    school: {
      ar: "طالب بالصف الثاني البكالوريا",
      en: "2nd Year Baccalaureate Student",
    },
    rating: 5,
  },
];

export interface RatingSummary {
  /** Arithmetic mean over rated items only. 0 when count is 0. */
  average: number;
  /** Number of valid 1–5 integer ratings. */
  count: number;
}

export type RatingsInput = ReadonlyArray<
  { rating?: number | null } | Pick<Testimonial, "rating">
>;

/** Hide extras behind "Show all" only above this many real testimonials. */
export const TESTIMONIALS_COLLAPSE_MIN_COUNT = 9;

/** 12-column grid; real text length controls columns only, never grid rows. */
export const TESTIMONIAL_GRID_COLUMNS = 12;
export const TESTIMONIAL_MIN_SPAN = 3;
export const TESTIMONIAL_MAX_SPAN = 6;
export const TESTIMONIAL_ROW_MAX_CARDS = 3;
export const TESTIMONIAL_LONG_CARD_LENGTH = 450;

export interface TestimonialGridCard {
  testimonial: Testimonial;
  span: number;
}

export type TestimonialGridRow = TestimonialGridCard[];

function testimonialLength(text: string): number {
  return Array.from(text.replace(/\s/g, "")).length;
}

function isVeryLongTestimonial(testimonial: Testimonial): boolean {
  return testimonialLength(testimonial.text) >= TESTIMONIAL_LONG_CARD_LENGTH;
}

function clampSpan(value: number): number {
  return Math.min(TESTIMONIAL_MAX_SPAN, Math.max(TESTIMONIAL_MIN_SPAN, value));
}

function spansForRow(row: readonly Testimonial[]): number[] {
  const count = row.length;
  const min = TESTIMONIAL_MIN_SPAN;
  const max = TESTIMONIAL_MAX_SPAN;
  const total = TESTIMONIAL_GRID_COLUMNS;
  const extra = total - count * min;
  const weights = row.map((testimonial) =>
    Math.max(1, testimonialLength(testimonial.text)),
  );
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const raw = weights.map((weight) => min + (weight / totalWeight) * extra);
  const spans = raw.map((value) => clampSpan(Math.floor(value)));
  let sum = spans.reduce((acc, value) => acc + value, 0);

  while (sum < total) {
    let best = -1;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < spans.length; i += 1) {
      if (spans[i] >= max) continue;
      const score = raw[i] - spans[i];
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best === -1) break;
    spans[best] += 1;
    sum += 1;
  }

  while (sum > total) {
    let best = -1;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = 0; i < spans.length; i += 1) {
      if (spans[i] <= min) continue;
      const score = raw[i] - spans[i];
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best === -1) break;
    spans[best] -= 1;
    sum -= 1;
  }

  return spans;
}

function packRow(row: readonly Testimonial[]): TestimonialGridRow {
  const spans = spansForRow(row);
  return row.map((testimonial, index) => ({ testimonial, span: spans[index] }));
}

/**
 * Greedy row packing: up to 3 cards per row, or 2 when a card is very long.
 * Every row gets exactly 12 columns, min 3 / max 6 per card. Rows stay `auto`.
 */
export function testimonialRows(
  items: readonly Testimonial[],
): TestimonialGridRow[] {
  const ordered = [...items].sort((a, b) => a.order - b.order);
  const rawRows: Testimonial[][] = [];
  let current: Testimonial[] = [];

  for (const testimonial of ordered) {
    const maxPerRow =
      current.some(isVeryLongTestimonial) || isVeryLongTestimonial(testimonial)
        ? 2
        : TESTIMONIAL_ROW_MAX_CARDS;

    if (current.length >= maxPerRow) {
      rawRows.push(current);
      current = [];
    }

    current.push(testimonial);
  }

  if (current.length > 0) rawRows.push(current);

  // Rebalance a trailing singleton so every row can fill exactly 12 columns.
  if (rawRows.length >= 2 && rawRows[rawRows.length - 1].length === 1) {
    const last = rawRows[rawRows.length - 1];
    const prev = rawRows[rawRows.length - 2];
    const moved = prev.pop()!;
    last.unshift(moved);

    if (prev.length === 1) {
      const rest = prev.pop()!;
      last.unshift(rest);
      rawRows.splice(rawRows.length - 2, 1);
    }
  }

  return rawRows.map(packRow);
}

function isValidRating(value: unknown): value is Rating {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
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
export function ratingDistribution(
  items: RatingsInput,
): RatingDistributionBucket[] {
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
