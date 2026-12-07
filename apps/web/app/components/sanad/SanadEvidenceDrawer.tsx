"use client";

import { useCallback, useMemo, useState } from "react";
import { api, ApiError, type SanadEvidenceResult } from "@/app/lib/api";
import { SANAD_BRANCHES } from "@/app/lib/sanad-branches";
import SanadPassageCard from "./SanadPassageCard";
import SanadServiceBadge from "./SanadServiceBadge";
import { branchLabel, formatLatency } from "./sanad-console-utils";

/**
 * Compact SANAD evidence drawer for in-context surfaces (the student
 * assignment runner). Collapsed by default, it never submits anything to the
 * assignment; it only retrieves library passages with real citations.
 */
export default function SanadEvidenceDrawer({
  token,
  defaultBranch = "all",
  title = "مرجع سند",
  contextLabel,
}: {
  token: string | null;
  defaultBranch?: string;
  title?: string;
  /** Optional in-context hint (e.g. the assignment title) for suggestions. */
  contextLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [branch, setBranch] = useState(defaultBranch);
  const [question, setQuestion] = useState("");
  const [askedQuery, setAskedQuery] = useState("");
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<SanadEvidenceResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!token || !clean || asking) return;
      setAsking(true);
      setError(null);
      setResult(null);
      setAskedQuery(clean);
      try {
        setResult(
          await api.askSanadEvidence(token, {
            question: clean,
            branch,
            topK: 5,
          }),
        );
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
    [asking, branch, token],
  );

  const maxScore = useMemo(
    () =>
      Math.max(0, ...(result?.passages.map((passage) => passage.score) ?? [])),
    [result],
  );

  return (
    <section className="sn sn-drawer" aria-label={title}>
      <header className="sn-drawer-head">
        <button
          type="button"
          className="sn-drawer-toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="sn-mark sn-mark--sm" aria-hidden>
            سند
          </span>
          <span className="sn-drawer-copy">
            <strong>{title}</strong>
            <small>استرجع دليلًا من مكتبة اللغة العربية قبل ما تجاوب</small>
          </span>
          <span className="sn-drawer-chevron" aria-hidden>
            {open ? "▴" : "▾"}
          </span>
        </button>
        <SanadServiceBadge token={token} />
      </header>

      {open ? (
        <div className="sn-drawer-body">
          <div className="sn-branches" role="group" aria-label="فرع المكتبة">
            {SANAD_BRANCHES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`sn-chip${branch === item.id ? " is-active" : ""}`}
                aria-pressed={branch === item.id}
                onClick={() => setBranch(item.id)}
              >
                <span
                  className="sn-chip-dot"
                  style={{ background: item.color }}
                  aria-hidden
                />
                {item.label}
              </button>
            ))}
          </div>

          <form
            className="sn-ask"
            onSubmit={(event) => {
              event.preventDefault();
              void ask(question);
            }}
          >
            <div className="sn-ask-row">
              <input
                className="sn-input"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setQuestion("");
                }}
                placeholder="اكتب سؤالًا من المنهج…"
                aria-label="سؤال سند"
                autoComplete="off"
                maxLength={2000}
              />
              <button
                type="submit"
                className="sn-submit"
                disabled={asking || !question.trim() || !token}
              >
                {asking ? "جارٍ الاسترجاع…" : "اسأل سند"}
              </button>
            </div>
          </form>

          {contextLabel ? (
            <div className="sn-suggestions">
              <span>عن الواجب:</span>
              <button
                type="button"
                className="sn-suggestion"
                title={contextLabel}
                onClick={() => {
                  setQuestion(contextLabel);
                  void ask(contextLabel);
                }}
                disabled={asking}
              >
                {contextLabel.length > 70
                  ? `${contextLabel.slice(0, 70)}…`
                  : contextLabel}
              </button>
            </div>
          ) : null}

          {error ? (
            <p className="sn-error" role="alert">
              {error}
            </p>
          ) : null}

          <div aria-live="polite">
            {result ? (
              <div className="sn-results">
                <div className="sn-results-head">
                  <strong>
                    {result.passages.length === 0
                      ? "لا توجد أدلة مسترجعة"
                      : `${result.passages.length} مقطع مسترجع`}
                  </strong>
                  <span>
                    {branchLabel(result.branch)} ·{" "}
                    {formatLatency(result.retrievalMs)}
                  </span>
                </div>
                {result.passages.length === 0 ? (
                  <p className="sn-empty">
                    جرّب صياغة أخرى للسؤال أو اختر فرعًا مختلفًا.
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

          {!result && !error && !asking ? (
            <p className="sn-idle">
              الاسترجاع فقط: سند يعيد المقاطع الأصلية بمصادرها، ولا يولّد إجابة.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
