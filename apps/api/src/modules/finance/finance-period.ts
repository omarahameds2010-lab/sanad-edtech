/**
 * Cairo calendar helpers for the teacher finance statement.
 *
 * Egypt observes DST (Africa/Cairo), so a calendar month is not a fixed UTC
 * range. We resolve the UTC instant of Cairo midnight by fixed-point iteration
 * over Intl's zone data instead of hard-coding an offset or adding a date
 * library.
 */

export const FINANCE_TIME_ZONE = "Africa/Cairo";

const PERIOD_PATTERN = /^(\d{4})-(\d{2})$/;

export interface FinancePeriod {
  /** `YYYY-MM` in Africa/Cairo. */
  key: string;
  /** Inclusive UTC instant of the first moment of the month. */
  start: Date;
  /** Exclusive UTC instant of the first moment of the next month. */
  end: Date;
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function zonedParts(date: Date, timeZone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const read = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/**
 * UTC instant for a wall-clock time in `timeZone` (seconds are always 0).
 * Iterates because the zone offset itself depends on the instant we are
 * solving for (DST boundaries).
 */
function zonedWallClockToUtc(
  year: number,
  month: number,
  day: number,
  timeZone: string,
): Date {
  // `target` is the wall-clock time we want, expressed as if it were UTC.
  const target = Date.UTC(year, month - 1, day, 0, 0, 0);
  let guess = target;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = zonedParts(new Date(guess), timeZone);
    const wall = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const difference = target - wall;
    if (difference === 0) break;
    guess += difference;
  }
  return new Date(guess);
}

function periodKeyOf(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function parseKeyParts(key: string): { year: number; month: number } | null {
  const match = key.trim().match(PERIOD_PATTERN);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || year < 1970 || year > 9999) return null;
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function buildPeriod(
  year: number,
  month: number,
  timeZone = FINANCE_TIME_ZONE,
): FinancePeriod {
  const normalized = new Date(Date.UTC(year, month - 1, 1));
  const normalizedYear = normalized.getUTCFullYear();
  const normalizedMonth = normalized.getUTCMonth() + 1;
  return {
    key: periodKeyOf(normalizedYear, normalizedMonth),
    start: zonedWallClockToUtc(normalizedYear, normalizedMonth, 1, timeZone),
    end: zonedWallClockToUtc(normalizedYear, normalizedMonth + 1, 1, timeZone),
  };
}

/** `YYYY-MM` at an instant, in the finance time zone. */
export function periodKeyAt(
  instant: Date,
  timeZone = FINANCE_TIME_ZONE,
): string {
  const parts = zonedParts(instant, timeZone);
  return periodKeyOf(parts.year, parts.month);
}

/** Move a period by whole months (negative = past). */
export function shiftPeriod(
  period: FinancePeriod,
  delta: number,
  timeZone = FINANCE_TIME_ZONE,
): FinancePeriod {
  const [year, month] = period.key.split("-").map(Number);
  return buildPeriod(year, month + delta, timeZone);
}

export function currentPeriod(now = new Date(), timeZone = FINANCE_TIME_ZONE) {
  const parts = zonedParts(now, timeZone);
  return buildPeriod(parts.year, parts.month, timeZone);
}

/**
 * Resolve a `YYYY-MM` query value.
 * - undefined/empty → current Cairo month
 * - malformed → null (the caller answers 400)
 */
export function resolvePeriod(
  value: string | undefined,
  now = new Date(),
  timeZone = FINANCE_TIME_ZONE,
): FinancePeriod | null {
  const trimmed = value?.trim();
  if (!trimmed) return currentPeriod(now, timeZone);
  const parts = parseKeyParts(trimmed);
  if (!parts) return null;
  return buildPeriod(parts.year, parts.month, timeZone);
}

/** Every month key touched by the instant range, oldest first. */
export function listPeriodKeys(
  from: Date,
  to: Date,
  timeZone = FINANCE_TIME_ZONE,
): string[] {
  const startParts = zonedParts(from, timeZone);
  const endParts = zonedParts(to, timeZone);
  const keys: string[] = [];
  let year = startParts.year;
  let month = startParts.month;
  // Guard against pathological ranges; a decade of statements is plenty.
  for (let index = 0; index < 240; index += 1) {
    keys.push(periodKeyOf(year, month));
    if (year === endParts.year && month === endParts.month) break;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return keys;
}
