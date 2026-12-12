import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from "./search";

describe("sanitizeSearchInput", () => {
  it("trims and keeps a normal query", () => {
    expect(sanitizeSearchInput("  نحو  ")).toBe("نحو");
  });

  it("returns undefined for empty or non-string input", () => {
    expect(sanitizeSearchInput("")).toBeUndefined();
    expect(sanitizeSearchInput("   ")).toBeUndefined();
    expect(sanitizeSearchInput(undefined)).toBeUndefined();
    expect(sanitizeSearchInput(42)).toBeUndefined();
  });

  it("caps the length at the search limit", () => {
    const long = "ا".repeat(500);
    expect(sanitizeSearchInput(long)).toHaveLength(SEARCH_MAX_LENGTH);
    expect(sanitizeSearchInput(long, 10)).toHaveLength(10);
  });

  it("strips control characters but keeps SQL-looking text literal", () => {
    expect(sanitizeSearchInput("a\u0000b\nc")).toBe("a b c");
    // The payload is not "cleaned away": it stays an ordinary string that the
    // database will only ever see as a bound parameter.
    expect(sanitizeSearchInput("' OR 1=1 --")).toBe("' OR 1=1 --");
  });
});
