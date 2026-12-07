"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  ApiError,
  type SanadEvidenceResult,
  type SanadLibrary,
} from "@/app/lib/api";
import { SANAD_BRANCHES } from "@/app/lib/sanad-branches";
import SanadPassageCard from "./SanadPassageCard";
import SanadLibraryPanel from "./SanadLibraryPanel";
import {
  allCitations,
  branchLabel,
  buildEvidenceMarkdown,
  consoleSearch,
  evidenceFileName,
  formatLatency,
  historyKey,
  parseConsoleParams,
  pushRecent,
  readHistory,
  statusLabel,
  statusTone,
  validBranch,
} from "./sanad-console-utils";
import { useSanadStatus } from "./useSanadStatus";

type Role = "student" | "teacher";

const COPY: Record<
  Role,
  {
    eyebrow: string;
    title: string;
    lead: string;
    placeholder: string;
    suggestions: string[];
  }
> = {
  student: {
    eyebrow: "مساحة الطالب",
    title: "اسأل سند واسترجع الدليل",
    lead: "خدمة استدلال عربية تبحث في مكتبة اللغة العربية وتعيد المقاطع نفسها مع مصدرها — بدون اختلاق إجابة.",
    placeholder: "مثال: ما الفرق بين الحال والتمييز؟",
    suggestions: [
      "ما الفرق بين الحال والتمييز؟",
      "أعرب: كتب الطالب الدرس.",
      "اذكر أنواع التشبيه في البلاغة.",
    ],
  },
  teacher: {
    eyebrow: "مساحة المعلم",
    title: "وحدة سند للاستدلال",
    lead: "استكشف الأدلة قبل التصحيح: كل مقطع يظهر بمعرّفه ومصدره ودرجته، لتقرأ مرجع الحكم بدلًا من تخمينه.",
    placeholder: "مثال: ما مواضع الاستشهاد على الاستعارة المكنية؟",
    suggestions: [
      "ما مواضع الاستشهاد على الاستعارة المكنية؟",
      "القاعدة النحوية في رفع الفاعل",
      "أمثلة على أسلوب الاستفهام البلاغي",
    ],
  },
};

export default function SanadConsole({ role }: { role: Role }) {
  const { token } = useAuth();
  const copy = COPY[role];

  const [branch, setBranch] = useState("all");
  const [question, setQuestion] = useState("");
  const [askedQuery, setAskedQuery] = useState("");
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<SanadEvidenceResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [library, setLibrary] = useState<SanadLibrary | null>(null);

  const {
    status,
    loading: statusLoading,
    refresh: refreshStatus,
  } = useSanadStatus(token, 30_000);
  const tone = statusTone(status);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setHistory(readHistory(window.localStorage, historyKey(role)));
  }, [role]);

  // The library description is server-side truth (sanad.scope.ts); the UI
  // only renders it. A failure hides the panel instead of inventing counts.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .getSanadLibrary(token)
      .then((value) => {
        if (!cancelled) setLibrary(value);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [token]);

  // "/" jumps to the ask field from anywhere on the page (unless already
  // typing in a form control).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const input = document.getElementById("sn-question");
      if (!input) return;
      event.preventDefault();
      input.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const remember = useCallback(
    (text: string) => {
      setHistory((current) => {
        const next = pushRecent(current, text);
        try {
          window.localStorage.setItem(historyKey(role), JSON.stringify(next));
        } catch {
          // Private mode / quota: history is a convenience, never required.
        }
        return next;
      });
    },
    [role],
  );

  const writeUrl = useCallback((nextBranch: string, asked?: string) => {
    if (typeof window === "undefined") return;
    // The console owns its own URL state. `replaceState` keeps the SPA alive
    // (no Next navigation) and makes a reload/share reproduce the same query.
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${consoleSearch(nextBranch, asked)}`,
    );
  }, []);

  const ask = useCallback(
    async (text: string, branchOverride?: string) => {
      const clean = text.trim();
      if (!token || !clean || asking) return;
      const activeBranch = validBranch(branchOverride ?? null) ?? branch;
      setBranch(activeBranch);
      setAsking(true);
      setError(null);
      setResult(null);
      setAskedQuery(clean);
      writeUrl(activeBranch, clean);
      try {
        const res = await api.askSanadEvidence(token, {
          question: clean,
          branch: activeBranch,
          topK: 5,
        });
        setResult(res);
        remember(clean);
      } catch (e) {
        if (e instanceof ApiError && e.status === 503) {
          setError(
            "خدمة سند غير متاحة الآن. تأكد من تشغيل الخدمة ثم أعد المحاولة.",
          );
        } else {
          setError(
            e instanceof ApiError
              ? e.message
              : "تعذر الاتصال بخدمة سند. حاول مرة أخرى.",
          );
        }
      } finally {
        setAsking(false);
      }
    },
    [asking, branch, remember, token, writeUrl],
  );

  // Shareable state: `?branch=nahw&q=...` restores the branch, prefills the
  // question, and runs it once after the session token is ready.
  const sharedQuestionRan = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = parseConsoleParams(window.location.search);
    const sharedBranch = validBranch(params.branch);
    if (sharedBranch) setBranch(sharedBranch);
    if (params.question) setQuestion(params.question);
  }, []);

  useEffect(() => {
    if (!token || sharedQuestionRan.current) return;
    sharedQuestionRan.current = true;
    const params = parseConsoleParams(window.location.search);
    if (!params.question) return;
    void ask(params.question, validBranch(params.branch) ?? undefined);
  }, [ask, token]);

  const maxScore = useMemo(
    () =>
      Math.max(0, ...(result?.passages.map((passage) => passage.score) ?? [])),
    [result],
  );

  async function copyAllCitations() {
    if (!result?.passages.length) return;
    try {
      await navigator.clipboard.writeText(allCitations(result.passages));
      setCopied("__all__");
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setError("تعذر نسخ الاستشهادات من المتصفح.");
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied("__link__");
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setError("تعذر نسخ الرابط من المتصفح.");
    }
  }

  function clearHistory() {
    setHistory([]);
    try {
      window.localStorage.removeItem(historyKey(role));
    } catch {
      // ignore
    }
  }

  /** Download the current evidence set as Markdown (client-side only). */
  function exportEvidence() {
    if (!result) return;
    const markdown = buildEvidenceMarkdown({
      question: askedQuery,
      branch: result.branch,
      retrievalMs: result.retrievalMs,
      engine: result.engine,
      passages: result.passages,
    });
    const url = URL.createObjectURL(
      new Blob([markdown], { type: "text/markdown;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = evidenceFileName();
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const branchCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of library?.branches ?? []) map[item.id] = item.sourceCount;
    return map;
  }, [library]);

  return (
    <section className="sn" dir="rtl" aria-label="وحدة سند للاستدلال">
      <header className="sn-head">
        <div className="sn-brand">
          <span className="sn-mark" aria-hidden>
            سند
          </span>
          <div className="sn-brand-copy">
            <p className="sn-eyebrow">{copy.eyebrow} · SANAD RAG</p>
            <h1 className="sn-title">{copy.title}</h1>
            <p className="sn-lead">{copy.lead}</p>
          </div>
        </div>

        <div className={`sn-status sn-status--${tone}`} role="status">
          <span className="sn-dot" aria-hidden />
          <span>{statusLabel(status)}</span>
          {status ? (
            <span className="sn-status-ms">
              {formatLatency(status.latencyMs)}
            </span>
          ) : null}
          <button
            type="button"
            className="sn-refresh"
            onClick={refreshStatus}
            disabled={statusLoading || !token}
            aria-label="تحديث حالة الخدمة"
            title="تحديث حالة الخدمة"
          >
            {statusLoading ? "…" : "↻"}
          </button>
        </div>
      </header>

      <div className="sn-body">
        <div className="sn-main">
          <div className="sn-branches" role="group" aria-label="فرع المكتبة">
            {SANAD_BRANCHES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`sn-chip${branch === item.id ? " is-active" : ""}`}
                aria-pressed={branch === item.id}
                onClick={() => {
                  setBranch(item.id);
                  writeUrl(item.id, askedQuery || undefined);
                }}
              >
                {item.label}
                {item.id !== "all" && branchCounts[item.id] ? (
                  <span className="sn-chip-count">{branchCounts[item.id]}</span>
                ) : null}
              </button>
            ))}
          </div>

          <form
            className="sn-ask"
            onSubmit={(event) => {
              event.preventDefault();
              ask(question);
            }}
          >
            <label className="sn-label" htmlFor="sn-question">
              سؤالك للمكتبة{" "}
              <kbd className="sn-kbd" title="اختصار: /">
                /
              </kbd>
            </label>
            <div className="sn-ask-row">
              <div className="sn-input-wrap">
                <input
                  id="sn-question"
                  className="sn-input"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setQuestion("");
                  }}
                  placeholder={copy.placeholder}
                  autoComplete="off"
                  maxLength={2000}
                />
                {question ? (
                  <button
                    type="button"
                    className="sn-clear"
                    onClick={() => setQuestion("")}
                    aria-label="مسح السؤال"
                    title="مسح السؤال (Esc)"
                  >
                    ×
                  </button>
                ) : null}
              </div>
              <button
                type="submit"
                className="sn-submit"
                disabled={asking || !question.trim() || !token}
              >
                {asking ? (
                  <>
                    <span className="sn-spinner" aria-hidden /> جارٍ الاسترجاع…
                  </>
                ) : (
                  "اسأل سند"
                )}
              </button>
            </div>
          </form>

          <div className="sn-suggestions">
            <span>جرّب:</span>
            {copy.suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="sn-suggestion"
                onClick={() => {
                  setQuestion(suggestion);
                  ask(suggestion);
                }}
                disabled={asking}
              >
                {suggestion}
              </button>
            ))}
          </div>

          {history.length > 0 ? (
            <div className="sn-history" aria-label="آخر الأسئلة">
              <span>آخر الأسئلة:</span>
              {history.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="sn-history-chip"
                  title={item}
                  onClick={() => {
                    setQuestion(item);
                    ask(item);
                  }}
                  disabled={asking}
                >
                  {item}
                </button>
              ))}
              <button
                type="button"
                className="sn-history-clear"
                onClick={clearHistory}
                aria-label="مسح آخر الأسئلة"
                title="مسح آخر الأسئلة"
              >
                ×
              </button>
            </div>
          ) : null}

          {error ? (
            <p className="sn-error" role="alert">
              {error}
            </p>
          ) : null}

          {asking ? (
            <div className="sn-skeleton" aria-hidden>
              <span />
              <span />
              <span />
            </div>
          ) : null}

          <div aria-live="polite">
            {!asking && result ? (
              <div className="sn-results">
                <div className="sn-results-head">
                  <strong>
                    {result.passages.length === 0
                      ? "لا توجد أدلة مسترجعة"
                      : `${result.passages.length} مقطع مسترجع`}
                  </strong>
                  <span className="sn-results-meta">
                    {branchLabel(result.branch)} ·{" "}
                    {formatLatency(result.retrievalMs)}
                    {result.passages.length > 0 ? (
                      <>
                        <button
                          type="button"
                          className="sn-copy"
                          onClick={() => void copyAllCitations()}
                        >
                          {copied === "__all__"
                            ? "تم نسخ الكل ✓"
                            : "نسخ كل الاستشهادات"}
                        </button>
                        <button
                          type="button"
                          className="sn-copy"
                          onClick={exportEvidence}
                        >
                          تصدير Markdown
                        </button>
                        <button
                          type="button"
                          className="sn-copy"
                          onClick={() => void copyLink()}
                          title="انسخ رابط الاستعلام الحالي لمشاركته مع معلم أو زميل"
                        >
                          {copied === "__link__"
                            ? "تم نسخ الرابط ✓"
                            : "نسخ الرابط"}
                        </button>
                      </>
                    ) : null}
                  </span>
                </div>

                {result.engine ? (
                  <div className="sn-engine" aria-label="محرك الاسترجاع">
                    <span>Chunking: {result.engine.chunkerType}</span>
                    <span>
                      Reranker:{" "}
                      {result.engine.rerankerUsed === "none"
                        ? "بدون"
                        : result.engine.rerankerUsed}
                    </span>
                    <span>
                      توسيع الاستعلام:{" "}
                      {result.engine.queryExpansion ? "مفعّل" : "متوقف"}
                    </span>
                    <span>بدون توليد نص</span>
                  </div>
                ) : null}

                {result.passages.length === 0 ? (
                  <p className="sn-empty">
                    جرّب صياغة أخرى للسؤال أو اختر فرعًا مختلفًا من المكتبة.
                  </p>
                ) : (
                  <ol className="sn-passages">
                    {result.passages.map((passage, index) => (
                      <SanadPassageCard
                        key={passage.chunk_id}
                        passage={passage}
                        index={index}
                        maxScore={maxScore}
                        query={askedQuery}
                      />
                    ))}
                  </ol>
                )}
              </div>
            ) : null}
          </div>

          {!asking && !result && !error ? (
            <p className="sn-idle">
              الاسترجاع فقط: سند يعيد المقاطع الأصلية من المكتبة، ولا يولّد
              إجابة من عنده.
            </p>
          ) : null}

          <SanadLibraryPanel token={token} canIngest={role === "teacher"} />
        </div>

        <aside className="sn-side" aria-label="كيف تعمل الخدمة">
          <h2>كيف تعمل الخدمة؟</h2>
          <ol>
            <li>سؤالك يمر بواجهة المنصة، ولا يصل إلى سند من المتصفح مباشرة.</li>
            <li>
              المنصة تحدد النطاق: الفرع يتحول إلى مصادر معتمدة على الخادم.
            </li>
            <li>
              سند يسترجع المقاطع من فهرسه ويعيد الأدلة بمعرّف المصدر والمقطع.
            </li>
          </ol>

          <div className="sn-side-note">
            <strong>حدود الخدمة</strong>
            <p>
              سند خدمة مستقلة لا تشارك قاعدة بيانات المنصة. الاسترجاع فقط في هذه
              الواجهة، والدرجة النهائية تظل بيد المعلم.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
