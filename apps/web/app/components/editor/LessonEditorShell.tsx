"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SaveStatus } from "@/app/hooks/useAutosave";

interface LessonEditorShellProps {
  breadcrumb: {
    course: string;
    section: string;
    lesson: string;
    /** Course workspace the breadcrumb links back to. */
    courseHref?: string;
  };
  lessonType: string;
  saveStatus: SaveStatus;
  lastSavedAt: Date | null;
  saveError?: string | null;
  onSave: () => void;
  onRetry?: () => void;
  onPreview?: () => void;
  onPublish?: () => void;
  children: React.ReactNode;
  settingsPanel?: React.ReactNode;
}

const statusLabels: Record<SaveStatus, { text: string; color: string }> = {
  idle: { text: "لا تغييرات غير محفوظة", color: "var(--tc-ink-dim, #a1a1aa)" },
  dirty: { text: "تغييرات غير محفوظة", color: "#fbbf24" },
  saving: { text: "جارٍ الحفظ…", color: "#34d399" },
  saved: { text: "تم الحفظ", color: "#34d399" },
  error: { text: "فشل الحفظ", color: "#fca5a5" },
};

function relativeSavedAt(savedAt: Date, now: number): string {
  const seconds = Math.max(0, Math.round((now - savedAt.getTime()) / 1000));
  if (seconds < 60) return "قبل لحظات";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `قبل ${minutes} دقيقة`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `قبل ${hours} ساعة`;
  return `قبل ${Math.floor(hours / 24)} يوم`;
}

export default function LessonEditorShell({
  breadcrumb,
  lessonType,
  saveStatus,
  lastSavedAt,
  saveError,
  onSave,
  onRetry,
  onPreview,
  onPublish,
  children,
  settingsPanel,
}: LessonEditorShellProps) {
  const status = statusLabels[saveStatus];
  const [showSaving, setShowSaving] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [online, setOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine,
  );
  const retriedRef = useRef(false);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        onSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onSave]);

  useEffect(() => {
    if (saveStatus !== "error") {
      retriedRef.current = false;
      return;
    }
    const retryOnReconnect = () => {
      if (retriedRef.current || !navigator.onLine) return;
      retriedRef.current = true;
      onRetry?.();
    };
    window.addEventListener("online", retryOnReconnect);
    return () => window.removeEventListener("online", retryOnReconnect);
  }, [saveStatus, onRetry]);

  useEffect(() => {
    if (saveStatus !== "saving") {
      setShowSaving(false);
      return;
    }
    const timer = window.setTimeout(() => setShowSaving(true), 400);
    return () => window.clearTimeout(timer);
  }, [saveStatus]);

  useEffect(() => {
    if (!lastSavedAt) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [lastSavedAt]);

  const statusText =
    saveStatus === "saving"
      ? showSaving
        ? status.text
        : ""
      : saveStatus === "saved" && lastSavedAt
        ? `${status.text} · ${relativeSavedAt(lastSavedAt, now)}`
        : status.text;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-md)",
      }}
    >
      {/* Toolbar: one header only */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "var(--space-md)",
          flexWrap: "wrap",
          paddingBottom: "var(--space-md)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <nav
            style={{
              fontSize: 16,
              color: "var(--tc-ink, #f4f4f6)",
              marginBottom: 4,
            }}
            aria-label="breadcrumb"
          >
            <Link href="/teacher/courses">كورساتي</Link> ›{" "}
            {breadcrumb.courseHref ? (
              <Link href={breadcrumb.courseHref}>
                <bdi>{breadcrumb.course}</bdi>
              </Link>
            ) : (
              <bdi>{breadcrumb.course}</bdi>
            )}{" "}
            ›{" "}
            <span aria-current="page">
              <bdi>{breadcrumb.lesson}</bdi>
            </span>
            {breadcrumb.section ? (
              <span className="pub-chip" style={{ marginInlineStart: 8 }}>
                <bdi>{breadcrumb.section}</bdi>
              </span>
            ) : null}
          </nav>
          <h1 style={{ margin: 0 }}>
            <bdi>{breadcrumb.lesson}</bdi>
          </h1>
          <span
            className="pub-chip"
            style={{ marginTop: 8, display: "inline-flex" }}
          >
            <bdi>{lessonType}</bdi>
          </span>
          <div
            role="status"
            aria-live="polite"
            className="lp-save-status"
            style={{
              fontSize: 16,
              color: status.color,
              minHeight: 24,
              marginTop: 6,
              lineHeight: 1.4,
            }}
          >
            {saveStatus === "dirty" ? (
              <span className="lp-save-dot" aria-hidden="true" />
            ) : null}
            <span>{statusText}</span>
            {saveStatus === "error" && saveError ? (
              <span className="lp-save-error">
                {" "}
                — <bdi>{saveError}</bdi>
              </span>
            ) : null}
            {saveStatus === "error" && onRetry ? (
              <button type="button" className="lp-save-retry" onClick={onRetry}>
                إعادة المحاولة
              </button>
            ) : null}
            <span className="lp-save-kbd" aria-hidden="true" dir="ltr">
              <kbd>Ctrl</kbd>+<kbd>S</kbd>
            </span>
          </div>
        </div>

        <div
          style={{ display: "flex", gap: "var(--space-sm)", flexWrap: "wrap" }}
        >
          <button
            type="button"
            onClick={onSave}
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
              minHeight: 48,
              fontSize: 18,
            }}
          >
            حفظ
          </button>
          {onPreview && (
            <button
              type="button"
              onClick={onPreview}
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-subtle)",
                minHeight: 48,
                fontSize: 18,
              }}
            >
              معاينة
            </button>
          )}
          {onPublish && (
            <button
              type="button"
              onClick={onPublish}
              className="pub-btn pub-btn-primary"
              style={{ minHeight: 48, fontSize: 18 }}
            >
              نشر
            </button>
          )}
        </div>
      </div>

      {saveStatus === "error" ? (
        <div className="lp-save-banner" role="status">
          <span>
            {online
              ? "تعذر الحفظ الآن. بياناتك لم تضِع."
              : "الخدمة غير متاحة مؤقتًا. بياناتك لم تضِع."}
          </span>
          {onRetry ? (
            <button type="button" className="lp-save-retry" onClick={onRetry}>
              إعادة المحاولة
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Layout: Editor + Settings */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: settingsPanel
            ? "repeat(auto-fit, minmax(280px, 1fr))"
            : "1fr",
          gap: "var(--space-lg)",
        }}
      >
        <div style={{ minWidth: 0 }}>{children as any}</div>
        {settingsPanel && (
          <aside style={{ minWidth: 0 }}>{settingsPanel}</aside>
        )}
      </div>
    </div>
  );
}
