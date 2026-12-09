"use client";

import Link from "next/link";
import { Magnetic, Reveal } from "./interactive";
import { useLang } from "./i18n";
import { useAuth } from "@/app/lib/auth";
import { landingForRole } from "@/app/lib/api";

export default function Hero() {
  const { t } = useLang();
  const { token, role } = useAuth();
  return (
    <section style={{ position: "relative", overflow: "hidden" }}>
      <div
        aria-hidden
        style={{
          position: "absolute",
          insetInlineStart: -60,
          top: -40,
          fontSize: 340,
          lineHeight: 1,
          fontWeight: 400,
          fontFamily: "var(--font-display, 'Aref Ruqaa'), serif",
          color: "var(--ink-950)",
          opacity: 0.05,
          pointerEvents: "none",
          userSelect: "none",
        }}
      >
        ع
      </div>
      <div className="lp-container" style={{ paddingTop: 72, paddingBottom: 40, position: "relative" }}>
        <Reveal>
          <p className="lp-eyebrow">{t.hero.eyebrow}</p>
          <h1
            className="text-display type-display"
            style={{
              color: "var(--ink-950)",
              margin: "0 0 16px",
              maxWidth: 780,
              fontSize: "clamp(38px, 5.4vw, 60px)",
              lineHeight: 1.5,
            }}
          >
            {t.hero.titleA}
            <br />
            <span style={{ color: "var(--color-action-strong)" }}>{t.hero.titleB}</span>
          </h1>
        </Reveal>
        <Reveal delay={120}>
          <p className="lp-lead">{t.hero.lead}</p>
        </Reveal>
        <Reveal delay={220}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 32 }}>
            <Magnetic>
              <Link
                href={token ? landingForRole(role) : "/signup"}
                className="lp-btn lp-btn-primary"
              >
                {token ? t.header.dashboard : t.hero.ctaCourses}
              </Link>
            </Magnetic>
            <Magnetic>
              <Link href="/teachers" className="lp-btn lp-btn-secondary">
                {t.hero.ctaTeachers}
              </Link>
            </Magnetic>
          </div>
        </Reveal>
        <Reveal delay={300}>
          {!token && (
            <p style={{ marginTop: 20, fontSize: 14, color: "var(--text-muted)" }}>
              <Link href="/demo" style={{ fontWeight: 800 }}>
                {t.demo.heroLink}
              </Link>
            </p>
          )}
          <p style={{ marginTop: 10, fontSize: 14, color: "var(--text-muted)" }}>
            {t.hero.footnote}
          </p>
        </Reveal>
      </div>
    </section>
  );
}
