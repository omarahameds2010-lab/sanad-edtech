"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLang } from "@/app/components/landing/i18n";
import {
  firstLetter,
  formatJoinDate,
  formatLoginStamp,
  formatReceiptStamp,
  maskEmail,
  roleLabel,
  welcomeSteps,
  type WelcomeLang,
  type WelcomeVariant,
} from "@/app/lib/welcome";

interface SanadWelcomeCardProps {
  variant: WelcomeVariant;
  name: string;
  role: string;
  email?: string | null;
  /** ISO join date from the API. The row hides when it is absent. */
  createdAt?: string | null;
  /** ISO previous-session timestamp from the API. Null on a first login. */
  previousLoginAt?: string | null;
  /**
   * Login only: continue automatically once the emerald thread fills.
   * Hover or keyboard focus pauses the countdown, and the primary button
   * skips the wait.
   */
  autoAdvanceMs?: number;
  onPrimary: () => void;
  onSecondary?: () => void;
}

interface WelcomeCopy {
  kind: string;
  title: string;
  subtitle: (name: string) => string;
  primary: string;
  role: string;
  /** Login only. */
  lastLogin?: string;
  hint?: string;
  /** Sign-up only. */
  secondary?: string;
  joinDate?: string;
  email?: string;
  sealHint?: string;
}

const COPY: Record<WelcomeLang, Record<WelcomeVariant, WelcomeCopy>> = {
  ar: {
    login: {
      kind: "سند دخول",
      title: "تم تسجيل دخولك بنجاح",
      subtitle: (name: string) => `أهلًا بعودتك يا ${name}`,
      primary: "متابعة إلى لوحتك",
      lastLogin: "آخر دخول قبل ده",
      role: "الدور",
      hint: "هتتحول لوحتك تلقائيًا بعد لحظة.",
    },
    signup: {
      kind: "سند انضمام",
      title: "تم إنشاء الحساب بنجاح",
      subtitle: (name: string) =>
        `أهلًا بيك في سند يا ${name}. ابدأ بأول خطوة، والباقي بيتبني عليها.`,
      primary: "ابدأ الآن",
      secondary: "لاحقًا",
      joinDate: "تاريخ الانضمام",
      role: "الدور",
      email: "البريد",
      sealHint: "ختمك الشخصي — هيرجع معاك في كل دخول.",
    },
  },
  en: {
    login: {
      kind: "Sanad · entry",
      title: "Signed in successfully",
      subtitle: (name: string) => `Welcome back, ${name}`,
      primary: "Continue to your dashboard",
      lastLogin: "Previous sign-in",
      role: "Role",
      hint: "Taking you to your dashboard in a moment.",
    },
    signup: {
      kind: "Sanad · join",
      title: "Account created successfully",
      subtitle: (name: string) =>
        `Welcome to Sanad, ${name}. Start with the first step — the rest builds on it.`,
      primary: "Start now",
      secondary: "Later",
      joinDate: "Joined",
      role: "Role",
      email: "Email",
      sealHint: "Your personal seal — it returns with every sign-in.",
    },
  },
};

export default function SanadWelcomeCard({
  variant,
  name,
  role,
  email,
  createdAt,
  previousLoginAt,
  autoAdvanceMs,
  onPrimary,
  onSecondary,
}: SanadWelcomeCardProps) {
  const { lang: rawLang } = useLang();
  const lang = (rawLang === "en" ? "en" : "ar") as WelcomeLang;
  const copy = COPY[lang][variant];

  const primaryRef = useRef<HTMLButtonElement>(null);
  const mountedAt = useRef(Date.now());
  const deadlineRef = useRef<number | null>(null);
  const onPrimaryRef = useRef(onPrimary);
  onPrimaryRef.current = onPrimary;

  const [paused, setPaused] = useState(false);
  const [stamp, setStamp] = useState<string | null>(null);

  // The stamp is read after mount so server and client markup never disagree.
  useEffect(() => {
    setStamp(formatReceiptStamp(new Date(), lang));
  }, [lang]);

  // Move focus to the primary action, per the accessibility spec.
  useEffect(() => {
    primaryRef.current?.focus();
  }, []);

  // Deadline is set once; pausing clears the timeout, resuming recomputes the
  // remaining time, so the card never advances early after a hover.
  useEffect(() => {
    if (!autoAdvanceMs) return;
    deadlineRef.current = Date.now() + autoAdvanceMs;
    setPaused(false);
  }, [autoAdvanceMs]);

  useEffect(() => {
    if (!autoAdvanceMs || paused) return;
    const remaining = Math.max(
      0,
      (deadlineRef.current ?? Date.now()) - Date.now(),
    );
    const timer = window.setTimeout(() => onPrimaryRef.current(), remaining);
    return () => window.clearTimeout(timer);
  }, [autoAdvanceMs, paused]);

  const evidence: Array<{ label: string; value: string }> = [];
  if (variant === "login") {
    const last = formatLoginStamp(previousLoginAt, lang);
    if (last && copy.lastLogin) {
      evidence.push({ label: copy.lastLogin, value: last });
    }
  } else {
    const joined = formatJoinDate(createdAt, lang);
    if (joined && copy.joinDate) {
      evidence.push({ label: copy.joinDate, value: joined });
    }
    const masked = maskEmail(email);
    if (masked && copy.email) {
      evidence.push({ label: copy.email, value: masked });
    }
  }
  const roleText = roleLabel(role, lang);
  if (roleText) evidence.push({ label: copy.role, value: roleText });

  const steps = variant === "signup" ? welcomeSteps(role, lang) : [];

  function handleFocus() {
    // The autofocus on mount must not freeze the countdown before it starts.
    if (Date.now() - mountedAt.current < 600) return;
    setPaused(true);
  }

  return (
    <div className="swc-stage">
      <section
        className={`swc-card${paused ? " is-paused" : ""}`}
        role="status"
        aria-live="polite"
        aria-label={copy.title}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={handleFocus}
        onBlurCapture={() => setPaused(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onPrimaryRef.current();
        }}
      >
        <div className="swc-strip">
          <span className="swc-kind">{copy.kind}</span>
          <span className="swc-stamp">{stamp ?? "\u00A0"}</span>
        </div>

        <div className="swc-body">
          <div className="swc-seal" aria-hidden>
            <span className="swc-ring" />
            <span className="swc-seal-letter">{firstLetter(name)}</span>
            {variant === "login" && (
              <span className="swc-check-badge">
                <svg viewBox="0 0 24 24" focusable="false">
                  <path d="M5 12.5l4.2 4.2L19 7" />
                </svg>
              </span>
            )}
          </div>
          <div className="swc-heading">
            <h2 className="swc-title">{copy.title}</h2>
            <p className="swc-subtitle">{copy.subtitle(name)}</p>
          </div>
        </div>

        <div className="swc-tear" aria-hidden>
          <span className="swc-notch swc-notch-start" />
          <span className="swc-notch swc-notch-end" />
        </div>

        <div className="swc-body swc-body-stacked">
          {evidence.length > 0 && (
            <dl className="swc-evidence">
              {evidence.map((row) => (
                <div className="swc-evidence-row" key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {steps.length > 0 && (
            <ol className="swc-chain">
              {steps.map((step, index) => (
                <li
                  className={`swc-step${step.done ? " is-done" : ""}`}
                  key={step.label}
                  style={{ animationDelay: `${140 + index * 80}ms` }}
                >
                  <span className="swc-dot" aria-hidden>
                    {step.done ? "✓" : ""}
                  </span>
                  {step.href ? (
                    <Link className="swc-step-label is-link" href={step.href}>
                      {step.label}
                    </Link>
                  ) : (
                    <span className="swc-step-label">{step.label}</span>
                  )}
                </li>
              ))}
            </ol>
          )}

          {variant === "signup" && (
            <p className="swc-seal-hint">{copy.sealHint}</p>
          )}
        </div>

        <div className="swc-foot">
          <button
            ref={primaryRef}
            type="button"
            className="swc-primary"
            onClick={() => onPrimaryRef.current()}
          >
            <span>{copy.primary}</span>
            <span aria-hidden className="swc-arrow">
              {lang === "ar" ? "←" : "→"}
            </span>
          </button>
          {onSecondary && copy.secondary && (
            <button type="button" className="swc-secondary" onClick={onSecondary}>
              {copy.secondary}
            </button>
          )}
          {variant === "login" && autoAdvanceMs ? (
            <p className="swc-hint">{copy.hint}</p>
          ) : null}
        </div>

        {variant === "login" && autoAdvanceMs ? (
          <span className="swc-thread" aria-hidden>
            <span className="swc-thread-fill" />
          </span>
        ) : null}
      </section>
    </div>
  );
}
