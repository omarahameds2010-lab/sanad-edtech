import { describe, expect, it } from "vitest";
import {
  normalizeArabicName,
  resolveTeacherSlug,
} from "./teacher-social-links";

describe("normalizeArabicName", () => {
  it("strips diacritics and unifies alef forms", () => {
    expect(normalizeArabicName("الأُستاذ صَالِح")).toBe("الاستاذ صالح");
    expect(normalizeArabicName("احمد")).toBe(normalizeArabicName("أحمد"));
  });

  it("unifies ta-marbuta and alef-maqsura", () => {
    expect(normalizeArabicName("فاطمة")).toBe(normalizeArabicName("فاطمه"));
    expect(normalizeArabicName("مصطفى")).toBe(normalizeArabicName("مصطفي"));
  });

  it("collapses whitespace and handles empty input", () => {
    expect(normalizeArabicName("  صالح   حسين ")).toBe("صالح حسين");
    expect(normalizeArabicName("")).toBe("");
  });
});

describe("resolveTeacherSlug", () => {
  it("resolves Saleh's plain display name", () => {
    expect(resolveTeacherSlug("صالح حسين")).toBe("saleh-hussein");
  });

  it("resolves inside a longer honorific", () => {
    expect(resolveTeacherSlug("الأستاذ صالح حسين")).toBe("saleh-hussein");
  });

  it("resolves Ahmed with or without the hamza", () => {
    expect(resolveTeacherSlug("أحمد جمال")).toBe("ahmed-gamal");
    expect(resolveTeacherSlug("احمد جمال")).toBe("ahmed-gamal");
  });

  it("returns null for an unknown or empty teacher", () => {
    expect(resolveTeacherSlug("مدرس تاني")).toBeNull();
    expect(resolveTeacherSlug("")).toBeNull();
    expect(resolveTeacherSlug(null)).toBeNull();
  });
});
