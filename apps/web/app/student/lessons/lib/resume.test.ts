import { describe, expect, it } from "vitest";
import { accumulateWatched, resumeClock, resumePosition } from "./resume";

describe("resumePosition", () => {
  it("resumes a real mid-video position", () => {
    expect(resumePosition(200, 2315)).toBe(200);
  });

  it("ignores a position in the first seconds", () => {
    expect(resumePosition(5, 2315)).toBeNull();
    expect(resumePosition(null, 2315)).toBeNull();
    expect(resumePosition(undefined, 2315)).toBeNull();
  });

  it("treats a position near the end as finished", () => {
    expect(resumePosition(2310, 2315)).toBeNull();
  });

  it("drops a stale position that is beyond the real duration", () => {
    expect(resumePosition(5000, 600)).toBeNull();
  });

  it("keeps the position when the duration is unknown", () => {
    expect(resumePosition(120.7, null)).toBe(120);
  });
});

describe("resumeClock", () => {
  it("formats minutes and seconds", () => {
    expect(resumeClock(75)).toBe("1:15");
    expect(resumeClock(5)).toBe("0:05");
  });

  it("formats hours when needed", () => {
    expect(resumeClock(3725)).toBe("1:02:05");
  });
});

describe("accumulateWatched", () => {
  it("adds normal playback deltas", () => {
    expect(accumulateWatched(10, 0.5)).toBe(10.5);
  });

  it("ignores seeks and invalid deltas", () => {
    expect(accumulateWatched(10, 30)).toBe(10);
    expect(accumulateWatched(10, 0)).toBe(10);
    expect(accumulateWatched(10, Number.NaN)).toBe(10);
  });
});
