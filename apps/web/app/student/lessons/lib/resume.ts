/**
 * Resume helpers for the lesson player (pure, unit-tested).
 *
 * The server stores the last position per (student, lesson). These helpers
 * decide whether resuming is useful and clamp it to the real video length so
 * a stale position can never seek past the end.
 */

/** Below this many seconds a resume is noise, not help. */
export const RESUME_MIN_SECONDS = 15;
/** Within this many seconds of the end the video counts as finished. */
export const RESUME_END_MARGIN_SECONDS = 10;

export function resumePosition(
  lastPosition: number | null | undefined,
  duration: number | null | undefined,
): number | null {
  if (lastPosition === null || lastPosition === undefined) return null;
  if (!Number.isFinite(lastPosition) || lastPosition < RESUME_MIN_SECONDS) {
    return null;
  }
  if (duration !== null && duration !== undefined && duration > 0) {
    // Beyond the real length the stored position belongs to other content
    // (or a shorter re-upload): resuming near the end would be useless.
    if (lastPosition >= duration - RESUME_END_MARGIN_SECONDS) return null;
    return Math.min(lastPosition, duration - 5);
  }
  return Math.floor(lastPosition);
}

/** M:SS / H:MM:SS for the "نكمل من" hint. */
export function resumeClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const rest = safe % 60;
  const mm = hours > 0 ? String(minutes).padStart(2, "0") : String(minutes);
  const ss = String(rest).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Watched-seconds accounting: only real playback time counts. A seek jump
 * (more than 2s between two 500ms ticks) is not watch time, so it is skipped.
 */
export function accumulateWatched(
  watched: number,
  deltaSeconds: number,
): number {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return watched;
  if (deltaSeconds > 2) return watched;
  return watched + deltaSeconds;
}
