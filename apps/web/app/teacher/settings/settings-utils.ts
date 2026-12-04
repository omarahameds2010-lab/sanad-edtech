import { settingsCopy } from "./settings-copy";

export type SettingsLang = "ar" | "en";

export function tenantStatusLabel(status: string | undefined, lang: SettingsLang): string {
  const labels = settingsCopy[lang].statusLabels;
  const key = status?.toUpperCase() ?? "unknown";
  const known = key in labels ? (labels as Record<string, string>)[key] : labels.unknown;
  return known;
}

/**
 * Default-masked Arabic phone: keep the first 3 and the last 3 digits,
 * mask the middle with solid dots. Short/empty values stay untouched.
 */
export function maskPhone(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length <= 6) {
    const last = digits.slice(-1);
    const dots = "•".repeat(Math.max(0, digits.length - 2));
    return digits.slice(0, 1) + dots + last;
  }
  const head = digits.slice(0, 3);
  const tail = digits.slice(-3);
  const dots = "•".repeat(Math.max(0, digits.length - 6));
  return head + dots + tail;
}

export function buildRegistrationUrl(origin: string, slug: string): string {
  return `${origin}/signup?tenant=${encodeURIComponent(slug)}`;
}

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
