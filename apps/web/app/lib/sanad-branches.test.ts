import { describe, expect, it } from "vitest";
import { SANAD_BRANCHES } from "./sanad-branches";

describe("SANAD branch selector", () => {
  it("exposes All, the eight server-side Arabic branches, and the LMS material branch", () => {
    expect(SANAD_BRANCHES.map((branch) => branch.id)).toEqual([
      "all",
      "nahw",
      "sarf",
      "balagha",
      "arood",
      "adab",
      "lugha",
      "quran",
      "sira",
      "lms",
    ]);
  });

  it("has unique Arabic labels and valid colors", () => {
    expect(new Set(SANAD_BRANCHES.map((branch) => branch.id)).size).toBe(10);
    expect(new Set(SANAD_BRANCHES.map((branch) => branch.label)).size).toBe(10);
    for (const branch of SANAD_BRANCHES) {
      expect(branch.label).toMatch(/[\u0600-\u06FF]/);
      expect(branch.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
