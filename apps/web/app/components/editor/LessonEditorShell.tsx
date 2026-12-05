"use client";

import { SaveStatus } from "@/app/hooks/useAutosave";

interface LessonEditorShellProps {
  breadcrumb: { course: string; section: string; lesson: string };
  lessonType: string;
  saveStatus: SaveStatus;
  lastSavedAt: Date | null;
  saveError?: string | null;
  onSave: () => void;
  onPreview?: () => void;
  onPublish?: () => void;
  children: React.ReactNode;
  settingsPanel?: React.ReactNode;
}

const statusLabels: Record<SaveStatus, { text: string; color: string }> = {
  idle: { text: "لا تغييرات غير محفوظة", color: "var(--tc-ink-dim, #a1a1aa)" },
  dirty: { text: "تغييرات غير محفوظة", color: "#fbbf24" },
  saving: { text: "جاري الحفظ…", color: "#93c5fd" },
  saved: { text: "تم الحفظ", color: "#34d399" },
  error: { text: "فشل الحفظ", color: "#fca5a5" },
};

export default function LessonEditorShell({
  breadcrumb,
  lessonType,
  saveStatus,
  lastSavedAt,
  saveError,
  onSave,
  onPreview,
  onPublish,
  children,
  settingsPanel,
}: LessonEditorShellProps) {
  const status = statusLabels[saveStatus];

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
              color: "var(--tc-ink-dim, #a1a1aa)",
              marginBottom: 4,
            }}
            aria-label="breadcrumb"
          >
            {breadcrumb.course} › {breadcrumb.section}
          </nav>
          <h1 style={{ margin: 0 }}>{breadcrumb.lesson}</h1>
          <span
            className="pub-chip"
            style={{ marginTop: 8, display: "inline-flex" }}
          >
            {lessonType}
          </span>
          <div
            role="status"
            aria-live="polite"
            style={{
              fontSize: 16,
              color: status.color,
              minHeight: 24,
              marginTop: 6,
              lineHeight: 1.4,
            }}
          >
            {status.text}
            {saveStatus === "saved" && lastSavedAt && (
              <span style={{ color: "var(--tc-ink-dim, #a1a1aa)" }}>
                {" "}
                —{" "}
                {lastSavedAt.toLocaleTimeString("ar-EG", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
            {saveStatus === "error" && saveError && <span> — {saveError}</span>}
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
              minHeight: 44,
              fontSize: 16,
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
                minHeight: 44,
                fontSize: 16,
              }}
            >
              معاينة
            </button>
          )}
          {onPublish && (
            <button
              type="button"
              onClick={onPublish}
              style={{ minHeight: 44, fontSize: 16 }}
            >
              نشر
            </button>
          )}
        </div>
      </div>

      {/* Layout: Editor + Settings */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: settingsPanel ? "1fr 280px" : "1fr",
          gap: "var(--space-lg)",
        }}
      >
        <div>{children as any}</div>
        {settingsPanel && <aside>{settingsPanel}</aside>}
      </div>
    </div>
  );
}
