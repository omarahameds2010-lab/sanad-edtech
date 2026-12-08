/**
 * Public social links for a teacher space, plus the name → space resolver.
 *
 * The teacher space slug is a web concept (the API only knows the teacher's
 * name), so pages that show a course's teacher resolve the slug from the name
 * here. Pure data + pure functions: safe to unit-test without the DOM.
 */

export interface TeacherSocialLink {
  platform: string;
  href: string;
  /** Real handle/channel when supplied; otherwise omit. */
  handle?: string;
  arabicPlatform?: string;
  /** CSS color or gradient used only on hover/focus active state. */
  platformColor?: string;
  /** Solid color for ring/shadow when platformColor is a gradient. */
  platformRingColor?: string;
}

export const TEACHER_SOCIALS: Record<string, readonly TeacherSocialLink[]> = {
  "saleh-hussein": [
    {
      platform: "Facebook",
      href: "https://facebook.com/share/19AXFKcZdG/?mibextid=wwXIfr",
      handle: "share/19AXFKcZdG",
      platformColor: "#1877F2",
    },
    {
      platform: "Instagram",
      href: "https://instagram.com/saleh.hussein.jo?igsi=MWVwN2h2bGFvMmFtNQ==&utm_source=qr",
      handle: "@saleh.hussein.jo",
      platformColor: "linear-gradient(135deg,#8134AF,#DD2A7B 55%,#F58529)",
      platformRingColor: "#DD2A7B",
    },
    {
      platform: "TikTok",
      href: "https://tiktok.com/@salooh906?_r=1&_t=ZS-997ABzSJaPl",
      handle: "@salooh906",
      platformColor: "#000000",
    },
    {
      platform: "WhatsApp",
      href: "https://whatsapp.com/channel/0029Vb97S5L3rZZh597ZQ63x",
      handle: "Channel",
      arabicPlatform: "واتساب",
      platformColor: "#128C7E",
    },
    {
      platform: "YouTube",
      href: "https://www.youtube.com/@Saleh.Hussein.Jo90",
      handle: "@Saleh.Hussein.Jo90",
      platformColor: "#FF0000",
    },
  ],
};

/**
 * Names that identify a space, matched after Arabic normalization.
 * A display name like «الأستاذ صالح حسين» still resolves because matching is
 * by containment, not equality.
 */
const TEACHER_ALIASES: ReadonlyArray<{
  slug: string;
  names: readonly string[];
}> = [
  { slug: "saleh-hussein", names: ["صالح حسين", "Saleh Hussein"] },
  { slug: "ahmed-gamal", names: ["أحمد جمال", "Ahmed Gamal"] },
];

/** Lower-case, strip diacritics/tatweel, unify alef/ya/ta-marbuta, spaces. */
export function normalizeArabicName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Teacher display name → public teacher-space slug (null when unknown). */
export function resolveTeacherSlug(name?: string | null): string | null {
  const normalized = normalizeArabicName(name ?? "");
  if (!normalized) return null;
  for (const entry of TEACHER_ALIASES) {
    const matches = entry.names.some((alias) =>
      normalized.includes(normalizeArabicName(alias)),
    );
    if (matches) return entry.slug;
  }
  return null;
}
