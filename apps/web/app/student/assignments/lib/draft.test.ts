import { describe, expect, it } from "vitest";
import {
  draftStorageKey,
  parseDraft,
  pickDraftContent,
  serializeDraft,
} from "./draft";

describe("draft persistence", () => {
  it("round-trips a draft", () => {
    const raw = serializeDraft({ content: "إجابتي", savedAt: 123 });
    expect(parseDraft(raw)).toEqual({ content: "إجابتي", savedAt: 123 });
  });

  it("keys the draft per assignment", () => {
    expect(draftStorageKey("a1")).toBe("sanad:assignment-draft:a1");
    expect(draftStorageKey("a1")).not.toBe(draftStorageKey("a2"));
  });

  it("rejects empty, malformed and foreign values", () => {
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft("")).toBeNull();
    expect(parseDraft("not json")).toBeNull();
    expect(parseDraft(JSON.stringify({ content: "   " }))).toBeNull();
    expect(parseDraft(JSON.stringify({ something: "else" }))).toBeNull();
  });

  it("keeps the server copy when the draft has no more work", () => {
    expect(pickDraftContent("إجابة كاملة", null)).toBeNull();
    expect(
      pickDraftContent("إجابة كاملة", { content: "إجابة", savedAt: 1 }),
    ).toBeNull();
  });

  it("restores a longer local draft over the server copy", () => {
    expect(
      pickDraftContent("بداية", { content: "بداية أطول بكثير", savedAt: 2 }),
    ).toBe("بداية أطول بكثير");
  });
});
