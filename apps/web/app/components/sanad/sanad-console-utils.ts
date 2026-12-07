import { SANAD_BRANCHES } from "../../lib/sanad-branches";

/**
 * Pure presentation helpers for the SANAD console.
 *
 * Kept free of React and of the API client so they can be unit-tested in
 * the node-only Vitest environment. The console itself is a thin shell.
 */

export type SanadTone = "online" | "degraded" | "offline" | "checking";

export interface StatusLike {
  status: "ok" | "degraded" | "down";
  qdrantOk: boolean;
  dbOk: boolean;
  latencyMs: number;
}

export function branchLabel(id: string): string {
  // `misc` is a real SANAD payload branch but is not a selectable library
  // branch in the LMS scope map; label it honestly instead of leaking the id.
  if (id === "misc") return "متفرقات";
  return SANAD_BRANCHES.find((branch) => branch.id === id)?.label ?? id;
}

export function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)} م.ث`;
  return `${(ms / 1000).toFixed(1)} ث`;
}

/** Score bar width relative to the best passage in the same result set. */
export function relativeScore(score: number, max: number): number {
  if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((score / max) * 100)));
}

export function statusTone(status: StatusLike | null): SanadTone {
  if (!status) return "checking";
  if (status.status === "ok") return "online";
  if (status.status === "degraded") return "degraded";
  return "offline";
}

export function statusLabel(status: StatusLike | null): string {
  switch (statusTone(status)) {
    case "online":
      return "الخدمة متصلة";
    case "degraded":
      return "الخدمة متقلبة";
    case "offline":
      return "الخدمة غير متاحة";
    default:
      return "جارٍ فحص الخدمة…";
  }
}

export function citationText(sourceId: string, chunkId: string): string {
  return `${sourceId} · ${chunkId}`;
}

/** One citation per line, for pasting a whole evidence set into notes. */
export function allCitations(
  passages: Array<{ source_id: string; chunk_id: string }>,
): string {
  return passages
    .map((passage) => citationText(passage.source_id, passage.chunk_id))
    .join("\n");
}

// ---------------------------------------------------------------------------
// Arabic-aware text helpers (presentation only, no stemming claims)
// ---------------------------------------------------------------------------

const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;

/**
 * Light normalization for matching a query word inside a passage:
 * strip diacritics/tatweel, unify alef/ya/ta-marbuta variants, lowercase.
 * This is a UI aid, not a morphological analyzer.
 */
export function normalizeArabic(text: string): string {
  return text
    .replace(TASHKEEL, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .toLowerCase();
}

const STOP_WORDS = new Set([
  "ما",
  "من",
  "في",
  "على",
  "علي",
  "عن",
  "هل",
  "هو",
  "هي",
  "التي",
  "الذي",
  "الى",
  "إلى",
  "ان",
  "أن",
  "مع",
  "بين",
  "كل",
  "هذا",
  "هذه",
  "ذلك",
  "كيف",
  "لماذا",
]);

// Arabic letters + Arabic-Indic digits + latin. Everything else (including
// Arabic punctuation such as ؟ ، ؛) is dropped before matching.
const WORD_CHARS = /[^\u0621-\u064A\u0660-\u0669a-z0-9]/g;

/** Meaningful query words for highlighting (stopwords and 1-2 letter words out). */
export function queryTokens(question: string, max = 6): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of question.split(/\s+/)) {
    const token = normalizeArabic(raw).replace(WORD_CHARS, "");
    if (token.length < 3 || STOP_WORDS.has(token) || seen.has(token)) continue;
    seen.add(token);
    out.push(token);
    if (out.length >= max) break;
  }
  return out;
}

export interface TextSegment {
  text: string;
  match: boolean;
}

/** Split text into words/whitespace segments, flagging query-word matches. */
export function highlightSegments(
  text: string,
  tokens: string[],
): TextSegment[] {
  if (!tokens.length) return [{ text, match: false }];
  return text.split(/(\s+)/).map((part) => {
    if (!part.trim()) return { text: part, match: false };
    const word = normalizeArabic(part).replace(WORD_CHARS, "");
    const match = tokens.some(
      (token) =>
        word === token ||
        (word.length >= 3 && word.startsWith(token)) ||
        (token.length >= 3 && token.startsWith(word) && word.length >= 3),
    );
    return { text: part, match };
  });
}

// ---------------------------------------------------------------------------
// Recent-question history (localStorage, per role)
// ---------------------------------------------------------------------------

export const HISTORY_LIMIT = 6;

export function historyKey(role: string): string {
  return `sanad:history:${role}`;
}

interface ReadableStorage {
  getItem(key: string): string | null;
}

export function readHistory(
  storage: ReadableStorage | null,
  key: string,
): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed
          .filter((item): item is string => typeof item === "string")
          .slice(0, HISTORY_LIMIT)
      : [];
  } catch {
    return [];
  }
}

export function pushRecent(
  list: string[],
  question: string,
  limit = HISTORY_LIMIT,
): string[] {
  const clean = question.trim();
  if (!clean) return list;
  return [clean, ...list.filter((item) => item !== clean)].slice(0, limit);
}

// ---------------------------------------------------------------------------
// LMS materials (SANAD registry)
// ---------------------------------------------------------------------------

export function materialKindLabel(kind: string): string {
  switch (kind) {
    case "LESSON":
      return "درس";
    case "ASSIGNMENT":
      return "واجب";
    case "EXAM":
      return "اختبار";
    case "VIDEO":
      return "فيديو شرح";
    case "STUDENT_WORK":
      return "إجابة طالب";
    default:
      return kind;
  }
}

export function materialStatusLabel(status: string): string {
  switch (status) {
    case "PENDING":
      return "قيد الإدخال";
    case "INGESTED":
      return "مُفهرسة";
    case "FAILED":
      return "فشل الإدخال";
    case "ARCHIVED":
      return "مؤرشفة";
    default:
      return status;
  }
}

export function materialStatusTone(
  status: string,
): "ok" | "pending" | "error" | "muted" {
  switch (status) {
    case "INGESTED":
      return "ok";
    case "PENDING":
      return "pending";
    case "FAILED":
      return "error";
    default:
      return "muted";
  }
}

// ---------------------------------------------------------------------------
// Evidence export (Markdown, built client-side from the real result)
// ---------------------------------------------------------------------------

export interface ExportEvidence {
  question: string;
  branch: string;
  retrievalMs: number;
  engine?: {
    chunkerType: string;
    rerankerUsed: string;
    queryExpansion: boolean;
  };
  passages: Array<{
    source_id: string;
    chunk_id: string;
    branch: string;
    score: number;
    text: string;
  }>;
  exportedAt?: Date;
}

/** File-safe name for a downloaded evidence set. */
export function evidenceFileName(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `sanad-evidence-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(
    date.getDate(),
  )}-${pad(date.getHours())}${pad(date.getMinutes())}.md`;
}

/**
 * Markdown export of one evidence result: the question, the resolved branch,
 * engine transparency, and every passage with its citation. No invented
 * content — only what SANAD actually returned.
 */
export function buildEvidenceMarkdown(evidence: ExportEvidence): string {
  const at = evidence.exportedAt ?? new Date();
  const lines: string[] = [
    "# سند — أدلة مسترجعة",
    "",
    `- **السؤال:** ${evidence.question}`,
    `- **الفرع:** ${branchLabel(evidence.branch)}`,
    `- **زمن الاسترجاع:** ${formatLatency(evidence.retrievalMs)}`,
  ];
  if (evidence.engine) {
    lines.push(
      `- **المحرك:** ${evidence.engine.chunkerType} · إعادة ترتيب: ${
        evidence.engine.rerankerUsed === "none"
          ? "بدون"
          : evidence.engine.rerankerUsed
      } · توسيع الاستعلام: ${evidence.engine.queryExpansion ? "نعم" : "لا"}`,
    );
  }
  lines.push(
    `- **تاريخ التصدير:** ${at.toISOString()}`,
    "",
    "> استرجاع فقط — سند يعيد مقاطع المكتبة بمصادرها، ولا يولّد إجابة.",
    "",
    "---",
    "",
  );

  if (!evidence.passages.length) {
    lines.push("_لا توجد أدلة مسترجعة لهذا السؤال._");
  }

  evidence.passages.forEach((passage, index) => {
    lines.push(
      `## ${index + 1}. ${branchLabel(passage.branch)} · ${passage.source_id}`,
      "",
      `> ${passage.text.replace(/\n/g, "\n> ")}`,
      "",
      `- الاستشهاد: \`${citationText(passage.source_id, passage.chunk_id)}\``,
      `- درجة المطابقة: ${passage.score.toFixed(3)}`,
      "",
    );
  });

  return `${lines.join("\n").trimEnd()}\n`;
}

// ---------------------------------------------------------------------------
// Shareable console state (?branch=nahw&q=...)
// ---------------------------------------------------------------------------

export interface ConsoleParams {
  branch: string | null;
  question: string | null;
}

/** Read the console state from a location.search string. */
export function parseConsoleParams(search: string): ConsoleParams {
  const params = new URLSearchParams(search);
  return {
    branch: params.get("branch")?.trim() || null,
    question: params.get("q")?.trim() || null,
  };
}

/** Build the canonical console search string for a branch/question pair. */
export function consoleSearch(branch: string, question?: string): string {
  const params = new URLSearchParams();
  params.set("branch", branch);
  const clean = question?.trim();
  if (clean) params.set("q", clean);
  return `?${params.toString()}`;
}

/** Only accept a branch that exists in the library (never search by accident). */
export function validBranch(id: string | null): string | null {
  return id && SANAD_BRANCHES.some((branch) => branch.id === id) ? id : null;
}
