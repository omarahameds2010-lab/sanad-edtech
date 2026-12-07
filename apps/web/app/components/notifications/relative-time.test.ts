import { describe, expect, it } from "vitest";
import { relativeTime } from "./relative-time";

const now = new Date("2026-12-07T12:00:00.000Z");

describe("relativeTime", () => {
  it("says «الآن» for the current minute", () => {
    expect(relativeTime("2026-12-07T11:59:40.000Z", now)).toBe("الآن");
  });

  it("counts minutes and hours", () => {
    expect(relativeTime("2026-12-07T11:55:00.000Z", now)).toBe("قبل 5 دقيقة");
    expect(relativeTime("2026-12-07T09:00:00.000Z", now)).toBe("قبل 3 ساعة");
  });

  it("says «امبارح» for one day", () => {
    expect(relativeTime("2026-12-06T09:00:00.000Z", now)).toBe("امبارح");
  });

  it("counts days up to a week", () => {
    expect(relativeTime("2026-12-04T12:00:00.000Z", now)).toBe("قبل 3 أيام");
  });

  it("falls back to a formatted date after a week", () => {
    const result = relativeTime("2026-11-01T12:00:00.000Z", now);
    expect(result).not.toBe("");
    expect(result).not.toContain("قبل");
  });

  it("returns an empty string for an invalid date", () => {
    expect(relativeTime("not-a-date", now)).toBe("");
  });
});
