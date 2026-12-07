/**
 * Pure finance helpers for the teacher statement page.
 *
 * Money is always handled as integer minor units (piastres) coming from the
 * API as digit strings. Formatting goes through Intl with Western digits;
 * nothing here invents a figure the API did not return.
 */

import type { FinanceTransactionRow } from "@/app/lib/api";

export const FINANCE_TIME_ZONE = "Africa/Cairo";

export type Numerals = "latn" | "arab";

const ARABIC_INDIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

/** Re-render ASCII digits as Arabic-Indic (or back), leaving all else alone. */
export function toNumerals(text: string, numerals: Numerals): string {
  if (numerals === "latn") return text;
  return text.replace(/[0-9]/g, (digit) => ARABIC_INDIC_DIGITS[Number(digit)]);
}

/** Normalise Arabic-Indic digits typed by a user to ASCII. */
export function normalizeDigits(text: string): string {
  return text.replace(/[٠-٩]/g, (digit) =>
    String(ARABIC_INDIC_DIGITS.indexOf(digit)),
  );
}

// The web tsconfig targets ES2017: BigInt values are fine (lib esnext) but
// BigInt literals are a syntax error at that target, so build them.
const ZERO = BigInt(0);
const HUNDRED = BigInt(100);
const BASIS_POINTS = BigInt(10000);
const MAX_SAFE_MINOR = BigInt(Number.MAX_SAFE_INTEGER);

export function toMinor(value: string | number | bigint): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? BigInt(Math.trunc(value)) : ZERO;
  }
  try {
    return BigInt(value);
  } catch {
    return ZERO;
  }
}

/** Exact grouping for amounts beyond Number.MAX_SAFE_INTEGER (fallback only). */
function groupDigits(value: bigint): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * `Intl.NumberFormat('ar-EG', { style: 'currency', currency, numberingSystem:
 * 'latn' })` as the design requires, with an exact BigInt fallback for amounts
 * that would lose precision as a JS number.
 */
export function formatMoneyMinor(
  value: string | number | bigint,
  currency = "EGP",
  numerals: Numerals = "latn",
): string {
  const minor = toMinor(value);
  const negative = minor < ZERO;
  const abs = negative ? -minor : minor;

  if (abs <= MAX_SAFE_MINOR) {
    const major = (negative ? -1 : 1) * (Number(abs) / 100);
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency,
      numberingSystem: numerals,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(major);
  }

  const major = abs / HUNDRED;
  const fraction = (abs % HUNDRED).toString().padStart(2, "0");
  return toNumerals(
    `${negative ? "−" : ""}${groupDigits(major)}.${fraction} ${currency}`,
    numerals,
  );
}

export type MoneyDirection = "IN" | "OUT" | "NEUTRAL";

/** Sign + direction glyph for a movement; the word is added by the UI. */
export function signedMoney(
  value: string | number | bigint,
  direction: MoneyDirection,
  numerals: Numerals = "latn",
): { sign: string; glyph: string; amount: string } {
  const sign = direction === "OUT" ? "−" : direction === "IN" ? "+" : "";
  const glyph = direction === "OUT" ? "↑" : direction === "IN" ? "↓" : "";
  return {
    sign,
    glyph,
    amount: formatMoneyMinor(value, "EGP", numerals),
  };
}

export interface JourneySegment {
  key: "net" | "refunded";
  percent: number;
  minor: bigint;
  /** Segment is under 2% and is kept visible by a minimum width. */
  tiny: boolean;
}

/**
 * The Journey Bar reads: of the money that arrived this period, how much is
 * net and how much went back. When refunds exceed captures the bar is fully
 * burgundy and the overflow is stated in text by the UI.
 */
export function journeySegments(
  collected: string | number | bigint,
  refunded: string | number | bigint,
): JourneySegment[] {
  const collectedMinor = toMinor(collected);
  const refundedMinor = toMinor(refunded);
  if (collectedMinor <= ZERO && refundedMinor <= ZERO) return [];

  const toPercent = (part: bigint, total: bigint) =>
    Number((part * BASIS_POINTS) / total) / 100;

  if (collectedMinor >= refundedMinor && collectedMinor > ZERO) {
    const netMinor = collectedMinor - refundedMinor;
    const segments: JourneySegment[] = [];
    if (netMinor > ZERO) {
      const percent = toPercent(netMinor, collectedMinor);
      segments.push({
        key: "net",
        percent,
        minor: netMinor,
        tiny: percent < 2,
      });
    }
    if (refundedMinor > ZERO) {
      const percent = toPercent(refundedMinor, collectedMinor);
      segments.push({
        key: "refunded",
        percent,
        minor: refundedMinor,
        tiny: percent < 2,
      });
    }
    return segments;
  }

  return [
    {
      key: "refunded",
      percent: 100,
      minor: refundedMinor,
      tiny: false,
    },
  ];
}

export function periodKeyAt(date: Date, timeZone = FINANCE_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function currentPeriodKey(now = new Date()): string {
  return periodKeyAt(now);
}

export function shiftPeriodKey(key: string, delta: number): string {
  const [year, month] = key.split("-").map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return key;
  const absolute = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(absolute / 12);
  const nextMonth = (((absolute % 12) + 12) % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
}

export function periodLabel(key: string, numerals: Numerals = "latn"): string {
  const [year, month] = key.split("-").map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return key;
  return new Intl.DateTimeFormat("ar-EG", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: numerals,
  }).format(new Date(Date.UTC(year, month - 1, 1, 12)));
}

/** Short month name for the trend strip (no year). */
export function shortPeriodLabel(
  key: string,
  numerals: Numerals = "latn",
): string {
  const [year, month] = key.split("-").map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return key;
  return new Intl.DateTimeFormat("ar-EG", {
    month: "short",
    timeZone: "UTC",
    numberingSystem: numerals,
  }).format(new Date(Date.UTC(year, month - 1, 1, 12)));
}

export function formatFinanceDate(
  iso: string,
  numerals: Numerals = "latn",
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
    numberingSystem: numerals,
    timeZone: FINANCE_TIME_ZONE,
  }).format(date);
}

export function formatFinanceDateTime(
  iso: string,
  numerals: Numerals = "latn",
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    numberingSystem: numerals,
    timeZone: FINANCE_TIME_ZONE,
  }).format(date);
}

/** `YYYY-MM-DD` at an instant, in the finance time zone. */
export function dayKeyAt(date: Date, timeZone = FINANCE_TIME_ZONE): string {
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

export interface FinanceDayGroup {
  key: string;
  label: string;
  rows: FinanceTransactionRow[];
}

/** Group statement rows by Cairo calendar day, keeping the API order. */
export function groupRowsByDay(
  rows: FinanceTransactionRow[],
): FinanceDayGroup[] {
  const groups = new Map<string, FinanceTransactionRow[]>();
  for (const row of rows) {
    const key = dayKeyAt(new Date(row.occurredAt));
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.entries()].map(([key, groupRows]) => ({
    key,
    label: formatFinanceDate(groupRows[0].occurredAt),
    rows: groupRows,
  }));
}

export function formatCount(
  value: number,
  numerals: Numerals = "latn",
): string {
  return new Intl.NumberFormat("ar-EG", { numberingSystem: numerals }).format(
    value,
  );
}

export function transactionKindLabel(kind: "CAPTURE" | "REFUND"): string {
  return kind === "CAPTURE" ? "محصّل" : "مرتجع";
}

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PAID: "مدفوعة",
  REFUNDED: "مستردة",
  REFUND_PENDING: "استرداد قيد التنفيذ",
  PENDING: "قيد التأكيد",
  PROCESSING: "قيد المعالجة",
  CREATED: "لم تكتمل",
  FAILED: "فاشلة",
  EXPIRED: "منتهية",
  CANCELLED: "ملغاة",
};

export function paymentStatusLabel(status: string | null): string | null {
  if (!status) return null;
  return PAYMENT_STATUS_LABELS[status] ?? status;
}

const PROVIDER_LABELS: Record<string, string> = {
  paymob: "Paymob",
  fawry: "Fawry",
  voucher: "قسيمة",
  instapay: "InstaPay",
  vodafone_cash: "فودافون كاش",
  eand_money: "e& money",
  manual_transfer: "تحويل يدوي",
};

export function providerLabel(provider: string | null): string | null {
  if (!provider) return null;
  return PROVIDER_LABELS[provider] ?? provider;
}

/** Exact minor units → plain decimal major units (machine readable, no grouping). */
export function minorToDecimal(value: string | number | bigint): string {
  const minor = toMinor(value);
  const negative = minor < ZERO;
  const abs = negative ? -minor : minor;
  const major = abs / HUNDRED;
  const fraction = (abs % HUNDRED).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${major}.${fraction}`;
}

const ACCOUNT_LABELS: Record<string, string> = {
  CUSTOMER_CLEARING: "حساب تسوية مدفوعات الطلاب",
  PLATFORM_RECEIVABLE: "مستحقات المنصة",
  TEACHER_PAYABLE: "مستحقات المدرس",
  PLATFORM_CASH: "نقدية المنصة",
  PLATFORM_COMMISSION_REVENUE: "إيراد عمولة المنصة",
};

export function accountLabel(code: string): string {
  return ACCOUNT_LABELS[code] ?? code;
}

export function entrySideLabel(entryType: "DEBIT" | "CREDIT"): string {
  return entryType === "DEBIT" ? "مدين" : "دائن";
}

/** Escape one CSV text cell and neutralise spreadsheet formula injection. */
export function csvTextCell(value: string | null | undefined): string {
  const raw = value ?? "";
  const guarded = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(guarded)
    ? `"${guarded.replace(/"/g, '""')}"`
    : guarded;
}

/** Escape one CSV cell without changing its value (numbers, ISO dates). */
export function csvRawCell(value: string | null | undefined): string {
  const raw = value ?? "";
  return /[",\n\r]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

export function financeCsv(rows: FinanceTransactionRow[]): string {
  const header = [
    "التاريخ (ISO)",
    "النوع",
    "الاتجاه",
    "الوصف",
    "المبلغ (EGP)",
    "رقم الطلب",
    "بوابة الدفع",
    "مرجع البوابة",
    "حالة الدفعة",
    "سبب الاسترداد",
  ];
  const lines = [header.map(csvTextCell).join(",")];
  for (const row of rows) {
    lines.push(
      [
        csvRawCell(row.occurredAt),
        csvTextCell(transactionKindLabel(row.kind)),
        csvTextCell(row.direction === "IN" ? "داخل" : "خارج"),
        csvTextCell(row.description),
        csvRawCell(minorToDecimal(row.amountMinor)),
        csvTextCell(row.orderNumber),
        csvTextCell(providerLabel(row.provider)),
        csvTextCell(row.providerTransactionId),
        csvTextCell(paymentStatusLabel(row.paymentStatus)),
        csvTextCell(row.refundReason),
      ].join(","),
    );
  }
  return lines.join("\r\n");
}

/**
 * Shareable link for the current statement view. Only non-default filters are
 * written, so the plain page URL stays clean.
 */
export function buildFilterUrl(
  base: string,
  filters: {
    period?: string;
    state?: string;
    courseId?: string;
    q?: string;
    minMinor?: string;
    maxMinor?: string;
  },
): string {
  const params = new URLSearchParams();
  if (filters.period) params.set("period", filters.period);
  if (filters.state && filters.state !== "all") {
    params.set("state", filters.state);
  }
  if (filters.courseId) params.set("course", filters.courseId);
  if (filters.q) params.set("q", filters.q);
  if (filters.minMinor) params.set("min", filters.minMinor);
  if (filters.maxMinor) params.set("max", filters.maxMinor);
  const suffix = params.toString();
  return suffix ? `${base}?${suffix}` : base;
}

/**
 * "من/إلى" amount inputs are typed in EGP; the API filters in piastres.
 * Returns a canonical minor-unit digit string, or null when empty/invalid.
 */
export function parseMoneyInput(value: string): string | null {
  const normalized = normalizeDigits(value)
    .replace(/[,،\s]/g, "")
    .trim();
  if (!normalized) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const minor = BigInt(whole) * HUNDRED + BigInt(fraction.padEnd(2, "0"));
  return minor.toString();
}

export interface SavedFinanceView {
  id: string;
  name: string;
  period: string;
  state: "all" | "received" | "refunded";
  courseId: string;
  q: string;
  minMinor: string;
  maxMinor: string;
}

export const SAVED_FINANCE_VIEWS_KEY = "sanad:finance:views";
export const MAX_SAVED_FINANCE_VIEWS = 10;

const SAVED_VIEW_STATES = ["all", "received", "refunded"] as const;

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

/** Tolerant reader: bad entries are dropped, the rest survive. */
export function parseSavedViews(raw: string | null): SavedFinanceView[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const views: SavedFinanceView[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const name = cleanText(record.name, 40);
    const id = cleanText(record.id, 64);
    if (!name || !id) continue;
    const state = SAVED_VIEW_STATES.includes(
      record.state as (typeof SAVED_VIEW_STATES)[number],
    )
      ? (record.state as SavedFinanceView["state"])
      : "all";
    views.push({
      id,
      name,
      period: cleanText(record.period, 7),
      state,
      courseId: cleanText(record.courseId, 64),
      q: cleanText(record.q, 80),
      minMinor: /^\d+$/.test(cleanText(record.minMinor, 20))
        ? cleanText(record.minMinor, 20)
        : "",
      maxMinor: /^\d+$/.test(cleanText(record.maxMinor, 20))
        ? cleanText(record.maxMinor, 20)
        : "",
    });
    if (views.length >= MAX_SAVED_FINANCE_VIEWS) break;
  }
  return views;
}

export function serializeSavedViews(views: SavedFinanceView[]): string {
  return JSON.stringify(views.slice(0, MAX_SAVED_FINANCE_VIEWS));
}
