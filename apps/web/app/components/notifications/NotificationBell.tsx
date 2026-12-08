"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, type NotificationRecord } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth";
import { relativeTime } from "./relative-time";
import styles from "./NotificationBell.module.css";

const POLL_MS = 60_000;
const PANEL_WIDTH = 340;
const PANEL_MAX_HEIGHT = 430;

const TYPE_GLYPH: Record<NotificationRecord["type"], string> = {
  EXAM_GRADED: "✓",
  ASSIGNMENT_GRADED: "✎",
  CERTIFICATE_ISSUED: "◆",
  LESSON_PUBLISHED: "▶",
};

interface PanelPosition {
  left: number;
  top?: number;
  bottom?: number;
  width: number;
}

/**
 * The notification bell.
 *
 * Reads only the signed-in user's own rows, polls quietly, and marks a row as
 * read when it is opened. The panel is rendered in a portal so the teacher
 * rail's overflow never clips it. `tone` only switches the palette.
 */
export function NotificationBell({
  tone = "dark",
  label = "الإشعارات",
  allHref,
}: {
  tone?: "dark" | "light";
  label?: string;
  allHref?: string;
}) {
  const { token } = useAuth();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PanelPosition | null>(null);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (quiet = false) => {
      if (!token) return;
      if (!quiet) setLoading(true);
      try {
        const result = await api.listNotifications(token, { limit: 12 });
        setItems(result.notifications);
        setUnread(result.unreadCount);
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void load(true);
    const id = window.setInterval(() => void load(true), POLL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  // Refresh when the tab becomes visible again (a student returning later).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const place = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(PANEL_WIDTH, window.innerWidth - 24);
    const rtl = getComputedStyle(document.documentElement).direction === "rtl";
    // Align the panel's end edge with the trigger's end edge.
    let left = rtl ? rect.right - width : rect.left;
    left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
    if (rect.bottom + PANEL_MAX_HEIGHT + 16 <= window.innerHeight) {
      setPos({ left, top: rect.bottom + 10, width });
    } else {
      setPos({
        left,
        bottom: Math.max(12, window.innerHeight - rect.top + 10),
        width,
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    place();
    const onDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onResize = () => place();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open, place]);

  async function openItem(item: NotificationRecord) {
    setOpen(false);
    if (item.readAt || !token) return;
    setItems((current) =>
      current.map((row) =>
        row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row,
      ),
    );
    setUnread((count) => Math.max(0, count - 1));
    try {
      await api.markNotificationRead(token, item.id);
    } catch {
      void load(true);
    }
  }

  async function markAll() {
    if (!token) return;
    const stamp = new Date().toISOString();
    setItems((current) =>
      current.map((row) => (row.readAt ? row : { ...row, readAt: stamp })),
    );
    setUnread(0);
    try {
      await api.markAllNotificationsRead(token);
    } catch {
      void load(true);
    }
  }

  if (!token) return null;

  const panel = (
    <div
      ref={panelRef}
      className={styles.panel}
      data-tone={tone}
      role="dialog"
      aria-label={label}
      style={{
        left: pos?.left,
        top: pos?.top,
        bottom: pos?.bottom,
        width: pos?.width,
      }}
    >
      <header className={styles.head}>
        <strong>الإشعارات</strong>
        {unread > 0 && (
          <button type="button" className={styles.markAll} onClick={markAll}>
            علّم الكل كمقروء
          </button>
        )}
      </header>

      {loading && items.length === 0 ? (
        <p className={styles.state}>بنجيب إشعاراتك…</p>
      ) : failed && items.length === 0 ? (
        <p className={styles.state}>تعذر تحميل الإشعارات.</p>
      ) : items.length === 0 ? (
        <p className={styles.state}>مفيش إشعارات جديدة.</p>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => {
            const content = (
              <>
                <span
                  className={styles.glyph}
                  data-type={item.type}
                  aria-hidden="true"
                >
                  {TYPE_GLYPH[item.type]}
                </span>
                <span className={styles.copy}>
                  <span className={styles.title}>{item.title}</span>
                  {item.body && (
                    <span className={styles.body}>{item.body}</span>
                  )}
                  <span className={styles.time}>
                    {relativeTime(item.createdAt)}
                  </span>
                </span>
                {!item.readAt && (
                  <span className={styles.unreadDot} aria-label="غير مقروء" />
                )}
              </>
            );
            return (
              <li key={item.id} data-unread={!item.readAt}>
                {item.href ? (
                  <Link
                    href={item.href}
                    className={styles.row}
                    onClick={() => void openItem(item)}
                  >
                    {content}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={styles.row}
                    onClick={() => void openItem(item)}
                  >
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {allHref ? (
        <Link
          href={allHref}
          className={styles.allLink}
          onClick={() => setOpen(false)}
        >
          كل الإشعارات
          <span aria-hidden> ←</span>
        </Link>
      ) : null}
    </div>
  );

  return (
    <div className={styles.root} data-tone={tone}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-label={unread > 0 ? `${label} (${unread} غير مقروء)` : label}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={label}
        onClick={() => {
          setOpen((value) => !value);
          if (!open) void load();
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8.5a6 6 0 1 0-12 0c0 5-2 6.2-2 6.2h16s-2-1.2-2-6.2" />
          <path d="M10.3 18.6a2 2 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && pos && typeof document !== "undefined"
        ? createPortal(panel, document.body)
        : null}
    </div>
  );
}
