import {
  buildPeriod,
  currentPeriod,
  listPeriodKeys,
  periodKeyAt,
  resolvePeriod,
  shiftPeriod,
} from "./finance-period";

describe("finance-period", () => {
  it("resolves a winter month in Cairo (UTC+2)", () => {
    const period = resolvePeriod("2026-12");
    expect(period).not.toBeNull();
    expect(period!.key).toBe("2026-12");
    expect(period!.start.toISOString()).toBe("2026-11-30T22:00:00.000Z");
    expect(period!.end.toISOString()).toBe("2026-12-31T22:00:00.000Z");
  });

  it("resolves a summer month in Cairo (UTC+3)", () => {
    const period = resolvePeriod("2026-07");
    expect(period).not.toBeNull();
    expect(period!.start.toISOString()).toBe("2026-06-30T21:00:00.000Z");
    expect(period!.end.toISOString()).toBe("2026-07-31T21:00:00.000Z");
  });

  it("keeps DST-boundary months honest instead of assuming a fixed offset", () => {
    // Egypt: DST ends on the last Thursday of October, so the month starts at
    // UTC+3 and ends at UTC+2. A fixed offset would be wrong at one edge.
    const period = resolvePeriod("2026-10");
    expect(period).not.toBeNull();
    expect(period!.start.toISOString()).toBe("2026-09-30T21:00:00.000Z");
    expect(period!.end.toISOString()).toBe("2026-10-31T22:00:00.000Z");
  });

  it("crosses the year boundary", () => {
    const period = resolvePeriod("2026-01");
    expect(period!.start.toISOString()).toBe("2025-12-31T22:00:00.000Z");
    expect(period!.end.toISOString()).toBe("2026-01-31T22:00:00.000Z");
  });

  it("defaults to the current Cairo month", () => {
    const now = new Date("2026-12-05T12:00:00.000Z");
    expect(resolvePeriod(undefined, now)!.key).toBe("2026-12");
    expect(currentPeriod(now).key).toBe("2026-12");
  });

  it("rejects malformed periods", () => {
    expect(resolvePeriod("2026-13")).toBeNull();
    expect(resolvePeriod("2026-1")).toBeNull();
    expect(resolvePeriod("abc")).toBeNull();
    expect(resolvePeriod("2026-00")).toBeNull();
  });

  it("maps an instant to its Cairo month, not its UTC month", () => {
    // 22:30 UTC on 31 December is already 1 January in Cairo.
    expect(periodKeyAt(new Date("2026-12-31T22:30:00.000Z"))).toBe("2027-01");
  });

  it("lists every month in an instant range", () => {
    const keys = listPeriodKeys(
      new Date("2026-11-15T00:00:00.000Z"),
      new Date("2027-02-02T00:00:00.000Z"),
    );
    expect(keys).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("normalizes month overflow in buildPeriod", () => {
    expect(buildPeriod(2026, 13).key).toBe("2027-01");
  });

  it("shifts periods in both directions", () => {
    const december = resolvePeriod("2026-12")!;
    expect(shiftPeriod(december, -1).key).toBe("2026-11");
    expect(shiftPeriod(december, -12).key).toBe("2025-12");
    expect(shiftPeriod(december, 1).key).toBe("2027-01");
    expect(shiftPeriod(december, 1).start.toISOString()).toBe(
      "2026-12-31T22:00:00.000Z",
    );
  });
});
