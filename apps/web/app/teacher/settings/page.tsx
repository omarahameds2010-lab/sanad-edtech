"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/lib/auth";
import { api, type CurrentTenant, type UserProfile } from "@/app/lib/api";
import { useLang } from "@/app/components/landing/i18n";
import { useCommandPalette } from "@/app/hooks/useCommandPalette";
import LogoutButton from "@/app/components/LogoutButton";
import { filterSettingsSections, settingsRegistry, settingsSectionName } from "./settings-registry";

const tenantStatusLabels = {
  ar: {
    PROVISIONING: "قيد التجهيز",
    ACTIVE: "نشطة",
    SUSPENDED: "موقوفة مؤقتًا",
    GRACE_PERIOD: "فترة سماح",
    ARCHIVED: "مؤرشفة",
    unknown: "حالة غير معروفة",
  },
  en: {
    PROVISIONING: "Provisioning",
    ACTIVE: "Active",
    SUSPENDED: "Suspended",
    GRACE_PERIOD: "Grace period",
    ARCHIVED: "Archived",
    unknown: "Unknown status",
  },
} as const;

function tenantStatusLabel(status: string | undefined, lang: "ar" | "en"): string {
  const labels = tenantStatusLabels[lang];
  const key = status?.toUpperCase() ?? "unknown";
  return key in labels ? labels[key as keyof typeof labels] : labels.unknown;
}

export default function TeacherSettingsPage() {
  const { token, userName } = useAuth();
  const { lang } = useLang();
  const { open: openCommandPalette } = useCommandPalette();
  const [tenant, setTenant] = useState<CurrentTenant | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const dir = lang === "ar" ? "rtl" : "ltr";
  const isArabic = lang === "ar";
  const visibleSections = useMemo(() => filterSettingsSections(settingsRegistry, query), [query]);

  useEffect(() => {
    if (!token) return;

    setError(null);
    Promise.allSettled([api.getCurrentTenant(token), api.getProfile(token)]).then(([tenantResult, profileResult]) => {
      if (tenantResult.status === "fulfilled") {
        setTenant(tenantResult.value);
      } else {
        setError(isArabic ? "تعذر تحميل الإعدادات" : "Could not load settings");
      }

      if (profileResult.status === "fulfilled") {
        setProfile(profileResult.value);
      } else {
        setProfile(null);
      }
    });
  }, [token, isArabic]);

  async function copyRegistrationLink() {
    if (!tenant) return;
    const url = `${window.location.origin}/signup?tenant=${encodeURIComponent(tenant.slug)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus(isArabic ? "تم نسخ رابط التسجيل" : "Registration link copied");
    } catch {
      setCopyStatus(isArabic ? "تعذر النسخ" : "Could not copy");
    }
  }

  if (!token) {
    return (
      <div className="card teacher-settings" dir={dir}>
        <p>
          {isArabic ? "سجّل الدخول أولًا." : "Please sign in first."}{" "}
          <Link href="/login">{isArabic ? "تسجيل الدخول" : "Sign in"}</Link>
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card teacher-settings" dir={dir} role="alert">
        <p>{error}</p>
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="card teacher-settings" dir={dir} aria-busy="true">
        <p>{isArabic ? "جاري التحميل…" : "Loading…"}</p>
      </div>
    );
  }

  const profileName = profile?.name ?? userName ?? (isArabic ? "حسابك" : "Your account");

  return (
    <div className="card teacher-settings" dir={dir} lang={lang}>
      <header className="teacher-settings-header">
        <nav className="teacher-settings-breadcrumb" aria-label={isArabic ? "مسار الإعدادات" : "Settings breadcrumb"}>
          <Link href="/teacher">{isArabic ? "الإعدادات" : "Settings"}</Link>
          <span aria-hidden> / </span>
          <span>{isArabic ? "المساحة" : "Workspace"}</span>
        </nav>
        <p className="teacher-settings-eyebrow">{isArabic ? "المساحة" : "Workspace"}</p>
        <h1>{isArabic ? "الإعدادات" : "Settings"}</h1>
        <p className="teacher-settings-note">
          {isArabic ? "عرض البيانات الحالية فقط؛ لا يمكن التعديل من هذه الصفحة." : "Current data is read-only; nothing can be edited from this page."}
        </p>
        <p className="teacher-settings-save" role="status">
          {isArabic ? "كل التغييرات محفوظة" : "All changes saved"}
        </p>
      </header>

      <div className="teacher-settings-search-row">
        <label htmlFor="teacher-settings-search">{isArabic ? "بحث في الإعدادات" : "Search settings"}</label>
        <input
          id="teacher-settings-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={isArabic ? "ابحث بالعربي أو الإنجليزي…" : "Search Arabic or English…"}
          autoComplete="off"
        />
        <button type="button" className="lp-btn teacher-settings-command" onClick={openCommandPalette}>
          <kbd>Ctrl K</kbd>
          <span>{isArabic ? "أوامر" : "Commands"}</span>
        </button>
      </div>

      {visibleSections.length > 0 ? (
        <nav className="teacher-settings-subnav" aria-label={isArabic ? "أقسام الإعدادات" : "Settings sections"}>
          {visibleSections.map((section) => (
            <a key={section.id} href={`#${section.id}`} aria-current="location">
              <span aria-hidden>{section.icon}</span>
              {settingsSectionName(section, lang)}
            </a>
          ))}
        </nav>
      ) : null}

      {visibleSections.length === 0 ? <p role="status">{isArabic ? "لا توجد نتائج" : "No results"}</p> : null}

      {visibleSections.some((section) => section.id === "identity") ? (
        <section id="identity" aria-labelledby="teacher-settings-space" className="teacher-settings-section" aria-readonly="true" data-readonly="true">
          <h2 id="teacher-settings-space">{isArabic ? "هوية المساحة" : "Space identity"}</h2>
          <dl className="teacher-settings-list" aria-label={isArabic ? "بيانات المساحة" : "Space data"}>
            <div className="teacher-settings-row">
              <dt>{isArabic ? "اسم المساحة" : "Space name"}</dt>
              <dd>{tenant.name}</dd>
            </div>
            <div className="teacher-settings-row">
              <dt>{isArabic ? "المعرّف (slug)" : "Identifier (slug)"}</dt>
              <dd dir="ltr">{tenant.slug}</dd>
            </div>
            <div className="teacher-settings-row">
              <dt>{isArabic ? "الحالة" : "Status"}</dt>
              <dd>
                <span className="teacher-settings-status" data-status={tenant.status?.toUpperCase() ?? "unknown"}>
                  {tenantStatusLabel(tenant.status, lang)}
                </span>
              </dd>
            </div>
          </dl>
          <button type="button" className="lp-btn teacher-settings-copy" onClick={copyRegistrationLink}>
            {isArabic ? "نسخ رابط التسجيل" : "Copy registration link"}
          </button>
          <p className="teacher-settings-note" role="status">{copyStatus}</p>
        </section>
      ) : null}

      {visibleSections.some((section) => section.id === "security") ? (
        <section id="security" aria-labelledby="teacher-settings-account" className="teacher-settings-section" aria-readonly="true" data-readonly="true">
          <h2 id="teacher-settings-account">{isArabic ? "الأمان والجلسات" : "Security & sessions"}</h2>
          <dl className="teacher-settings-list" aria-label={isArabic ? "بيانات المدرس" : "Teacher data"}>
            <div className="teacher-settings-row">
              <dt>{isArabic ? "اسم المدرس" : "Teacher name"}</dt>
              <dd>{profileName}</dd>
            </div>
            <div className="teacher-settings-row">
              <dt>{isArabic ? "رقم الموبايل" : "Phone number"}</dt>
              <dd dir="ltr">{profile?.phone ?? (isArabic ? "غير متوفر" : "Not available")}</dd>
            </div>
          </dl>
          <p className="teacher-settings-note">{isArabic ? "لو خلصت شغلك، اقفل الجلسة بأمان." : "When you are done, close your session safely."}</p>
          <LogoutButton className="lp-btn lp-btn-danger teacher-settings-logout" />
        </section>
      ) : null}
    </div>
  );
}
