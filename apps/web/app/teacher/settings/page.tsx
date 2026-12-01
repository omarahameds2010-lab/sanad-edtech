"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/lib/auth";
import { api, type CurrentTenant, type UserProfile } from "@/app/lib/api";
import LogoutButton from "@/app/components/LogoutButton";

export default function TeacherSettingsPage() {
  const { token, userName } = useAuth();
  const [tenant, setTenant] = useState<CurrentTenant | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    Promise.allSettled([api.getCurrentTenant(token), api.getProfile(token)])
      .then(([tenantResult, profileResult]) => {
        if (tenantResult.status === "fulfilled") setTenant(tenantResult.value);
        if (profileResult.status === "fulfilled") setProfile(profileResult.value);
      })
      .catch(() =>
        setError("تعذر تحميل الإعدادات"),
      );
  }, [token]);

  if (!token) {
    return (
      <div className="card">
        <p>
          سجّل الدخول أولًا. <Link href="/login">تسجيل الدخول</Link>
        </p>
      </div>
    );
  }

  if (error)
    return (
      <div className="card">
        <p>{error}</p>
      </div>
    );
  if (!tenant)
    return (
      <div className="card">
        <p>جاري التحميل…</p>
      </div>
    );

  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <h1 style={{ marginBottom: "var(--space-md)" }}>الإعدادات</h1>
      <div style={{ display: "grid", gap: "var(--space-sm)" }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ color: "var(--text-muted)" }}>اسم المساحة</span>
          <strong>{tenant.name}</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ color: "var(--text-muted)" }}>المعرّف (slug)</span>
          <span dir="ltr">{tenant.slug}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ color: "var(--text-muted)" }}>الحالة</span>
          <span>{tenant.status}</span>
        </div>
      </div>

      <div
        style={{
          marginTop: "var(--space-lg)",
          paddingTop: "var(--space-lg)",
          borderTop: "1px solid var(--paper-200)",
        }}
      >
        <h2 style={{ margin: "0 0 var(--space-sm)", fontSize: 18 }}>
          تسجيل الدخول / الجلسة
        </h2>
        <dl style={{ display: "grid", gap: 8, margin: "0 0 var(--space-md)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <dt style={{ color: "var(--text-muted)" }}>اسم المدرس</dt>
            <dd style={{ margin: 0, fontWeight: 700 }}>{profile?.name ?? userName ?? "حسابك"}</dd>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <dt style={{ color: "var(--text-muted)" }}>رقم الموبايل</dt>
            <dd style={{ margin: 0, fontWeight: 700, direction: "ltr" }}>{profile?.phone ?? "غير متوفر"}</dd>
          </div>
        </dl>
        <p
          style={{
            margin: "0 0 var(--space-md)",
            color: "var(--text-muted)",
            fontSize: 14,
            lineHeight: 1.8,
          }}
        >
          لو خلصت شغلك، اقفل الجلسة بأمان.
        </p>
        <LogoutButton />
      </div>
    </div>
  );
}
