export type SettingsLang = "ar" | "en";

export interface SettingsSection {
  id: string;
  route: string;
  group: "me" | "space" | "security";
  icon: string;
  name: Record<SettingsLang, string>;
  keywords: readonly string[];
  role: "TEACHER";
  readOnly: boolean;
  order: number;
}

/** Single source of truth for settings navigation + search. Only sections backed by current APIs. */
export const settingsRegistry: readonly SettingsSection[] = [
  {
    id: "identity",
    route: "/teacher/settings#identity",
    group: "space",
    icon: "building",
    name: { ar: "هوية المساحة", en: "Space identity" },
    keywords: ["اسم المساحة", "space name", "slug", "معرّف", "identifier", "حالة", "status", "ACTIVE", "نشطة"],
    role: "TEACHER",
    readOnly: true,
    order: 1,
  },
  {
    id: "registration",
    route: "/teacher/settings#registration",
    group: "space",
    icon: "link",
    name: { ar: "رابط الطلاب", en: "Student link" },
    keywords: ["رابط", "link", "تسجيل", "signup", "register", "student", "طالب", "كيب", "share"],
    role: "TEACHER",
    readOnly: true,
    order: 2,
  },
  {
    id: "security",
    route: "/teacher/settings#security",
    group: "security",
    icon: "shield",
    name: { ar: "الأمان والجلسات", en: "Security & sessions" },
    keywords: ["خروج", "log out", "logout", "تسجيل الخروج", "موبايل", "phone", "مدرس", "teacher", "session"],
    role: "TEACHER",
    readOnly: true,
    order: 3,
  },
] as const;

const normalize = (value: string) => value.toLocaleLowerCase().trim();

export function filterSettingsSections(sections: readonly SettingsSection[], query: string): SettingsSection[] {
  const q = normalize(query);
  if (!q) return [...sections].sort((a, b) => a.order - b.order);
  return [...sections]
    .sort((a, b) => a.order - b.order)
    .filter((section) => {
      const haystack = [section.id, section.name.ar, section.name.en, ...section.keywords].map(normalize);
      return haystack.some((value) => value.includes(q));
    })
    .map((section) => section);
}

export function settingsSectionName(section: SettingsSection, lang: SettingsLang): string {
  return section.name[lang];
}
