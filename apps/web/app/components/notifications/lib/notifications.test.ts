import { describe, expect, it } from "vitest";
import type { NotificationRecord } from "@/app/lib/api";
import {
  dayKeyAt,
  dayLabel,
  groupNotificationsByDay,
  mergeNotifications,
  NOTIFICATION_TYPES,
  typeMeta,
  unreadSummary,
} from "./notifications";

function item(overrides: Partial<NotificationRecord> = {}): NotificationRecord {
  return {
    id: "n1",
    type: "EXAM_GRADED",
    title: "امتحانك اتصحح",
    body: "درجتك 86%.",
    href: "/student/exams/exam-1",
    readAt: null,
    createdAt: "2026-12-08T08:00:00.000Z",
    ...overrides,
  };
}

describe("notifications helpers", () => {
  it("has metadata for every real type", () => {
    for (const type of NOTIFICATION_TYPES) {
      expect(typeMeta(type).label).not.toBe(type);
      expect(typeMeta(type).glyph.length).toBeGreaterThan(0);
    }
    expect(typeMeta("SOMETHING_NEW")).toMatchObject({
      label: "SOMETHING_NEW",
      tone: "ink",
    });
  });

  it("maps instants to Cairo days", () => {
    // 22:30 UTC on 1 December is already 2 December in Cairo (UTC+2).
    expect(dayKeyAt(new Date("2026-12-01T22:30:00.000Z"))).toBe("2026-12-02");
    expect(dayKeyAt(new Date("2026-12-01T21:30:00.000Z"))).toBe("2026-12-01");
  });

  it("labels today and yesterday in words, and older days by date", () => {
    const now = new Date("2026-12-08T10:00:00.000Z");
    expect(dayLabel("2026-12-08", now)).toBe("النهارده");
    expect(dayLabel("2026-12-07", now)).toBe("امبارح");
    const older = dayLabel("2026-11-30", now);
    expect(older).toContain("2026");
    expect(older).not.toBe("امبارح");
  });

  it("groups by day without reordering", () => {
    const groups = groupNotificationsByDay(
      [
        item({ id: "a", createdAt: "2026-12-08T08:00:00.000Z" }),
        item({ id: "b", createdAt: "2026-12-07T20:00:00.000Z" }),
        item({ id: "c", createdAt: "2026-12-08T09:30:00.000Z" }),
      ],
      new Date("2026-12-08T10:00:00.000Z"),
    );
    expect(groups.map((group) => group.label)).toEqual(["النهارده", "امبارح"]);
    expect(groups[0].items.map((row) => row.id)).toEqual(["a", "c"]);
    expect(groups[1].items.map((row) => row.id)).toEqual(["b"]);
  });

  it("merges pages without duplicating ids", () => {
    const merged = mergeNotifications(
      [item({ id: "a" }), item({ id: "b" })],
      [item({ id: "b" }), item({ id: "c" })],
    );
    expect(merged.map((row) => row.id)).toEqual(["a", "b", "c"]);
  });

  it("writes a calm unread sentence", () => {
    expect(unreadSummary(0)).toContain("اتقرأت");
    expect(unreadSummary(1)).toBe("رسالة واحدة جديدة");
    expect(unreadSummary(2)).toBe("رسالتين جداد");
    expect(unreadSummary(3)).toBe("3 رسائل جديدة");
    expect(unreadSummary(12)).toBe("12 رسالة جديدة");
  });
});
