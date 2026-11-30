/**
 * Pure helpers for the two SANAD welcome receipts (login + sign-up).
 *
 * Every value rendered by the card must come from a real API payload or from
 * the user's own input. These helpers only *format* what exists — they never
 * invent a fallback date, email, or role.
 */

export type WelcomeLang = "ar" | "en";
export type WelcomeVariant = "login" | "signup";

export interface WelcomeStep {
  label: string;
  /** Only set when the destination actually exists in the app. */
  href?: string;
  done?: boolean;
}

function locale(lang: WelcomeLang): string {
  return lang === "ar" ? "ar-EG" : "en-GB";
}

/** First visible character of the name, used as the personal seal. */
export function firstLetter(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return "س";
  return Array.from(trimmed)[0] ?? "س";
}

/**
 * `omar@gmail.com` → `o***@gmail.com`. Returns null for anything that is not
 * a usable address so the card can hide the row instead of showing garbage.
 */
export function maskEmail(email: string | null | undefined): string | null {
  const trimmed = (email ?? "").trim();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at);
  return `${local[0]}***${domain}`;
}

/** "اليوم ٩:٤٠ م" / "أمس ٩:٤٠ م" / "٢٨ نوفمبر ٢٠٢٦ · ٩:٤٠ م". */
export function formatLoginStamp(
  iso: string | null | undefined,
  lang: WelcomeLang,
  now: Date = new Date(),
): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  const time = new Intl.DateTimeFormat(locale(lang), {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);

  const day = date.toDateString();
  if (day === now.toDateString()) {
    return lang === "ar" ? `اليوم ${time}` : `Today, ${time}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day === yesterday.toDateString()) {
    return lang === "ar" ? `أمس ${time}` : `Yesterday, ${time}`;
  }

  const calendar = new Intl.DateTimeFormat(locale(lang), {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  return `${calendar} · ${time}`;
}

/** "٢٩ نوفمبر ٢٠٢٦" — date only, for the join-date evidence row. */
export function formatJoinDate(
  iso: string | null | undefined,
  lang: WelcomeLang,
): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale(lang), {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** "٢٩ نوفمبر · ٩:٤٠ م" — the receipt's top-strip stamp. */
export function formatReceiptStamp(date: Date, lang: WelcomeLang): string {
  const day = new Intl.DateTimeFormat(locale(lang), {
    day: "numeric",
    month: "long",
  }).format(date);
  const time = new Intl.DateTimeFormat(locale(lang), {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${day} · ${time}`;
}

/** Human label for the role that actually came back from the API. */
export function roleLabel(
  role: string | null | undefined,
  lang: WelcomeLang,
): string | null {
  if (!role) return null;
  const map: Record<string, { ar: string; en: string }> = {
    STUDENT: { ar: "طالب", en: "Student" },
    TEACHER: { ar: "معلم", en: "Teacher" },
    ADMIN: { ar: "مدير", en: "Admin" },
    PARENT: { ar: "ولي أمر", en: "Parent" },
    SUPER_ADMIN: { ar: "مدير المنصة", en: "Platform admin" },
  };
  const entry = map[role];
  if (!entry) return null;
  return lang === "ar" ? entry.ar : entry.en;
}

/**
 * The four-step chain shown on the sign-up receipt.
 *
 * Only the first step is complete, and only steps with a real route are
 * rendered as links. MANUAL / TIME_ELAPSED unlock rules are deliberately
 * absent from the UI because nothing would happen.
 */
export function welcomeSteps(
  role: string | null | undefined,
  lang: WelcomeLang,
): WelcomeStep[] {
  const isTeacher = role === "TEACHER" || role === "ADMIN";
  if (lang === "ar") {
    return isTeacher
      ? [
          { label: "إنشاء الحساب", done: true },
          { label: "أنشئ أول كورس", href: "/teacher/courses/new" },
          { label: "انشر الكورس" },
          { label: "شارك رابط الانضمام" },
        ]
      : [
          { label: "إنشاء الحساب", done: true },
          { label: "افتح كورساتك", href: "/student/courses" },
          { label: "ابدأ أول درس" },
          { label: "سلّم أول واجب" },
        ];
  }
  return isTeacher
    ? [
        { label: "Account created", done: true },
        { label: "Create your first course", href: "/teacher/courses/new" },
        { label: "Publish the course" },
        { label: "Share the join link" },
      ]
    : [
        { label: "Account created", done: true },
        { label: "Open your courses", href: "/student/courses" },
        { label: "Start your first lesson" },
        { label: "Submit your first assignment" },
      ];
}
