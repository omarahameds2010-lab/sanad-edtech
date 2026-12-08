import type { EnrollmentItem, SanadEvidenceResult } from "../../lib/api";
import { HELP_DOCK_INTRO_KEY } from "./help-dock-config";

/**
 * Pure helpers for the Student Help Dock and the SANAD ask panel.
 *
 * Kept free of React so the node-only Vitest setup can test them directly.
 */

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Western digits → Arabic-Indic digits for display only. */
export function toArabicNumber(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => ARABIC_DIGITS[Number(digit)]);
}

/** An enrollment only counts while it is active (not cancelled or suspended). */
export function isActiveEnrollment(enrollment: EnrollmentItem): boolean {
  return enrollment.status === "ACTIVE";
}

/**
 * True when the student has an active enrollment in one of the teacher's
 * courses. This is UI visibility only, never a security boundary.
 */
export function isEnrolledWithTeacher(
  enrollments: EnrollmentItem[],
  courseSlugs: readonly string[],
): boolean {
  if (courseSlugs.length === 0) return false;
  return enrollments.some(
    (enrollment) =>
      isActiveEnrollment(enrollment) &&
      courseSlugs.includes(enrollment.course.slug),
  );
}

export interface EvidenceCard {
  /** 1-based position in SANAD's own result order. */
  number: number;
  text: string;
  sourceId: string;
  chunkId: string;
  branch: string;
}

export interface EvidenceView {
  /** The strongest passage: it stands in for «ج» because SANAD is extractive. */
  top: EvidenceCard | null;
  /** The remaining passages, in SANAD's order, numbered from their position. */
  rest: EvidenceCard[];
  total: number;
  retrievalMs: number;
}

/**
 * Map the real SANAD response into the panel view model.
 * Nothing is invented: an empty result yields `top: null` and no cards.
 */
export function mapEvidence(result: SanadEvidenceResult): EvidenceView {
  const cards: EvidenceCard[] = result.passages.map((passage, index) => ({
    number: index + 1,
    text: passage.text,
    sourceId: passage.source_id,
    chunkId: passage.chunk_id,
    branch: passage.branch,
  }));
  return {
    top: cards[0] ?? null,
    rest: cards.slice(1),
    total: cards.length,
    retrievalMs: result.retrievalMs,
  };
}

export type SanadErrorAction = "retry" | "login" | "none";

/** Honest, short copy per HTTP status. Raw server bodies never reach the UI. */
export function sanadErrorCopy(status: number): {
  message: string;
  action: SanadErrorAction;
} {
  if (status === 401) {
    return { message: "جلسة الدخول انتهت.", action: "login" };
  }
  if (status === 403) {
    return { message: "السؤال متاح لطلاب الكورس بس.", action: "none" };
  }
  if (status === 429) {
    return { message: "استنى شوية وجرّب تاني.", action: "none" };
  }
  return { message: "حصلت مشكلة في الاتصال.", action: "retry" };
}

/** The slice of Storage the intro note needs (and can fail in private modes). */
export type StorageLike = Pick<Storage, "getItem" | "setItem">;

/** window.localStorage can itself throw when storage is blocked. */
export function localStorageSafe(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readIntroSeen(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(HELP_DOCK_INTRO_KEY) === "1";
  } catch {
    return false;
  }
}

export function markIntroSeen(storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.setItem(HELP_DOCK_INTRO_KEY, "1");
  } catch {
    // Private mode / quota: the component falls back to once per session.
  }
}
