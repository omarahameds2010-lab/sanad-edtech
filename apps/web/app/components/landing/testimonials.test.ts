import { describe, expect, it } from "vitest";
import {
  RATING_DISTRIBUTION_MIN_COUNT,
  TESTIMONIALS_COLLAPSE_MIN_COUNT,
  ratingDistribution,
  summarizeRatings,
  testimonialRows,
  testimonials,
  type RatingsInput,
} from "./testimonials";

describe("summarizeRatings", () => {
  it("returns average 0 and count 0 for an empty list", () => {
    expect(summarizeRatings([])).toEqual({ average: 0, count: 0 });
  });

  it("handles a single rating", () => {
    expect(summarizeRatings([{ rating: 5 }])).toEqual({ average: 5, count: 1 });
    expect(summarizeRatings([{ rating: 1 }])).toEqual({ average: 1, count: 1 });
  });

  it("averages only valid integer 1-5 ratings; mixed and missing values are ignored", () => {
    const items: RatingsInput = [
      { rating: 5 },
      { rating: 4 },
      { rating: 3 },
      { rating: undefined },
      {},
      { rating: null },
      { rating: 0 as unknown as 1 },
      { rating: 6 as unknown as 5 },
      { rating: 2.5 as unknown as 3 },
      { rating: Number.NaN as unknown as 4 },
      { rating: "5" as unknown as 5 },
    ];
    expect(summarizeRatings(items)).toEqual({ average: 4, count: 3 });
  });

  it("is pure and does not mutate input", () => {
    const items: RatingsInput = [{ rating: 5 }, { rating: 3 }];
    const copy = JSON.parse(JSON.stringify(items));
    summarizeRatings(items);
    expect(items).toEqual(copy);
  });
});

describe("ratingDistribution", () => {
  it("returns 5→1 buckets with counts and percentages from real ratings", () => {
    const dist = ratingDistribution([
      { rating: 5 },
      { rating: 5 },
      { rating: 4 },
      { rating: 3 },
      { rating: undefined },
      {},
    ]);
    expect(dist.map((b) => b.rating)).toEqual([5, 4, 3, 2, 1]);
    expect(dist.find((b) => b.rating === 5)).toMatchObject({
      count: 2,
      percentage: 50,
    });
    expect(dist.find((b) => b.rating === 4)).toMatchObject({
      count: 1,
      percentage: 25,
    });
    expect(dist.find((b) => b.rating === 3)).toMatchObject({
      count: 1,
      percentage: 25,
    });
    expect(dist.find((b) => b.rating === 1)).toMatchObject({
      count: 0,
      percentage: 0,
    });
    expect(RATING_DISTRIBUTION_MIN_COUNT).toBe(10);
  });
});

describe("testimonials data", () => {
  it("keeps early students, adds the four new supplied voices, updates Hamza, and marks everyone 5/5", () => {
    const authors = testimonials.map((t) => t.author.ar);
    expect(authors).toEqual(
      expect.arrayContaining([
        "عمر أمين",
        "نور محمد",
        "حمزة أشرف",
        "مالك",
        "مصطفى ياسر",
        "محمد طارق",
      ]),
    );
    expect(testimonials.find((t) => t.id === "hamza")?.text).toContain(
      "التصحيح الذكي للمقالي",
    );
    expect(new Set(testimonials.map((t) => t.id)).size).toBe(
      testimonials.length,
    );
    expect(new Set(testimonials.map((t) => t.order)).size).toBe(
      testimonials.length,
    );

    for (const t of testimonials) {
      expect(t.text.trim().length).toBeGreaterThan(0);
      if (t.rating !== undefined) {
        expect(t.rating).toBe(5);
        expect(Number.isInteger(t.rating)).toBe(true);
      }
      expect(Number.isInteger(t.order)).toBe(true);
      expect("role" in t).toBe(false);
      expect("avatar" in t).toBe(false);
      expect("date" in t).toBe(false);
    }
  });

  it("shows requested Arabic/English author names and optional school clearly", () => {
    const omar = testimonials.find((t) => t.id === "omar");
    expect(omar?.author.ar).toBe("عمر أمين");
    expect(omar?.author.en).toBe("Omar Amin");

    const nour = testimonials.find((t) => t.id === "nour");
    expect(nour?.author.ar).toBe("نور محمد");
    expect(nour?.author.en).toBe("Nour Mohamed");

    const mustafa = testimonials.find((t) => t.id === "mustafa-yasser");
    expect(mustafa?.author.ar).toBe("مصطفى ياسر");
    expect(mustafa?.author.en).toBe("Mostafa Yasser");
    expect(mustafa?.school?.ar).toBe(
      "طالب بالصف الثاني البكالوريا · مدرسة السعيدية الثانوية",
    );
    expect(mustafa?.school?.en).toBe(
      "2nd Year Baccalaureate · El-Saeedia Secondary School",
    );
  });

  it("has natural English quote + author versions for every testimonial", () => {
    expect(testimonials).toHaveLength(10);
    for (const item of testimonials) {
      expect(item.textEn?.trim().length).toBeGreaterThan(0);
      expect(item.author.en?.trim().length).toBeGreaterThan(0);
    }
    expect(testimonials.find((t) => t.id === "hamza")?.author.en).toBe(
      "Hamza Ashraf",
    );
    expect(testimonials.find((t) => t.id === "makl")?.author.en).toBe("Malek");
    expect(testimonials.find((t) => t.id === "mohamed-tariq")?.author.en).toBe(
      "Mohamed Tarek",
    );
  });

  it("removes Nour's closing promotional sentence from Arabic + English", () => {
    const nour = testimonials.find((t) => t.id === "nour");
    expect(nour?.text).not.toContain(
      "والتوفيق في تطوير سند وتحقيق انتشار أكبر",
    );
    expect(nour?.textEn).not.toContain("Best wishes");
  });

  it("adds Abdulrahman Mohamed with Arabic/English name, stage, text, and 5/5", () => {
    const item = testimonials.find((t) => t.id === "abdulrahman-mohamed");
    expect(item?.author.ar).toBe("عبد الرحمن محمد");
    expect(item?.author.en).toBe("Abdulrahman Mohamed");
    expect(item?.school?.ar).toBe("طالب بالصف الثالث الثانوي");
    expect(item?.school?.en).toBe("3rd Year High School Student");
    expect(item?.text).toBe(
      "ما شاء الله شغل عالي جدًا، التصميم وتجربة المستخدم (UI/UX) ممتازة ومريحة ومنظمة، وفكرة تصحيح المقالي بالذكاء الاصطناعي مع مراجعة المدرس ممتازة ومفيدة جدًا لطلاب ثانوي.",
    );
    expect(item?.textEn).toBe(
      "Masha'Allah, truly high-level work. The UI/UX design is clean, comfortable, and well-organized, and the AI essay grading combined with teacher review is brilliant and super helpful for high school students.",
    );
    expect(item?.rating).toBe(5);
  });

  it("summarizes the real current data without a hardcoded number", () => {
    const rated = testimonials.filter((t) => t.rating !== undefined);
    expect(summarizeRatings(testimonials)).toEqual({
      average: 5,
      count: rated.length,
    });
  });

  it("keeps Show all threshold at >9 and star distribution threshold at >=10", () => {
    expect(TESTIMONIALS_COLLAPSE_MIN_COUNT).toBe(9);
    expect(RATING_DISTRIBUTION_MIN_COUNT).toBe(10);
  });

  it("packs greedy rows on a 12-column grid; length controls columns only, rows stay auto", () => {
    const rows = testimonialRows(testimonials);

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.length).toBeGreaterThanOrEqual(2);
      expect(row.length).toBeLessThanOrEqual(3);
      expect(row.reduce((sum, card) => sum + card.span, 0)).toBe(12);
      for (const card of row) {
        expect(card.span).toBeGreaterThanOrEqual(3);
        expect(card.span).toBeLessThanOrEqual(6);
      }
    }

    const equalThree = testimonialRows([
      {
        id: "a",
        order: 1,
        author: { ar: "a" },
        text: "x".repeat(100),
        rating: 5,
      },
      {
        id: "b",
        order: 2,
        author: { ar: "b" },
        text: "x".repeat(100),
        rating: 5,
      },
      {
        id: "c",
        order: 3,
        author: { ar: "c" },
        text: "x".repeat(100),
        rating: 5,
      },
    ]);
    expect(equalThree).toHaveLength(1);
    expect(equalThree[0].map((card) => card.span)).toEqual([4, 4, 4]);

    const longShortShort = testimonialRows([
      {
        id: "long",
        order: 1,
        author: { ar: "long" },
        text: "x".repeat(500),
        rating: 5,
      },
      { id: "s1", order: 2, author: { ar: "s1" }, text: "short", rating: 5 },
      { id: "s2", order: 3, author: { ar: "s2" }, text: "short", rating: 5 },
    ]);
    expect(longShortShort[0].reduce((sum, card) => sum + card.span, 0)).toBe(
      12,
    );
    expect(
      longShortShort[0].find((card) => card.testimonial.id === "long")?.span,
    ).toBe(6);
  });
});
