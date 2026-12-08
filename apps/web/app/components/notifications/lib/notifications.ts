/**
 * Pure helpers for the student notifications page.
 *
 * The API is the source of truth for filtering and pagination; this module
 * only labels, groups by Cairo day, and merges pages without duplicating rows.
 */

import type { NotificationRecord, NotificationTypeValue } from "@/app/lib/api";

export const NOTIFICATION_TIME_ZONE = "Africa/Cairo";

export const NOTIFICATION_TYPES: NotificationTypeValue[] = [
  "EXAM_GRADED",
  "ASSIGNMENT_GRADED",
  "CERTIFICATE_ISSUED",
  "LESSON_PUBLISHED",
];

export interface NotificationTypeMeta {
  /** What happened, in the student's words. */
  label: string;
  /** Filter chip label. */
  short: string;
  glyph: string;
  tone: "emerald" | "gold" | "ink";
}

export const NOTIFICATION_TYPE_META: Record<
  NotificationTypeValue,
  NotificationTypeMeta
> = {
  EXAM_GRADED: {
    label: "امتحان اتصحح",
    short: "امتحانات",
    glyph: "✓",
    tone: "emerald",
  },
  ASSIGNMENT_GRADED: {
    label: "واجب اتصحح",
    short: "واجبات",
    glyph: "✎",
    tone: "emerald",
  },
  CERTIFICATE_ISSUED: {
    label: "شهادة صدرت",
    short: "شهادات",
    glyph: "◆",
    tone: "gold",
  },
  LESSON_PUBLISHED: {
    label: "محاضرة جديدة",
    short: "دروس",
    glyph: "▶",
    tone: "ink",
  },
};

export function typeMeta(type: string): NotificationTypeMeta {
  return (
    NOTIFICATION_TYPE_META[type as NotificationTypeValue] ?? {
      label: type,
      short: type,
      glyph: "•",
      tone: "ink",
    }
  );
}

/** `YYYY-MM-DD` at an instant in the finance/statement time zone. */
export function dayKeyAt(
  date: Date,
  timeZone = NOTIFICATION_TIME_ZONE,
): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const read = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  return `${read("year")}-${read("month")}-${read("day")}`;
}

export function dayLabel(
  dayKey: string,
  now: Date = new Date(),
  timeZone = NOTIFICATION_TIME_ZONE,
): string {
  const todayKey = dayKeyAt(now, timeZone);
  if (dayKey === todayKey) return "النهارده";
  const yesterdayKey = dayKeyAt(
    new Date(now.getTime() - 24 * 60 * 60 * 1000),
    timeZone,
  );
  if (dayKey === yesterdayKey) return "امبارح";
  const date = new Date(`${dayKey}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return dayKey;
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
    numberingSystem: "latn",
    timeZone,
  }).format(date);
}

export interface NotificationDayGroup {
  key: string;
  label: string;
  items: NotificationRecord[];
}

/** Group by Cairo day without reordering the API's newest-first list. */
export function groupNotificationsByDay(
  items: NotificationRecord[],
  now: Date = new Date(),
): NotificationDayGroup[] {
  const groups = new Map<string, NotificationRecord[]>();
  for (const item of items) {
    const key = dayKeyAt(new Date(item.createdAt));
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.entries()].map(([key, groupItems]) => ({
    key,
    label: dayLabel(key, now),
    items: groupItems,
  }));
}

/** Append a page, skipping rows already on screen (optimistic updates). */
export function mergeNotifications(
  existing: NotificationRecord[],
  incoming: NotificationRecord[],
): NotificationRecord[] {
  const seen = new Set(existing.map((item) => item.id));
  return [...existing, ...incoming.filter((item) => !seen.has(item.id))];
}

/** The header sentence: a calm count, never a badge. */
export function unreadSummary(unreadCount: number): string {
  if (unreadCount <= 0) return "كل رسائلك اتقرأت";
  if (unreadCount === 1) return "رسالة واحدة جديدة";
  if (unreadCount === 2) return "رسالتين جداد";
  if (unreadCount <= 10) return `${unreadCount} رسائل جديدة`;
  return `${unreadCount} رسالة جديدة`;
}
