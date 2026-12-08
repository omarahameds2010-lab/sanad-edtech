/**
 * Pure helpers for the WhatsApp question slip («ورقة سؤال للمستر»).
 *
 * No React and no browser APIs here: the node-only Vitest setup tests these
 * directly. The message text is the single source of truth for both the
 * preview and the real wa.me link, so what the student previews is exactly
 * what opens in WhatsApp.
 */

/** An Egyptian mobile in international digits, or null when it is invalid. */
export function normalizeEgyptianPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw
    .replace(/[\u0660-\u0669]/g, (digit) =>
      String(digit.charCodeAt(0) - 0x0660),
    ) // Arabic-Indic digits
    .replace(/[^\d]/g, "");

  if (digits.startsWith("0020")) digits = digits.slice(2);
  if (digits.startsWith("20")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);

  // Local mobile: 1[0125]xxxxxxxx (10 digits after the leading 0).
  if (!/^1[0125]\d{8}$/.test(digits)) return null;
  return `20${digits}`;
}

export function isValidEgyptianPhone(raw: string | null | undefined): boolean {
  return normalizeEgyptianPhone(raw) !== null;
}

/** Pretty local form for display: 201xxxxxxxxx → 01xxxxxxxxx. */
export function toLocalEgyptianPhone(raw: string | null | undefined): string {
  const normalized = normalizeEgyptianPhone(raw);
  if (!normalized) return (raw ?? "").trim();
  return `0${normalized.slice(2)}`;
}

export interface TeacherMessageInput {
  teacherFirstName: string;
  studentPhone: string | null;
  studentGrade: string | null;
  lessonTitle?: string | null;
  question: string;
}

/**
 * The exact WhatsApp message. Line breaks are kept; a line whose value is
 * absent is omitted. «الصف:» always stays (possibly empty) and «سؤالي:» is
 * always present, which is what the "no question" action relies on.
 */
export function buildTeacherMessage(input: TeacherMessageInput): string {
  const lines = [
    `السلام عليكم يا مستر ${input.teacherFirstName.trim()}`,
    "أنا من طلاب حضرتك على منصة سند.",
    `رقم الموبايل: ${input.studentPhone?.trim() ?? ""}`,
    `الصف: ${input.studentGrade?.trim() ?? ""}`,
  ];
  if (input.lessonTitle?.trim()) {
    lines.push(`الدرس: ${input.lessonTitle.trim()}`);
  }
  const question = input.question.trim();
  lines.push(question ? `سؤالي: ${question}` : "سؤالي:");
  return lines.join("\n");
}

/**
 * wa.me link, or null when the teacher number is missing/invalid (the UI then
 * renders nothing). `encodeURIComponent` keeps the Arabic and the line breaks.
 */
export function buildWhatsAppUrl(
  teacherPhone: string | null | undefined,
  message: string,
): string | null {
  const digits = normalizeEgyptianPhone(teacherPhone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** Decode a wa.me link back into its message (used by tests and debugging). */
export function messageFromWhatsAppUrl(url: string): string {
  const match = url.match(/[?&]text=([^&]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

/** Primary action enabled only with a valid phone and a real question. */
export function canSendQuestion(
  question: string,
  phone: string | null | undefined,
  minLength = 3,
): boolean {
  return (
    isValidEgyptianPhone(phone) &&
    question.trim().length >= minLength
  );
}
