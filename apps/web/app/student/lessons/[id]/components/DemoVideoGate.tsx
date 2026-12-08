"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth";
import { DEMO_ACCOUNTS } from "@/app/lib/demo";
import "./demo-video-gate.css";

/**
 * The demo student can look at the lesson but not play the video.
 *
 * Pressing the player fades in the invitation to create a real account, and
 * the signup page returns to this exact lesson afterwards. Identification is
 * by the demo account's own phone (the existing DEMO_ACCOUNTS config), never
 * by display name. This is a product funnel, not a security boundary.
 */
export function DemoVideoGate({
  children,
  returnTo,
}: {
  children: React.ReactNode;
  /** Internal path to come back to after signup. */
  returnTo: string;
}) {
  const { token, isDemo: demoSession } = useAuth();
  const [profileIsDemo, setProfileIsDemo] = useState<boolean | null>(null);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (demoSession) return;
    if (!token) {
      setProfileIsDemo(false);
      return;
    }
    let cancelled = false;
    api
      .getProfile(token)
      .then((profile) => {
        if (!cancelled) {
          setProfileIsDemo(profile.phone === DEMO_ACCOUNTS.student.phone);
        }
      })
      .catch(() => {
        if (!cancelled) setProfileIsDemo(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, demoSession]);

  // The one-click demo entry knows instantly; a manual login with the demo
  // credentials is caught by the profile check. A regular student is never
  // shielded.
  const blocked = demoSession || profileIsDemo === true;
  if (!blocked) return <>{children}</>;

  const signupHref = `/signup?next=${encodeURIComponent(returnTo)}`;

  return (
    <div className="dvg-wrap">
      {children}

      <button
        type="button"
        className="dvg-shield"
        aria-label="تشغيل الفيديو متاح بعد إنشاء حساب"
        onClick={() => setFading(true)}
      >
        <span className="dvg-shield-chip" aria-hidden>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
            <path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" />
          </svg>
          التشغيل متاح لحساب كامل
        </span>
      </button>

      {fading ? (
        <div className="dvg-fade" role="dialog" aria-modal="true" aria-label="اعمل أكونت">
          <div className="dvg-card">
            <span className="dvg-spark" aria-hidden>
              ✦
            </span>
            <p className="dvg-kicker">خطوة واحدة ويفتح معاك</p>
            <p className="dvg-message">
              اعمل أكونت وهتشوف كورس مستر صالح مجانًا 🥳🥳
            </p>
            <p className="dvg-sub">
              سجّل بسرعة، وهنرجّعك لنفس الدرس بالظبط تكمل من مكانك.
            </p>
            <div className="dvg-actions">
              <Link className="dvg-primary" href={signupHref}>
                اعمل أكونت
              </Link>
              <button
                type="button"
                className="dvg-secondary"
                onClick={() => setFading(false)}
              >
                ارجع للدرس
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
