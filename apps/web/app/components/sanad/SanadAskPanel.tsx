"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth";
import {
  ASK_MAX_LENGTH,
  ASK_PANEL_ID,
  ASK_PANEL_TITLE_ID,
} from "./help-dock-config";
import {
  mapEvidence,
  sanadErrorCopy,
  toArabicNumber,
  type EvidenceCard,
  type EvidenceView,
} from "./help-dock-utils";
import { branchLabel } from "./sanad-console-utils";

/**
 * «كراسة س / ج» — the SANAD ask panel opened from the Help Dock.
 *
 * Every line comes from the real SANAD contract (extractive passages only):
 * the strongest passage stands in for «ج», the rest are numbered evidence.
 * Nothing is generated here and no score is shown to students.
 */

const PANEL_FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

type EntryState = "searching" | "done" | "empty" | "cancelled" | "error";

interface Entry {
  id: string;
  question: string;
  state: EntryState;
  view?: EvidenceView;
  error?: string;
  errorAction?: "retry" | "login" | "none";
}

function newEntryId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `sanad-ask-${Date.now()}`;
  }
}

function SearchingLine({
  elapsed,
  onCancel,
}: {
  elapsed: number;
  onCancel: () => void;
}) {
  const showCancel = elapsed >= 8;
  return (
    <div className="shd-search" role="status">
      <span className="shd-search-line" aria-hidden />
      <span className="shd-search-copy">
        {showCancel
          ? `بقاله ${toArabicNumber(elapsed)} ثانية`
          : "بيدوّر في المصادر…"}
      </span>
      {showCancel ? (
        <button type="button" className="shd-text-btn" onClick={onCancel}>
          إلغاء
        </button>
      ) : null}
    </div>
  );
}

function EvidenceItem({ card }: { card: EvidenceCard }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  const canExpand = card.text.length > 180;

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `${card.text}\n\nالمصدر: ${card.sourceId}`,
      );
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    window.setTimeout(() => setCopied(null), 1600);
  }

  return (
    <li className="shd-card">
      <header className="shd-card-head">
        <span className="shd-card-num" aria-hidden>
          {toArabicNumber(card.number)}
        </span>
        <span className="shd-branch">{branchLabel(card.branch)}</span>
        <span className="shd-source" title={`${card.sourceId} · ${card.chunkId}`}>
          {card.sourceId}
        </span>
      </header>
      <blockquote
        className={`shd-card-excerpt${expanded ? " is-open" : ""}`}
        dir="auto"
      >
        {card.text}
      </blockquote>
      <footer className="shd-card-foot">
        {canExpand ? (
          <button
            type="button"
            className="shd-text-btn"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "اقصر النص" : "اقرأ النص كامل"}
          </button>
        ) : null}
        <button type="button" className="shd-text-btn" onClick={() => void copy()}>
          {copied === "ok"
            ? "اتنسخ ✓"
            : copied === "fail"
              ? "تعذر النسخ"
              : "انسخ مع المصدر"}
        </button>
      </footer>
    </li>
  );
}

function EvidenceCards({ cards }: { cards: EvidenceCard[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? cards : cards.slice(0, 3);
  return (
    <section className="shd-evidence" aria-label="الشواهد">
      <p className="shd-evidence-head">
        الشواهد <span aria-hidden>·</span> {toArabicNumber(cards.length)}
      </p>
      <ol className="shd-cards">
        {visible.map((card) => (
          <EvidenceItem key={`${card.number}-${card.chunkId}`} card={card} />
        ))}
      </ol>
      {cards.length > 3 ? (
        <button
          type="button"
          className="shd-text-btn shd-more"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll
            ? "عرض أقل"
            : `عرض المزيد (${toArabicNumber(cards.length - 3)})`}
        </button>
      ) : null}
    </section>
  );
}

function EntryBlock({
  entry,
  elapsed,
  onCancel,
  onRetry,
  onEdit,
}: {
  entry: Entry;
  elapsed: number;
  onCancel: () => void;
  onRetry: (question: string) => void;
  onEdit: (question: string) => void;
}) {
  return (
    <article className="shd-entry" aria-label={entry.question}>
      <div className="shd-line shd-line-q">
        <span className="shd-margin-label" aria-hidden>
          س
        </span>
        <p className="shd-question" dir="auto">
          {entry.question}
        </p>
      </div>

      <div className="shd-line shd-line-a">
        <span className="shd-margin-label" aria-hidden>
          ج
        </span>

        {entry.state === "searching" ? (
          <SearchingLine elapsed={elapsed} onCancel={onCancel} />
        ) : null}

        {entry.state === "done" && entry.view?.top ? (
          <div className="shd-answer">
            <p className="shd-answer-kicker">أقرب نص من المصدر</p>
            <blockquote className="shd-answer-text" dir="auto">
              {entry.view.top.text}
            </blockquote>
            <p className="shd-answer-source">
              <span className="shd-branch">
                {branchLabel(entry.view.top.branch)}
              </span>
              <span
                className="shd-source"
                title={`${entry.view.top.sourceId} · ${entry.view.top.chunkId}`}
              >
                {entry.view.top.sourceId}
              </span>
            </p>
            {entry.view.rest.length > 0 ? (
              <EvidenceCards cards={entry.view.rest} />
            ) : null}
          </div>
        ) : null}

        {entry.state === "empty" ? (
          <div className="shd-weak">
            <p>ملقيتش في المصادر حاجة تجاوب السؤال ده بثقة.</p>
            <button
              type="button"
              className="shd-pill-btn"
              onClick={() => onEdit(entry.question)}
            >
              جرّب تكتبه بطريقة تانية
            </button>
          </div>
        ) : null}

        {entry.state === "cancelled" ? (
          <div className="shd-inline-state">
            <span>اتلغى</span>
            <button
              type="button"
              className="shd-text-btn"
              onClick={() => onRetry(entry.question)}
            >
              اسأل تاني
            </button>
          </div>
        ) : null}

        {entry.state === "error" ? (
          <div className="shd-inline-state shd-inline-state--error">
            <span>{entry.error}</span>
            {entry.errorAction === "retry" ? (
              <button
                type="button"
                className="shd-text-btn"
                onClick={() => onRetry(entry.question)}
              >
                حاول تاني
              </button>
            ) : null}
            {entry.errorAction === "login" ? (
              <Link className="shd-text-btn" href="/login">
                سجّل الدخول من جديد
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export default function SanadAskPanel({ onClose }: { onClose: () => void }) {
  const { token } = useAuth();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [question, setQuestion] = useState("");
  const [composerError, setComposerError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const [isMobile, setIsMobile] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const confirmRef = useRef(false);
  const finePointerRef = useRef(false);
  const atBottomRef = useRef(true);

  const busy = entries.some((entry) => entry.state === "searching");
  const searchingId = entries.find((entry) => entry.state === "searching")?.id;

  const close = useCallback(() => {
    abortRef.current?.abort();
    onClose();
  }, [onClose]);

  useEffect(() => {
    confirmRef.current = confirmClear;
  }, [confirmClear]);

  useEffect(() => {
    finePointerRef.current = window.matchMedia(
      "(hover: hover) and (pointer: fine)",
    ).matches;
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // Focus, Esc, and the Tab trap that only applies to the mobile modal sheet.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    panel.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (confirmRef.current) {
          setConfirmClear(false);
        } else {
          close();
        }
        return;
      }
      if (!isMobile || event.key !== "Tab" || !panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(PANEL_FOCUSABLE),
      ).filter((element) => element.getClientRects().length > 0);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      previous?.focus();
    };
  }, [close, isMobile]);

  // Mobile sheet = modal: the page behind must not scroll.
  useEffect(() => {
    if (!isMobile) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [isMobile]);

  // Elapsed seconds for the running search (some SANAD queries take ~45s).
  useEffect(() => {
    if (!searchingId) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    setElapsed(0);
    const timer = window.setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [searchingId]);

  // Follow new entries only when the student is already at the bottom.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !atBottomRef.current) return;
    body.scrollTop = body.scrollHeight;
  }, [entries]);

  const ask = useCallback(
    async (raw: string) => {
      const clean = raw.trim();
      if (!clean || !token || abortRef.current) return;

      const controller = new AbortController();
      abortRef.current = controller;
      const id = newEntryId();
      setEntries((current) => [
        ...current,
        { id, question: clean, state: "searching" },
      ]);
      setQuestion("");
      setComposerError(null);
      setAnnouncement("");

      try {
        const result = await api.askSanadEvidence(token, {
          question: clean,
          signal: controller.signal,
        });
        const view = mapEvidence(result);
        setEntries((current) =>
          current.map((entry) =>
            entry.id === id
              ? { ...entry, state: view.total > 0 ? "done" : "empty", view }
              : entry,
          ),
        );
        setAnnouncement(
          view.total > 0 ? "وصلت الإجابة" : "مفيش دليل كافي على السؤال",
        );
      } catch (error) {
        if (controller.signal.aborted) {
          setEntries((current) =>
            current.map((entry) =>
              entry.id === id ? { ...entry, state: "cancelled" } : entry,
            ),
          );
        } else {
          const status = error instanceof ApiError ? error.status : 0;
          const copy = sanadErrorCopy(status);
          setEntries((current) =>
            current.map((entry) =>
              entry.id === id
                ? {
                    ...entry,
                    state: "error",
                    error: copy.message,
                    errorAction: copy.action,
                  }
                : entry,
            ),
          );
          setAnnouncement(copy.message);
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [token],
  );

  function submit() {
    const clean = question.trim();
    if (!clean || busy) return;
    if (clean.length > ASK_MAX_LENGTH) {
      setComposerError(
        `السؤال أطول من ${toArabicNumber(ASK_MAX_LENGTH)} حرف — اختصره شوية.`,
      );
      return;
    }
    void ask(clean);
  }

  function cancel() {
    abortRef.current?.abort();
  }

  function clearAll() {
    abortRef.current?.abort();
    setEntries([]);
    setQuestion("");
    setComposerError(null);
    setConfirmClear(false);
  }

  function editQuestion(value: string) {
    setQuestion(value);
    setComposerError(null);
    window.requestAnimationFrame(() => {
      composerRef.current?.focus();
    });
  }

  function resizeComposer() {
    const element = composerRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 5 * 26)}px`;
  }

  const counter = useMemo(() => {
    if (question.length < ASK_MAX_LENGTH * 0.8) return null;
    return `${toArabicNumber(question.length)} / ${toArabicNumber(ASK_MAX_LENGTH)} حرف`;
  }, [question.length]);

  return (
    <div
      id={ASK_PANEL_ID}
      ref={panelRef}
      className="shd shd-panel"
      role="dialog"
      aria-modal={isMobile}
      aria-labelledby={ASK_PANEL_TITLE_ID}
      tabIndex={-1}
    >
      <header className="shd-panel-head">
        <div className="shd-panel-title">
          <span className="shd-mark" aria-hidden>
            س
            <span className="shd-cite">١</span>
          </span>
          <div>
            <h2 id={ASK_PANEL_TITLE_ID}>اسأل سند</h2>
            <p className="shd-panel-sub">استرجاع من المصادر — بدون إجابة مختلقة</p>
          </div>
        </div>
        <div className="shd-panel-actions">
          <button
            type="button"
            className="shd-text-btn"
            disabled={entries.length === 0}
            onClick={() => setConfirmClear(true)}
          >
            سؤال جديد
          </button>
          <button
            type="button"
            className="shd-close"
            aria-label="إغلاق"
            onClick={close}
          >
            ×
          </button>
        </div>
      </header>

      {confirmClear ? (
        <div className="shd-confirm" role="alertdialog" aria-label="تأكيد المسح">
          <span>هتمسح الأسئلة الحالية؟</span>
          <button type="button" className="shd-text-btn" onClick={clearAll}>
            امسح
          </button>
          <button
            type="button"
            className="shd-text-btn"
            onClick={() => setConfirmClear(false)}
          >
            رجوع
          </button>
        </div>
      ) : null}

      <div
        className="shd-panel-body"
        ref={bodyRef}
        onScroll={(event) => {
          const body = event.currentTarget;
          atBottomRef.current =
            body.scrollHeight - body.scrollTop - body.clientHeight < 80;
        }}
      >
        {entries.length === 0 ? (
          <div className="shd-empty">
            <p>اكتب سؤالك، وسند هيرجعلك بالنص من المصدر.</p>
            <Link className="shd-text-btn" href="/student/sanad">
              أو افتح مساحة سند الكاملة
            </Link>
          </div>
        ) : null}

        {entries.map((entry) => (
          <EntryBlock
            key={entry.id}
            entry={entry}
            elapsed={elapsed}
            onCancel={cancel}
            onRetry={(value) => void ask(value)}
            onEdit={editQuestion}
          />
        ))}

        <p className="shd-sr-only" aria-live="polite">
          {announcement}
        </p>
      </div>

      <div className="shd-composer">
        <div className="shd-compose-row">
          <textarea
            ref={composerRef}
            className="shd-composer-input"
            aria-label="سؤالك لسند"
            placeholder="اكتب سؤالك هنا…"
            rows={1}
            dir="auto"
            value={question}
            onChange={(event) => {
              setQuestion(event.target.value);
              setComposerError(null);
              resizeComposer();
            }}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                finePointerRef.current
              ) {
                event.preventDefault();
                submit();
              }
            }}
          />
          <button
            type="button"
            className="shd-send"
            disabled={!question.trim() || busy}
            onClick={submit}
          >
            اسأل
          </button>
        </div>
        <div className="shd-composer-meta">
          <span>{counter}</span>
          <span className="shd-composer-note">
            سند بيوريك المصدر، والكلمة الأخيرة للمستر.
          </span>
        </div>
        {composerError ? (
          <p className="shd-form-error" role="alert">
            {composerError}
          </p>
        ) : null}
      </div>
    </div>
  );
}
