"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useLang } from "@/app/components/landing/i18n";
import "./TeacherSocialDock.css";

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

const TEACHER_SOCIALS: Record<string, readonly TeacherSocialLink[]> = {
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

function SocialIcon({ platform }: { platform: string }) {
  const key = platform.toLowerCase();
  if (key === "youtube") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true" focusable="false">
        <rect x="2" y="5" width="20" height="14" rx="4" fill="currentColor" />
        <path d="m10 8.5 5.5 3.5L10 15.5v-7Z" fill="var(--social-cutout, #faf7f2)" />
      </svg>
    );
  }
  if (key === "facebook") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M13.5 21v-7.5h2.5l.5-3h-3V8.5c0-.8.3-1.3 1.4-1.3h1.6V4.4c-.3 0-1.2-.1-2.1-.1-2.1 0-3.4 1.2-3.4 3.5V10.5H8v3h2.5V21h3Z" />
      </svg>
    );
  }
  if (key === "instagram") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" focusable="false">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (key === "tiktok") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M14 3v10.3a4.3 4.3 0 1 1-3.5-4.2v3a1.5 1.5 0 1 0 1.1 1.4V3h2.4Zm2.3 1.4A5 5 0 0 1 14 3v1.7c.8.4 1.6.9 2.3 1.4v-.3Z" />
      </svg>
    );
  }
  if (key === "whatsapp") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M4 20l1.2-3.5A8 8 0 1 1 8.2 19L4 20Zm4-3.2-.4.2a6.4 6.4 0 1 0 3.3-11.9A6.4 6.4 0 0 0 7.6 16.8Z" />
        <path d="M9 8.5c.2-.4.4-.4.7-.4h.5c.2 0 .4 0 .5.4l.6 1.4c.1.3.1.5-.1.7l-.4.5c.4.8 1 1.4 1.8 1.9l.5-.4c.2-.2.4-.2.7-.1l1.4.7c.3.1.4.3.3.6-.1.5-.6 1.2-1.2 1.3-.7.2-1.6.1-3.3-1.1A8.7 8.7 0 0 1 8.3 10c-.5-1.6-.4-2.4.7-1.5Z" />
      </svg>
    );
  }
  return null;
}

export function TeacherSocialDock({
  teacherSlug,
  teacherLabel = "Mr. Saleh",
  arabicTeacherLabel = "الأستاذ صالح حسين",
  arabicDisplayName = "الأستاذ صالح حسين",
  initials = "SH",
}: {
  teacherSlug: string;
  teacherLabel?: string;
  arabicTeacherLabel?: string;
  arabicDisplayName?: string;
  initials?: string;
}) {
  const { lang } = useLang();
  const isArabic = lang === "ar";
  const links = TEACHER_SOCIALS[teacherSlug] ?? [];
  const rootRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (links.length === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setEntered(true);
      return;
    }
    const el = rootRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [links.length]);

  if (links.length === 0) return null;

  return (
    <div
      ref={rootRef}
      className={`ts-social-dock-root${entered ? " is-entered" : ""}`}
      data-teacher-slug={teacherSlug}
      dir={isArabic ? "rtl" : "ltr"}
      style={{ "--social-count": links.length } as CSSProperties}
    >
      <div className="ts-social-overline">
        <span className="ts-social-hairline" aria-hidden="true" />
        <span>{isArabic ? `تابع ${arabicDisplayName}` : `Follow ${teacherLabel}`}</span>
        <span className="ts-social-hairline" aria-hidden="true" />
      </div>

      <div className="ts-social-pill">
        <span className="ts-social-teacher-chip" aria-hidden="true">{initials}</span>
        <span className="ts-social-divider" aria-hidden="true" />

        <ul className="ts-social-list">
          {links.map((link, index) => {
            const platformName = isArabic ? link.arabicPlatform ?? link.platform : link.platform;
            const ariaLabel = isArabic
              ? `${arabicTeacherLabel} على ${platformName}`
              : `${teacherLabel} on ${link.platform}`;
            return (
              <li key={link.platform} style={{ "--social-index": index } as CSSProperties}>
                <a
                  className={`ts-social-tile ts-social-${link.platform.toLowerCase()}`}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={ariaLabel}
                  style={{
                    "--platform-color": link.platformColor ?? "var(--social-emerald)",
                    "--platform-ring": link.platformRingColor ?? link.platformColor ?? "var(--social-emerald)",
                  } as CSSProperties}
                >
                  <SocialIcon platform={link.platform} />
                  <span className="ts-social-tooltip" aria-hidden="true">
                    <strong>{link.platform}</strong>
                    {link.handle ? <span>{link.handle}</span> : null}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
