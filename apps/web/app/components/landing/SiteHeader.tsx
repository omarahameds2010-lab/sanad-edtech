"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LanguageSwitcher, useLang } from "./i18n";
import Logo from "./Logo";
import { useAuth } from "@/app/lib/auth";
import { landingForRole } from "@/app/lib/api";
import LogoutDialog from "@/app/components/LogoutDialog";

export default function SiteHeader() {
  const { t } = useLang();
  const { token, role } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const signedIn = Boolean(token);
  // Keep the header's auth actions inside the teacher space the visitor is
  // browsing. The API still resolves the public slug server-side.
  const tenantHint =
    pathname === "/teachers/ahmed-gamal"
      ? "ahmed-gamal"
      : pathname === "/teachers/saleh-hussein"
        ? "sanad-demo"
        : null;
  const signupHref = tenantHint
    ? `/signup?tenant=${encodeURIComponent(tenantHint)}`
    : "/signup";
  const loginHref =
    pathname === "/teachers/ahmed-gamal"
      ? "/login?tenant=ahmed-gamal"
      : "/login";
  const links = [
    { href: "/demo", label: t.header.demo },
    { href: "/courses", label: t.header.courses },
    { href: "/teachers", label: t.header.teachers },
    { href: "/#how", label: t.header.how },
    { href: "/#sanad", label: t.header.sanad },
    { href: "/#faq", label: t.header.faq },
  ].filter((l) => !(signedIn && l.href === "/demo"));

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        background: "rgba(250, 247, 242, 0.92)",
        backdropFilter: "blur(8px)",
        borderBottom: "1px solid var(--paper-200)",
        boxShadow: scrolled ? "0 4px 16px rgba(11, 13, 16, 0.08)" : "none",
        transition: "box-shadow 220ms ease",
      }}
    >
      <div
        className="lp-container"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          height: 64,
          position: "relative",
          gap: 12,
        }}
      >
        <Logo />
        <button
          type="button"
          className="lp-menu-btn"
          aria-expanded={open}
          aria-label={open ? t.header.menuClose : t.header.menuOpen}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "✕" : "☰"}
        </button>
        <nav
          aria-label="التنقل الرئيسي"
          className={`lp-nav-links${open ? " open" : ""}`}
        >
          {links.map((l) => (
            <Link
              key={l.href + l.label}
              href={l.href}
              onClick={() => setOpen(false)}
              style={{
                color:
                  l.href === "/demo"
                    ? "var(--color-action-strong)"
                    : "var(--ink-700)",
                fontSize: 14,
                fontWeight: l.href === "/demo" ? 800 : 600,
                textDecoration: "none",
                padding: "8px 4px",
              }}
            >
              {l.label}
            </Link>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <LanguageSwitcher />
            {signedIn ? (
              <>
                <Link
                  href={landingForRole(role)}
                  onClick={() => setOpen(false)}
                  className="lp-btn lp-btn-primary"
                  style={{ padding: "8px 20px", fontSize: 14 }}
                >
                  {t.header.dashboard}
                </Link>
                <button
                  type="button"
                  className="lp-btn lp-btn-ghost"
                  style={{ padding: "8px 20px", fontSize: 14, color: "#991b1b" }}
                  onClick={() => {
                    setOpen(false);
                    setLogoutOpen(true);
                  }}
                >
                  {t.header.logout}
                </button>
              </>
            ) : (
              <>
                <Link
                  href={signupHref}
                  onClick={() => setOpen(false)}
                  className="lp-btn lp-btn-ghost"
                  style={{ padding: "8px 20px", fontSize: 14 }}
                >
                  {t.header.signup}
                </Link>
                <Link
                  href={loginHref}
                  onClick={() => setOpen(false)}
                  className="lp-btn lp-btn-primary"
                  style={{ padding: "8px 20px", fontSize: 14 }}
                >
                  {t.header.login}
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </header>
  );
}
