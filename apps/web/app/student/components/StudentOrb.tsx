"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/app/lib/auth";
import { useLang } from "@/app/components/landing/i18n";
import { studentDict } from "@/app/student/i18n";
import LogoutDialog from "@/app/components/LogoutDialog";

export default function StudentOrb() {
  const { userName } = useAuth();
  const { lang } = useLang();
  const copy = studentDict[lang];
  const [open, setOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const boxRef = useRef<HTMLDivElement>(null);

  const initial = (userName?.trim()?.[0] ?? copy.nav.account[0] ?? "U").toUpperCase();

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  function handleLogout() {
    setOpen(false);
    setConfirmOpen(true);
  }

  function onMove(e: React.MouseEvent) {
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    setTilt({
      x: ((e.clientX - r.left) / r.width - 0.5) * 6,
      y: ((e.clientY - r.top) / r.height - 0.5) * 6,
    });
  }

  const menuItems = [
    {
      key: "profile",
      label: copy.nav.profile,
      href: "/student/profile",
      danger: false,
    },
  ];

  return (
    <div ref={boxRef} style={{ position: "relative", flexShrink: 0 }}>
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: -14,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(4,120,87,0.22) 0%, transparent 65%)",
          opacity: hover ? 1 : 0,
          transition: "opacity 400ms ease",
          pointerEvents: "none",
        }}
      />
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => {
          setHover(false);
          setTilt({ x: 0, y: 0 });
        }}
        onMouseMove={onMove}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls="student-profile-menu"
        aria-label={userName ?? copy.nav.account}
        title={userName ?? copy.nav.account}
        style={{
          position: "relative",
          width: 44,
          height: 44,
          borderRadius: "50%",
          border: "1px solid var(--paper-200)",
          background: "rgba(255,255,255,0.6)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 800,
          fontSize: 17,
          color: "var(--ink-950)",
          boxShadow: hover
            ? "0 0 0 4px var(--color-action-soft), 0 12px 28px -8px rgba(11, 13, 16, 0.3)"
            : "0 8px 20px -8px rgba(11, 13, 16, 0.25)",
          transform: `scale(${hover ? 1.06 : 1})`,
          transition: "transform 250ms ease, box-shadow 300ms ease",
        }}
      >
        <svg
          aria-hidden
          viewBox="0 0 48 48"
          style={{
            position: "absolute",
            inset: -5,
            width: 54,
            height: 54,
            pointerEvents: "none",
          }}
        >
          <circle
            cx="24"
            cy="24"
            r="22.5"
            fill="none"
            stroke="var(--color-action)"
            strokeWidth="1"
            opacity="0.45"
            strokeDasharray="32 110"
            strokeLinecap="round"
            className="lp-orbit-ring"
          />
        </svg>
        <span
          aria-hidden
          style={{
            position: "absolute",
            inset: -5,
            width: 54,
            height: 54,
            transformOrigin: "center",
            pointerEvents: "none",
            animation: hover ? "none" : "lp-orbit-spin 14s linear infinite",
            transform: hover ? "rotate(0deg)" : undefined,
          }}
        >
          <span
            aria-hidden
            title={copy.nav.online}
            style={{
              display: "block",
              position: "absolute",
              top: -4,
              left: "50%",
              marginLeft: -4.5,
              width: 9,
              height: 9,
              borderRadius: "50%",
              background: "var(--color-action)",
              boxShadow: "0 0 10px 2px rgba(4,120,87,0.5)",
              border: "2px solid #ffffff",
              animation: "lp-dot-pulse 2.6s ease-in-out infinite",
            }}
          />
        </span>
        <span
          aria-hidden
          style={{
            display: "inline-block",
            transform: `translate(${tilt.x.toFixed(1)}px, ${tilt.y.toFixed(1)}px)`,
            transition: "transform 120ms ease-out",
          }}
        >
          {initial}
        </span>
      </button>
      {open && (
        <div
          id="student-profile-menu"
          role="menu"
          className="sd-orb-menu"
          style={{
            background: "rgba(255, 255, 255, 0.82)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: "1px solid var(--paper-200)",
            borderRadius: 18,
            boxShadow: "0 24px 48px -16px rgba(11, 13, 16, 0.3)",
            padding: 8,
          }}
        >
          <p
            className="lp-orb-item"
            style={{
              margin: 0,
              padding: "10px 12px 12px",
              borderBottom: "1px solid var(--paper-200)",
              fontWeight: 800,
              color: "var(--ink-950)",
              animationDelay: "0ms",
            }}
          >
            {userName ?? copy.nav.account}
          </p>
          {menuItems.map((item, i) => (
            <Link
              key={item.key}
              href={item.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="lp-orb-item"
              style={{
                display: "block",
                padding: "10px 12px",
                borderRadius: 10,
                color: "var(--ink-700)",
                textDecoration: "none",
                fontSize: 14,
                fontWeight: 600,
                animationDelay: `${80 + i * 70}ms`,
              }}
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="lp-orb-item"
            style={{
              width: "100%",
              textAlign: "start",
              padding: "10px 12px",
              borderRadius: 10,
              border: "none",
              background: "none",
              color: "#991b1b",
              opacity: 0.75,
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
              animationDelay: `${80 + menuItems.length * 70}ms`,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.opacity = "1";
              e.currentTarget.style.background = "rgba(220, 38, 38, 0.07)";
              e.currentTarget.style.boxShadow =
                "0 0 14px rgba(220, 38, 38, 0.25)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.opacity = "0.75";
              e.currentTarget.style.background = "none";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            {copy.nav.logout}
          </button>
        </div>
      )}
      <LogoutDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
