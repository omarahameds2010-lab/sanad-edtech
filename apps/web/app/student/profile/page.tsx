"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  ApiError,
  type AuthSessionSummary,
  type CertificateRecord,
  type EnrollmentItem,
  type UserProfile,
} from "@/app/lib/api";
import { certificateCopy } from "@/app/components/certificates/certificate-types";
import LogoutButton from "@/app/components/LogoutButton";
import { useTheme } from "@/app/lib/theme-provider";
import { useMotionPreference } from "@/app/components/preferences/MotionPreference";

const roleLabels: Record<string, string> = {
  STUDENT: "طالب",
  TEACHER: "مدرس",
  ADMIN: "مشرف",
};

function PassportCard({ profile }: { profile: UserProfile }) {
  const ref = useRef<HTMLElement>(null);
  const [sealLit, setSealLit] = useState(false);
  const initial = (profile.name?.trim()?.[0] ?? "ط").toUpperCase();

  function onMove(e: React.MouseEvent) {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(900px) rotateX(${(-py * 7).toFixed(2)}deg) rotateY(${(px * 7).toFixed(2)}deg)`;
  }

  function onLeave() {
    const el = ref.current;
    if (el)
      el.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg)";
    setSealLit(false);
  }

  return (
    <article
      ref={ref}
      aria-label="بطاقة الهوية التعليمية"
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      onMouseEnter={() => setSealLit(true)}
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: 24,
        padding: "clamp(24px, 4vw, 36px)",
        background:
          "linear-gradient(150deg, rgba(20,23,28,0.97) 0%, rgba(11,13,16,0.99) 55%, rgba(4,60,46,0.35) 130%)",
        border: "1px solid rgba(255,255,255,0.1)",
        color: "#F4F4F6",
        transition: "transform 200ms ease-out",
      }}
    >
      <div
        aria-hidden
        style={{
          position: "absolute",
          insetInlineEnd: -70,
          top: -70,
          width: 230,
          height: 230,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(4,120,87,0.28) 0%, transparent 65%)",
          filter: "blur(30px)",
          opacity: sealLit ? 1 : 0.55,
          transition: "opacity 400ms ease",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "relative",
          display: "flex",
          gap: 24,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            width: 92,
            height: 92,
            borderRadius: "50%",
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 38,
            fontWeight: 800,
            color: "#F4F4F6",
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.16)",
            boxShadow: "0 0 0 4px rgba(4,120,87,0.15)",
          }}
        >
          {initial}
        </div>
        <div style={{ flex: "1 1 220px" }}>
          <p
            style={{
              margin: "0 0 4px",
              fontSize: 16,
              color: "#34D399",
              fontWeight: 700,
            }}
          >
            جواز سند التعليمي
          </p>
          <h2 style={{ margin: "0 0 4px", fontSize: 28, color: "#F4F4F6" }}>
            <bdi>{profile.name}</bdi>
          </h2>
          <p style={{ margin: 0, color: "#A7ADBA", fontSize: 14 }}>
            {roleLabels[profile.role] ?? profile.role}
          </p>
          <p
            aria-live="polite"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              marginTop: 14,
              fontSize: 16,
              fontWeight: 700,
              color: sealLit ? "#34D399" : "#A7ADBA",
              background: sealLit
                ? "rgba(52,211,153,0.12)"
                : "rgba(255,255,255,0.05)",
              border: `1px solid ${sealLit ? "rgba(52,211,153,0.4)" : "rgba(255,255,255,0.1)"}`,
              borderRadius: 999,
              padding: "6px 14px",
              transition: "all 300ms ease",
            }}
          >
            <span
              aria-hidden
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "#34D399",
                boxShadow: "0 0 8px 2px rgba(52,211,153,0.6)",
                animation: "lp-dot-pulse 2.6s ease-in-out infinite",
              }}
            />
            جلسة نشطة الآن
          </p>
        </div>
      </div>
    </article>
  );
}

function AccountDetails({ profile }: { profile: UserProfile }) {
  const [showPhone, setShowPhone] = useState(false);
  const { theme, setTheme } = useTheme();
  const { motion, setMotion } = useMotionPreference();
  const phone = profile.phone?.trim() || null;
  const masked = phone
    ? `${phone.slice(0, 3)}••••${phone.slice(-2)}`
    : "غير متاح";

  const themeButton = (value: "dark" | "light", label: string) => (
    <button
      key={value}
      type="button"
      onClick={() => setTheme(value)}
      aria-pressed={theme === value}
      style={{
        fontSize: 16,
        padding: "4px 14px",
        borderRadius: 999,
        cursor: "pointer",
        background:
          theme === value ? "var(--color-action-strong)" : "var(--bg-surface)",
        color: theme === value ? "#fff" : "var(--ink-950)",
        border: "1px solid var(--border-subtle)",
      }}
    >
      {label}
    </button>
  );

  const rows: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: "الاسم",
      value: <bdi>{profile.name}</bdi>,
    },
    {
      label: "الدور",
      value: <bdi>{roleLabels[profile.role] ?? profile.role}</bdi>,
    },
    {
      label: "الصف الدراسي",
      value: profile.grade ? <bdi>{profile.grade}</bdi> : "غير محدد",
    },
    {
      label: "المظهر",
      value: (
        <span style={{ display: "inline-flex", gap: 8, flexWrap: "wrap" }}>
          {themeButton("dark", "داكن")}
          {themeButton("light", "فاتح")}
        </span>
      ),
    },
    {
      label: "الحركة",
      value: (
        <span style={{ display: "inline-flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setMotion("system")}
            aria-pressed={motion === "system"}
            style={{
              fontSize: 16,
              padding: "4px 14px",
              borderRadius: 999,
              cursor: "pointer",
              background:
                motion === "system"
                  ? "var(--color-action-strong)"
                  : "var(--bg-surface)",
              color: motion === "system" ? "#fff" : "var(--ink-950)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            حسب النظام
          </button>
          <button
            type="button"
            onClick={() => setMotion("reduce")}
            aria-pressed={motion === "reduce"}
            style={{
              fontSize: 16,
              padding: "4px 14px",
              borderRadius: 999,
              cursor: "pointer",
              background:
                motion === "reduce"
                  ? "var(--color-action-strong)"
                  : "var(--bg-surface)",
              color: motion === "reduce" ? "#fff" : "var(--ink-950)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            تقليل الحركة
          </button>
        </span>
      ),
    },
    {
      label: "رقم الموبايل",
      value: phone ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <bdi dir="ltr">{showPhone ? phone : masked}</bdi>
          <button
            type="button"
            onClick={() => setShowPhone((v) => !v)}
            style={{
              fontSize: 16,
              padding: "2px 10px",
              borderRadius: 999,
              background: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
              color: "var(--ink-950)",
              cursor: "pointer",
            }}
            aria-pressed={showPhone}
          >
            {showPhone ? "إخفاء" : "إظهار"}
          </button>
        </span>
      ) : (
        "غير متاح"
      ),
    },
  ];

  return (
    <section
      className="card"
      aria-label="بيانات الحساب"
      style={{ marginTop: 16, padding: 20 }}
    >
      <h2 style={{ margin: "0 0 12px", fontSize: 20, color: "var(--ink-950)" }}>
        بيانات الحساب
      </h2>
      <dl
        style={{
          margin: 0,
          display: "grid",
          gap: 10,
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        }}
      >
        {rows.map((row) => (
          <div
            key={row.label}
            style={{
              padding: "10px 12px",
              borderRadius: 12,
              background: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
              minWidth: 0,
            }}
          >
            <dt
              style={{
                fontSize: 16,
                color: "var(--text-muted)",
                marginBottom: 2,
              }}
            >
              {row.label}
            </dt>
            <dd
              style={{
                margin: 0,
                fontSize: 16,
                fontWeight: 600,
                color: "var(--ink-950)",
                minWidth: 0,
                overflowWrap: "anywhere",
              }}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      <p
        style={{
          margin: "12px 0 0",
          fontSize: 16,
          color: "var(--text-muted)",
        }}
      >
        لتعديل بياناتك، تواصل مع مدرسك أو إدارة المساحة.
      </p>
    </section>
  );
}

function formatSessionDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function SessionsCard({
  token,
  sessions,
}: {
  token: string;
  sessions: AuthSessionSummary[] | null;
}) {
  const { logout } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOutEverywhere() {
    setBusy(true);
    setError(null);
    try {
      await api.logoutAll(token);
      logout();
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "تعذر إنهاء كل الجلسات. حاول تاني.",
      );
      setBusy(false);
    }
  }

  return (
    <section
      className="card"
      aria-label="الأجهزة والجلسات"
      style={{ marginTop: 16, padding: 20 }}
    >
      <h2 style={{ margin: "0 0 4px", fontSize: 20, color: "var(--ink-950)" }}>
        الأجهزة والجلسات
      </h2>
      <p
        style={{
          margin: "0 0 12px",
          fontSize: 16,
          color: "var(--text-muted)",
        }}
      >
        كل جهاز مسجّل دخول بحسابك دلوقتي. لو شاك إن حد تاني داخل، اقفل كل
        الجلسات.
      </p>

      {sessions === null ? (
        <p style={{ margin: 0, fontSize: 16, color: "var(--text-muted)" }}>
          جاري تحميل الجلسات…
        </p>
      ) : sessions.length === 0 ? (
        <p style={{ margin: 0, fontSize: 16, color: "var(--text-muted)" }}>
          مفيش جلسات نشطة ظاهرة.
        </p>
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: "0 0 12px",
            padding: 0,
            display: "grid",
            gap: 8,
          }}
        >
          {sessions.map((session) => (
            <li
              key={session.id}
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                gap: 8,
                padding: "10px 12px",
                borderRadius: 12,
                background: "var(--bg-surface)",
                border: "1px solid var(--border-subtle)",
                fontSize: 16,
              }}
            >
              <span style={{ fontWeight: 700, color: "var(--ink-950)" }}>
                {session.deviceId ? (
                  <bdi dir="ltr">{session.deviceId}</bdi>
                ) : (
                  "جهاز غير معروف"
                )}
              </span>
              <span style={{ color: "var(--text-muted)" }}>
                بدأت: {formatSessionDate(session.createdAt)}
              </span>
              <span style={{ color: "var(--text-muted)" }}>
                تنتهي: {formatSessionDate(session.expiresAt)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p
          role="alert"
          style={{ margin: "0 0 12px", fontSize: 16, color: "#ef4444" }}
        >
          <bdi>{error}</bdi>
        </p>
      ) : null}

      {confirming ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => void signOutEverywhere()}
            disabled={busy}
            style={{
              fontSize: 16,
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 999,
              border: "1px solid #e3b6bf",
              background: "#fdf0f2",
              color: "#9f1d35",
              fontWeight: 800,
              cursor: busy ? "progress" : "pointer",
            }}
          >
            {busy ? "جارٍ الإنهاء…" : "تأكيد الخروج من كل الأجهزة"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={busy}
            style={{
              fontSize: 16,
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 999,
              border: "1px solid var(--border-subtle)",
              background: "transparent",
              color: "var(--ink-950)",
              cursor: "pointer",
            }}
          >
            تراجع
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          style={{
            fontSize: 16,
            minHeight: 44,
            padding: "0 16px",
            borderRadius: 999,
            border: "1px solid var(--border-subtle)",
            background: "var(--bg-surface)",
            color: "var(--ink-950)",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          تسجيل الخروج من كل الأجهزة
        </button>
      )}
    </section>
  );
}

export default function StudentProfilePage() {
  const { token } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [enrollments, setEnrollments] = useState<EnrollmentItem[] | null>(null);
  const [certificates, setCertificates] = useState<CertificateRecord[] | null>(
    null,
  );
  const [sessions, setSessions] = useState<AuthSessionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    Promise.all([
      api.getProfile(token),
      api.getMyEnrollments(token),
      api.listMyCertificates(token),
    ])
      .then(([p, e, c]) => {
        setProfile(p);
        setEnrollments(e);
        setCertificates(c.certificates);
      })
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "تعذر تحميل الملف الشخصي"),
      );
    // Sessions are optional detail: a failure here never blocks the profile.
    api
      .listSessions(token)
      .then(setSessions)
      .catch(() => setSessions([]));
  }, [token]);

  if (!token) {
    return (
      <div className="card" style={{ padding: 32, textAlign: "center" }}>
        <p style={{ margin: "0 0 16px" }}>سجّل الدخول أولًا.</p>
        <Link href="/login" className="lp-btn lp-btn-primary">
          تسجيل الدخول
        </Link>
      </div>
    );
  }

  if (error)
    return (
      <div className="card" style={{ padding: 32 }}>
        <p style={{ margin: 0 }}>{error}</p>
      </div>
    );
  if (!profile || !enrollments || !certificates) {
    return (
      <div className="card" style={{ padding: 32 }}>
        <p style={{ margin: 0 }}>جاري تحميل ملفك…</p>
      </div>
    );
  }

  const active = enrollments.filter((e) => e.status === "ACTIVE");

  return (
    <div>
      <header style={{ marginBottom: 20 }}>
        <p className="lp-eyebrow" style={{ marginBottom: 8 }}>
          حسابي
        </p>
        <h1
          style={{
            margin: 0,
            fontSize: "clamp(26px, 4vw, 36px)",
            color: "var(--ink-950)",
          }}
        >
          الملف الشخصي
        </h1>
      </header>

      <nav
        aria-label="اختصارات سريعة"
        style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}
      >
        {[
          ["/student", "لوحة الطالب"],
          ["/student/courses", "كورساتي"],
          ["/student/assignments", "الواجبات"],
          ["/student/exams", "الاختبارات"],
        ].map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="lp-btn lp-btn-secondary"
            style={{ fontSize: 16 }}
          >
            {label}
          </Link>
        ))}
      </nav>

      <PassportCard profile={profile} />

      <AccountDetails profile={profile} />

      <SessionsCard token={token} sessions={sessions} />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 12,
          marginTop: 16,
        }}
      >
        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <div
            style={{
              fontSize: 30,
              fontWeight: 800,
              color: "var(--color-action-strong)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {active.length}
          </div>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: 16,
              color: "var(--text-muted)",
            }}
          >
            كورسات نشطة
          </p>
        </div>
        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <div
            style={{
              fontSize: 30,
              fontWeight: 800,
              color: "var(--color-action-strong)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {enrollments.length}
          </div>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: 16,
              color: "var(--text-muted)",
            }}
          >
            إجمالي التسجيلات
          </p>
        </div>
      </div>

      <section aria-label="كورساتي" style={{ marginTop: 20 }}>
        <h2
          style={{ margin: "0 0 12px", fontSize: 20, color: "var(--ink-950)" }}
        >
          كورساتي
        </h2>
        {enrollments.length === 0 ? (
          <div className="card" style={{ padding: 24 }}>
            <p style={{ margin: "0 0 12px", color: "var(--text-muted)" }}>
              لست مسجلًا في أي كورس بعد.
            </p>
            <Link href="/courses" className="lp-btn lp-btn-secondary">
              تصفح الكورسات
            </Link>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {enrollments.map((en) => (
              <Link
                key={en.id}
                href={`/student/courses/${en.course.id}`}
                className="card lp-lift"
                style={{ display: "block", padding: 20 }}
              >
                <h3 style={{ margin: "0 0 4px", color: "var(--ink-950)" }}>
                  <bdi>{en.course.title}</bdi>
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: 16,
                    color: "var(--text-muted)",
                  }}
                >
                  مسجل منذ: {new Date(en.startsAt).toLocaleDateString("ar-EG")}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section aria-label="شهاداتي" style={{ marginTop: 20 }}>
        <h2
          style={{ margin: "0 0 12px", fontSize: 20, color: "var(--ink-950)" }}
        >
          شهاداتي
        </h2>
        {certificates.length === 0 ? (
          <div className="card" style={{ padding: 24 }}>
            <p style={{ margin: "0 0 6px", color: "var(--text-muted)" }}>
              لسه مفيش شهادات مربوطة بحسابك.
            </p>
            <p style={{ margin: 0, color: "var(--text-muted)", fontSize: 13 }}>
              لما معلمك يصدرلك شهادة ويربطها بحسابك، هتلاقيها هنا برمزها.
            </p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {certificates.map((certificate) => {
              const revoked = certificate.status === "REVOKED";
              const subject =
                (certificateCopy.ar.subjects as Record<string, string>)[
                  certificate.subject
                ] ?? certificate.subject;
              const performance =
                (certificateCopy.ar.performance as Record<string, string>)[
                  certificate.performanceLevel
                ] ?? certificate.performanceLevel;

              return (
                <article
                  key={certificate.id}
                  className="card"
                  style={{ padding: 20 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <h3 style={{ margin: 0, color: "var(--ink-950)" }}>
                      شهادة <bdi>{subject}</bdi>
                    </h3>
                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: 999,
                        fontSize: 14,
                        fontWeight: 800,
                        background: revoked ? "#FDF0F2" : "#E6F4EE",
                        color: revoked ? "#9F1D35" : "#046C4E",
                      }}
                    >
                      {revoked ? "ملغاة" : "سارية"}
                    </span>
                  </div>

                  <p
                    style={{
                      margin: "8px 0 0",
                      fontSize: 16,
                      color: "var(--text-muted)",
                    }}
                  >
                    مستوى الأداء: <bdi>{performance}</bdi> — مستوى الدورة:{" "}
                    <bdi>{certificate.courseLevel}</bdi>
                  </p>

                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: 16,
                      color: "var(--text-muted)",
                    }}
                  >
                    صدرت في{" "}
                    {new Date(certificate.issuedAt).toLocaleDateString("ar-EG")}
                    {revoked && certificate.revokedAt
                      ? ` — أُلغيت في ${new Date(
                          certificate.revokedAt,
                        ).toLocaleDateString("ar-EG")}`
                      : ""}
                  </p>

                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      flexWrap: "wrap",
                      alignItems: "center",
                      marginTop: 12,
                    }}
                  >
                    <code
                      dir="ltr"
                      style={{
                        padding: "6px 10px",
                        borderRadius: 10,
                        background: "#F1ECE4",
                        fontWeight: 800,
                        letterSpacing: "0.06em",
                      }}
                    >
                      {certificate.code}
                    </code>
                    <Link
                      href={`/verify/${encodeURIComponent(certificate.code)}`}
                      className="lp-btn lp-btn-secondary"
                    >
                      صفحة التحقق
                    </Link>
                    {revoked ? null : (
                      <Link
                        href={`/certificates/${encodeURIComponent(
                          certificate.code,
                        )}/print`}
                        className="lp-btn lp-btn-primary"
                      >
                        طباعة / حفظ PDF
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section
        className="card"
        style={{
          marginTop: 20,
          padding: 20,
          borderColor: "rgba(220, 38, 38, 0.18)",
        }}
      >
        <h2
          style={{
            margin: "0 0 var(--space-sm)",
            fontSize: 18,
            color: "var(--ink-950)",
          }}
        >
          تسجيل الخروج
        </h2>
        <p
          style={{
            margin: "0 0 var(--space-md)",
            color: "var(--text-muted)",
            fontSize: 14,
            lineHeight: 1.8,
          }}
        >
          مسجّل دخول كـ{" "}
          <strong style={{ color: "var(--ink-950)" }}>
            <bdi>{profile.name}</bdi>
          </strong>
          {"."} لو خلصت، اقفل الجلسة بأمان.
        </p>
        <LogoutButton />
      </section>
    </div>
  );
}
