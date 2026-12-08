import { describe, expect, it } from "vitest";
import {
  buildTeacherMessage,
  buildWhatsAppUrl,
  canSendQuestion,
  isValidEgyptianPhone,
  messageFromWhatsAppUrl,
  normalizeEgyptianPhone,
  toLocalEgyptianPhone,
} from "./question-slip-utils";

describe("normalizeEgyptianPhone", () => {
  it("turns a local mobile into international digits", () => {
    expect(normalizeEgyptianPhone("01012345678")).toBe("201012345678");
    expect(normalizeEgyptianPhone("01112345678")).toBe("201112345678");
    expect(normalizeEgyptianPhone("01212345678")).toBe("201212345678");
    expect(normalizeEgyptianPhone("01512345678")).toBe("201512345678");
  });

  it("accepts spaces, dashes, a plus and the 20 prefix", () => {
    expect(normalizeEgyptianPhone("+20 101 234 5678")).toBe("201012345678");
    expect(normalizeEgyptianPhone("00201012345678")).toBe("201012345678");
    expect(normalizeEgyptianPhone("201012345678")).toBe("201012345678");
    expect(normalizeEgyptianPhone("010-1234-5678")).toBe("201012345678");
  });

  it("reads Arabic-Indic digits", () => {
    expect(normalizeEgyptianPhone("٠١٠١٢٣٤٥٦٧٨")).toBe("201012345678");
  });

  it("rejects landlines, short numbers and junk", () => {
    expect(normalizeEgyptianPhone("0233334444")).toBeNull();
    expect(normalizeEgyptianPhone("0101234567")).toBeNull();
    expect(normalizeEgyptianPhone("01612345678")).toBeNull();
    expect(normalizeEgyptianPhone("hello")).toBeNull();
    expect(normalizeEgyptianPhone("")).toBeNull();
    expect(normalizeEgyptianPhone(null)).toBeNull();
  });

  it("exposes validity and a local display form", () => {
    expect(isValidEgyptianPhone("01012345678")).toBe(true);
    expect(isValidEgyptianPhone("123")).toBe(false);
    expect(toLocalEgyptianPhone("201012345678")).toBe("01012345678");
  });
});

describe("buildTeacherMessage", () => {
  const base = {
    teacherFirstName: "صالح",
    studentPhone: "01012345678",
    studentGrade: "الثاني الإعدادي",
  };

  it("keeps the exact wording and line order", () => {
    expect(buildTeacherMessage({ ...base, question: "إيه إعراب الفاعل؟" })).toBe(
      [
        "السلام عليكم يا مستر صالح",
        "أنا من طلاب حضرتك على منصة سند.",
        "رقم الموبايل: 01012345678",
        "الصف: الثاني الإعدادي",
        "سؤالي: إيه إعراب الفاعل؟",
      ].join("\n"),
    );
  });

  it("adds the lesson line only when a lesson is attached", () => {
    const message = buildTeacherMessage({
      ...base,
      lessonTitle: "المعرب والمبني من الأفعال",
      question: "سؤال",
    });
    expect(message).toContain("الدرس: المعرب والمبني من الأفعال");
  });

  it("keeps «الصف:» empty when the grade is unknown", () => {
    const message = buildTeacherMessage({
      ...base,
      studentGrade: null,
      question: "سؤال",
    });
    expect(message).toContain("الصف: \n");
    expect(message).not.toContain("الدرس:");
  });

  it("always ends with «سؤالي:» even without a question", () => {
    const message = buildTeacherMessage({
      ...base,
      question: "   ",
    });
    expect(message.endsWith("سؤالي:")).toBe(true);
  });
});

describe("buildWhatsAppUrl", () => {
  it("builds a wa.me link that decodes back to the exact message", () => {
    const message = buildTeacherMessage({
      teacherFirstName: "صالح",
      studentPhone: "01012345678",
      studentGrade: "الأول الإعدادي",
      lessonTitle: "الحصة الأولى: أقسام الكلمة",
      question: "ممكن توضح المثال التاني؟",
    });
    const url = buildWhatsAppUrl("+20 101 234 5678", message);

    expect(url).toMatch(/^https:\/\/wa\.me\/201012345678\?text=/);
    expect(messageFromWhatsAppUrl(url as string)).toBe(message);
  });

  it("returns null when the teacher number is missing or invalid", () => {
    expect(buildWhatsAppUrl("", "hi")).toBeNull();
    expect(buildWhatsAppUrl(null, "hi")).toBeNull();
    expect(buildWhatsAppUrl("123", "hi")).toBeNull();
  });
});

describe("canSendQuestion", () => {
  it("needs a valid phone and at least 3 non-space characters", () => {
    expect(canSendQuestion("abc", "01012345678")).toBe(true);
    expect(canSendQuestion("  سؤال  ", "01012345678")).toBe(true);
    expect(canSendQuestion("  a  ", "01012345678")).toBe(false);
    expect(canSendQuestion("سؤال", "123")).toBe(false);
  });
});
