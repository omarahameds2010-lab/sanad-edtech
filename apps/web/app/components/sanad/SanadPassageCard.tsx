"use client";

import { useMemo, useState, type CSSProperties } from "react";
import type { AskSanadPassage } from "@/app/lib/api";
import {
  branchColor,
  branchLabel,
  citationText,
  highlightSegments,
  queryTokens,
  relativeScore,
} from "./sanad-console-utils";

const CLAMP_AT = 420;

/**
 * One evidence passage, shared by the full console and the in-context drawer.
 * Highlights the query words, clamps long passages, and copies the citation.
 */
export default function SanadPassageCard({
  passage,
  index,
  maxScore,
  query,
}: {
  passage: AskSanadPassage;
  index: number;
  maxScore: number;
  query: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const segments = useMemo(
    () => highlightSegments(passage.text, queryTokens(query)),
    [passage.text, query],
  );
  const long = passage.text.length > CLAMP_AT;
  const score = relativeScore(passage.score, maxScore);

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        citationText(passage.source_id, passage.chunk_id),
      );
      setCopied(true);
      setCopyFailed(false);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <li className="sn-passage" style={{ "--sn-i": index } as CSSProperties}>
      <header className="sn-passage-head">
        <span className="sn-passage-index">{index + 1}</span>
        <span
          className="sn-branch-tag"
          style={{
            color: branchColor(passage.branch),
            borderColor: `${branchColor(passage.branch)}44`,
          }}
        >
          {branchLabel(passage.branch)}
        </span>
        {index === 0 ? <span className="sn-top">الأقرب</span> : null}
        <code className="sn-source">{passage.source_id}</code>
        <span className="sn-score-num" title="درجة المطابقة النسبية">
          {passage.score.toFixed(3)}
        </span>
      </header>

      <blockquote
        className={`sn-quote${long && !expanded ? " is-clamped" : ""}`}
      >
        {segments.map((segment, i) =>
          segment.match ? (
            <mark className="sn-hit" key={i}>
              {segment.text}
            </mark>
          ) : (
            <span key={i}>{segment.text}</span>
          ),
        )}
      </blockquote>

      {long ? (
        <button
          type="button"
          className="sn-more"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "اقرأ أقل" : "اقرأ المزيد"}
        </button>
      ) : null}

      <span
        className="sn-scorebar"
        role="img"
        aria-label={`درجة المطابقة ${score}%`}
      >
        <span style={{ width: `${score}%` }} />
      </span>

      <footer className="sn-passage-foot">
        <code>{passage.chunk_id}</code>
        <button type="button" className="sn-copy" onClick={() => void copy()}>
          {copied ? "تم النسخ ✓" : copyFailed ? "تعذر النسخ" : "نسخ الاستشهاد"}
        </button>
      </footer>
    </li>
  );
}
