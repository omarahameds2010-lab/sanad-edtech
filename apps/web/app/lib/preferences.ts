/**
 * Small local-only preferences that do not belong to the server profile.
 *
 * Language already lives in LangProvider (`sanad-lang`); motion is a display
 * preference stored per browser and applied as a document attribute.
 */

export const MOTION_STORAGE_KEY = "sanad:motion";
export const MOTION_ATTRIBUTE = "data-motion";

export type MotionPreference = "system" | "reduce";

export function normalizeMotion(value: unknown): MotionPreference {
  return value === "reduce" ? "reduce" : "system";
}
