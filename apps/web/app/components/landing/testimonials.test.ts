import { describe, expect, it } from "vitest";
import {
  RATING_DISTRIBUTION_MIN_COUNT,
  TESTIMONIALS_COLLAPSE_MIN_COUNT,
  ratingDistribution,
  summarizeRatings,
  testimonialCardSpan,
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
      { rating: 5 }, { rating: 5 }, { rating: 4 }, { rating: 3 },
      { rating: undefined }, {},
    ]);
    expect(dist.map((b) => b.rating)).toEqual([5, 4, 3, 2, 1]);
    expect(dist.find((b) => b.rating === 5)).toMatchObject({ count: 2, percentage: 50 });
    expect(dist.find((b) => b.rating === 4)).toMatchObject({ count: 1, percentage: 25 });
    expect(dist.find((b) => b.rating === 3)).toMatchObject({ count: 1, percentage: 25 });
    expect(dist.find((b) => b.rating === 1)).toMatchObject({ count: 0, percentage: 0 });
    expect(RATING_DISTRIBUTION_MIN_COUNT).toBe(10);
  });
});

describe("testimonials data", () => {
  it("keeps early students, adds the four new supplied voices, updates Hamza, and marks everyone 5/5", () => {
    const authors = testimonials.map((t) => t.author);
    expect(authors).toEqual(expect.arrayContaining(["عمر", "نور", "حمزة أشرف", "مالك", "مصطفى ياسر", "محمد طارق"]));
    expect(testimonials.find((t) => t.id === "hamza")?.text).toContain("التصحيح الذكي للمقالي");
    expect(new Set(testimonials.map((t) => t.id)).size).toBe(testimonials.length);
    expect(new Set(testimonials.map((t) => t.order)).size).toBe(testimonials.length);

    for (const t of testimonials) {
      expect(t.text.trim().length).toBeGreaterThan(0);
      expect(t.rating).toBe(5);
      expect(Number.isInteger(t.rating)).toBe(true);
      expect(Number.isInteger(t.order)).toBe(true);
      expect("role" in t).toBe(false);
      expect("avatar" in t).toBe(false);
      expect("date" in t).toBe(false);
    }
  });

  it("summarizes the real current data without a hardcoded number", () => {
    expect(summarizeRatings(testimonials)).toEqual({ average: 5, count: testimonials.length });
  });

  it("keeps Show all threshold at >9 and star distribution threshold at >=10", () => {
    expect(TESTIMONIALS_COLLAPSE_MIN_COUNT).toBe(9);
    expect(RATING_DISTRIBUTION_MIN_COUNT).toBe(10);
  });

  it("derives card span from real text length on a 12-column grid", () => {
    expect(testimonialCardSpan("")).toBe(3);
    expect(testimonialCardSpan("ما شاء الله")).toBe(3);
    expect(testimonialCardSpan("x".repeat(600))).toBe(12);
    expect(testimonialCardSpan("x".repeat(1200))).toBe(12);
    expect(testimonialCardSpan("x".repeat(300))).toBeGreaterThan(3);
  });
});
