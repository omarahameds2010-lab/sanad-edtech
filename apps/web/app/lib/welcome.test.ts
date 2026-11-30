import { describe, expect, it } from "vitest";
import {
  firstLetter,
  formatJoinDate,
  formatLoginStamp,
  formatReceiptStamp,
  maskEmail,
  roleLabel,
  welcomeSteps,
} from "./welcome";

describe("firstLetter", () => {
  it("returns the first visible character of the name", () => {
    expect(firstLetter("عمر")).toBe("ع");
    expect(firstLetter("  Omar  ")).toBe("O");
  });

  it("keeps surrogate pairs intact", () => {
    expect(firstLetter("🧑‍💻 عمر")).toBe("🧑");
  });

  it("falls back to the sanad letter for an empty name", () => {
    expect(firstLetter("")).toBe("س");
    expect(firstLetter(null)).toBe("س");
  });
});

describe("maskEmail", () => {
  it("keeps the first letter and the domain", () => {
    expect(maskEmail("omar@gmail.com")).toBe("o***@gmail.com");
    expect(maskEmail("a@b.co")).toBe("a***@b.co");
  });

  it("returns null for anything that is not an address", () => {
    expect(maskEmail("")).toBeNull();
    expect(maskEmail("omar")).toBeNull();
    expect(maskEmail("@gmail.com")).toBeNull();
    expect(maskEmail("omar@")).toBeNull();
    expect(maskEmail(null)).toBeNull();
  });
});

describe("formatLoginStamp", () => {
  const now = new Date(2026, 10, 29, 21, 40);

  it("labels a same-day login as today", () => {
    const iso = new Date(2026, 10, 29, 9, 40).toISOString();
    expect(formatLoginStamp(iso, "ar", now)).toMatch(/^اليوم /);
    expect(formatLoginStamp(iso, "en", now)).toMatch(/^Today, /);
  });

  it("labels the previous day as yesterday", () => {
    const iso = new Date(2026, 10, 28, 9, 40).toISOString();
    expect(formatLoginStamp(iso, "ar", now)).toMatch(/^أمس /);
    expect(formatLoginStamp(iso, "en", now)).toMatch(/^Yesterday, /);
  });

  it("falls back to a full date for older sessions", () => {
    const iso = new Date(2026, 10, 20, 9, 40).toISOString();
    expect(formatLoginStamp(iso, "ar", now)).toContain("نوفمبر");
    expect(formatLoginStamp(iso, "en", now)).toContain("November");
  });

  it("returns null when the API sent nothing usable", () => {
    expect(formatLoginStamp(null, "ar")).toBeNull();
    expect(formatLoginStamp("not-a-date", "ar")).toBeNull();
  });
});

describe("formatJoinDate", () => {
  it("renders the real join date in both languages", () => {
    const iso = new Date(2026, 10, 29, 10, 0).toISOString();
    expect(formatJoinDate(iso, "en")).toBe("29 November 2026");
    expect(formatJoinDate(iso, "ar")).toContain("نوفمبر");
    expect(formatJoinDate(iso, "ar")).toMatch(/[٠-٩]/);
  });

  it("hides the row when there is no date", () => {
    expect(formatJoinDate(undefined, "ar")).toBeNull();
  });
});

describe("formatReceiptStamp", () => {
  it("joins the day and the time with a dot", () => {
    const stamp = formatReceiptStamp(new Date(2026, 10, 29, 21, 40), "en");
    expect(stamp).toContain("29 November");
    expect(stamp).toContain("·");
  });
});

describe("roleLabel", () => {
  it("maps the real API roles", () => {
    expect(roleLabel("TEACHER", "ar")).toBe("معلم");
    expect(roleLabel("STUDENT", "en")).toBe("Student");
  });

  it("returns null for a missing or unknown role", () => {
    expect(roleLabel(null, "ar")).toBeNull();
    expect(roleLabel("GUEST", "ar")).toBeNull();
  });
});

describe("welcomeSteps", () => {
  it("gives teachers a real first destination", () => {
    const steps = welcomeSteps("TEACHER", "ar");
    expect(steps).toHaveLength(4);
    expect(steps[0].done).toBe(true);
    expect(steps[1].href).toBe("/teacher/courses/new");
  });

  it("gives students their courses board", () => {
    const steps = welcomeSteps("STUDENT", "ar");
    expect(steps[1].href).toBe("/student/courses");
  });

  it("only links destinations that exist in the app", () => {
    const steps = welcomeSteps("STUDENT", "en");
    expect(steps.filter((step) => step.href).map((step) => step.href)).toEqual([
      "/student/courses",
    ]);
  });
});
