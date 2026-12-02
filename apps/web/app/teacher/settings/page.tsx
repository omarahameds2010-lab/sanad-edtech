"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/lib/auth";
import { api, type CurrentTenant, type UserProfile } from "@/app/lib/api";
import { useLang } from "@/app/components/landing/i18n";
import LogoutButton from "@/app/components/LogoutButton";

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
  const [tenant, setTenant] = useState<CurrentTenant | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dir = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    if (!token) return;

    setError(null);
    Promise.allSettled([api.getCurrentTenant(token), api.getProfile(token)]).then(([tenantResult, profileResult]) => {
      if (tenantResult.status === "fulfilled") {
        setTenant(tenantResult.value);
      } else {
        setError(lang === "ar" ? "تعذر تحميل الإعدادات" : "Could not load settings");
      }

      if (profileResult.status === "fulfilled") {
        setProfile(profileResult.value);
      } else {
        setProfile(null);
      }
    });
  }, [token, lang]);

  if (!token) {
    return (
      <div className="card teacher-settings" dir={dir}>
        <p>
          {lang === "ar" ? "سجّل الدخول أولًا." : "Please sign in first."}{" "}
          <Link href="/login">{lang === "ar" ? "تسجيل الدخول" : "Sign in"}</Link>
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
        <p>{lang === "ar" ? "جاري التحميل…" : "Loading…"}</p>
      </div>
    );
  }

  const profileName = profile?.name ?? userName ?? (lang === "ar" ? "حسابك" : "Your account");

  return (
    <div className="card teacher-settings" dir={dir} lang={lang}>
      <header className="teacher-settings-header">
        <p className="teacher-settings-eyebrow">{lang === "ar" ? "المساحة" : "Workspace"}</p>
        <h1>{lang === "ar" ? "الإعدادات" : "Settings"}</h1>
        <p className="teacher-settings-note">
          {lang === "ar"
            ? "عرض البيانات الحالية فقط؛ لا يمكن التعديل من هذه الصفحة."
            : "Current data is read-only; nothing can be edited from this page."}
        </p>
      </header>

      <section aria-labelledby="teacher-settings-space" className="teacher-settings-section">
        <h2 id="teacher-settings-space">{lang === "ar" ? "هوية المساحة" : "Space identity"}</h2>
        <dl className="teacher-settings-list" aria-label={lang === "ar" ? "بيانات المساحة" : "Space data"}>
          <div className="teacher-settings-row">
            <dt>{lang === "ar" ? "اسم المساحة" : "Space name"}</dt>
            <dd>{tenant.name}</dd>
          </div>
          <div className="teacher-settings-row">
            <dt>{lang === "ar" ? "المعرّف (slug)" : "Identifier (slug)"}</dt>
            <dd dir="ltr">{tenant.slug}</dd>
          </div>
          <div className="teacher-settings-row">
            <dt>{lang === "ar" ? "الحالة" : "Status"}</dt>
            <dd>
              <span className="teacher-settings-status" data-status={tenant.status?.toUpperCase() ?? "unknown"}>
                {tenantStatusLabel(tenant.status, lang)}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="teacher-settings-account" className="teacher-settings-section">
        <h2 id="teacher-settings-account">{lang === "ar" ? "الأمان والجلسات" : "Security & sessions"}</h2>
        <dl className="teacher-settings-list" aria-label={lang === "ar" ? "بيانات المدرس" : "Teacher data"}>
          <div className="teacher-settings-row">
            <dt>{lang === "ar" ? "اسم المدرس" : "Teacher name"}</dt>
            <dd>{profileName}</dd>
          </div>
          <div className="teacher-settings-row">
            <dt>{lang === "ar" ? "رقم الموبايل" : "Phone number"}</dt>
            <dd dir="ltr">{profile?.phone ?? (lang === "ar" ? "غير متوفر" : "Not available")}</dd>
          </div>
        </dl>
        <p className="teacher-settings-note">
          {lang === "ar" ? "لو خلصت شغلك، اقفل الجلسة بأمان." : "When you are done, close your session safely."}
        </p>
        <LogoutButton className="lp-btn lp-btn-danger teacher-settings-logout" />
      </section>
    </div>
  );
}
