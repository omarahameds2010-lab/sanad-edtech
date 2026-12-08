import { describe, expect, it } from "vitest";
import type { EnrollmentItem, SanadEvidenceResult } from "../../lib/api";
import {
  isEnrolledWithTeacher,
  mapEvidence,
  markIntroSeen,
  readIntroSeen,
  sanadErrorCopy,
  toArabicNumber,
  type StorageLike,
} from "./help-dock-utils";
import { HELP_DOCK_INTRO_KEY } from "./help-dock-config";

const SALEH_SLUGS = ["arabic-1-prep", "arabic-2-prep", "arabic-3-prep"];

function enrollment(
  slug: string,
  status = "ACTIVE",
): EnrollmentItem {
  return {
    id: `${slug}-${status}`,
    status,
    startsAt: "2026-01-01T00:00:00.000Z",
    expiresAt: null,
    course: { id: slug, title: slug, slug, status: "PUBLISHED" },
  };
}

function evidence(
  passages: SanadEvidenceResult["passages"],
): SanadEvidenceResult {
  return {
    passages,
    citedChunkIds: passages.map((p) => p.chunk_id),
    retrievalMs: 42,
    branch: "all",
  };
}

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe("Help Dock visibility", () => {
  it("shows for an active enrollment in one of the teacher's courses", () => {
    expect(
      isEnrolledWithTeacher([enrollment("arabic-2-prep")], SALEH_SLUGS),
    ).toBe(true);
  });

  it("ignores cancelled or suspended enrollments", () => {
    expect(
      isEnrolledWithTeacher([enrollment("arabic-1-prep", "CANCELLED")], SALEH_SLUGS),
    ).toBe(false);
    expect(
      isEnrolledWithTeacher([enrollment("arabic-1-prep", "SUSPENDED")], SALEH_SLUGS),
    ).toBe(false);
  });

  it("ignores courses that do not belong to the teacher", () => {
    expect(
      isEnrolledWithTeacher([enrollment("arabic-2-bacc-term")], SALEH_SLUGS),
    ).toBe(false);
  });

  it("renders nothing without enrollments or a teacher course list", () => {
    expect(isEnrolledWithTeacher([], SALEH_SLUGS)).toBe(false);
    expect(isEnrolledWithTeacher([enrollment("arabic-1-prep")], [])).toBe(false);
  });
});

describe("SANAD evidence view model", () => {
  const passage = (chunk: string, text: string) => ({
    chunk_id: chunk,
    source_id: "nahw_thanaweya_v1",
    branch: "nahw",
    text,
    score: 0.8,
  });

  it("keeps SANAD's order and numbers every passage", () => {
    const view = mapEvidence(
      evidence([passage("c1", "أول"), passage("c2", "تاني"), passage("c3", "تالت")]),
    );
    expect(view.total).toBe(3);
    expect(view.top?.number).toBe(1);
    expect(view.top?.text).toBe("أول");
    expect(view.rest.map((card) => card.number)).toEqual([2, 3]);
    expect(view.rest.map((card) => card.chunkId)).toEqual(["c2", "c3"]);
    expect(view.retrievalMs).toBe(42);
  });

  it("returns no answer block for an empty result", () => {
    const view = mapEvidence(evidence([]));
    expect(view.top).toBeNull();
    expect(view.rest).toEqual([]);
    expect(view.total).toBe(0);
  });

  it("preserves the returned text exactly, diacritics included", () => {
    const text = "الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ";
    const view = mapEvidence(evidence([passage("c1", text)]));
    expect(view.top?.text).toBe(text);
  });
});

describe("SANAD error copy", () => {
  it("maps each status to honest, short copy", () => {
    expect(sanadErrorCopy(401)).toEqual({
      message: "جلسة الدخول انتهت.",
      action: "login",
    });
    expect(sanadErrorCopy(403).message).toBe("السؤال متاح لطلاب الكورس بس.");
    expect(sanadErrorCopy(429).message).toBe("استنى شوية وجرّب تاني.");
    expect(sanadErrorCopy(500)).toEqual({
      message: "حصلت مشكلة في الاتصال.",
      action: "retry",
    });
    expect(sanadErrorCopy(0).action).toBe("retry");
  });
});

describe("Arabic numerals", () => {
  it("converts for display only", () => {
    expect(toArabicNumber(500)).toBe("٥٠٠");
    expect(toArabicNumber("12 ثانية")).toBe("١٢ ثانية");
  });
});

describe("intro note memory", () => {
  it("is remembered once dismissed", () => {
    const storage = memoryStorage();
    expect(readIntroSeen(storage)).toBe(false);
    markIntroSeen(storage);
    expect(readIntroSeen(storage)).toBe(true);
    expect(storage.data.get(HELP_DOCK_INTRO_KEY)).toBe("1");
  });

  it("survives a blocked or throwing storage", () => {
    const throwing: StorageLike = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readIntroSeen(throwing)).toBe(false);
    expect(() => markIntroSeen(throwing)).not.toThrow();
    expect(readIntroSeen(null)).toBe(false);
    expect(() => markIntroSeen(null)).not.toThrow();
  });
});
