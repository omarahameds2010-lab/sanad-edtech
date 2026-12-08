"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCommandPalette } from "@/app/hooks/useCommandPalette";
import { useTheme } from "@/app/lib/theme-provider";
import { LanguageSwitcher, useLang } from "@/app/components/landing/i18n";
import LogoutDialog from "@/app/components/LogoutDialog";
import { NotificationBell } from "@/app/components/notifications/NotificationBell";
import { studentDict } from "@/app/student/i18n";
import StudentOrb from "./StudentOrb";

type DockIconName =
  "grid" | "book" | "clipboard" | "file" | "search" | "target" | "spark";

const items: Array<{
  href: string;
  labelKey: "dashboard" | "courses" | "assignments" | "exams" | "sanad";
  exact: boolean;
  icon: DockIconName;
}> = [
  { href: "/student", labelKey: "dashboard", exact: true, icon: "grid" },
  { href: "/student/courses", labelKey: "courses", exact: false, icon: "book" },
  {
    href: "/student/assignments",
    labelKey: "assignments",
    exact: false,
    icon: "clipboard",
  },
  { href: "/student/exams", labelKey: "exams", exact: false, icon: "file" },
  { href: "/student/sanad", labelKey: "sanad", exact: false, icon: "spark" },
];

function DockIcon({ name }: { name: DockIconName }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "grid":
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
        </svg>
      );
    case "book":
      return (
        <svg {...common}>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
          <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" />
        </svg>
      );
    case "clipboard":
      return (
        <svg {...common}>
          <rect x="5" y="4.5" width="14" height="16" rx="2.5" />
          <path d="M9 4.5V3.8A1.3 1.3 0 0 1 10.3 2.5h3.4A1.3 1.3 0 0 1 15 3.8v.7" />
          <path d="M9 10.5h6M9 14.5h4" />
        </svg>
      );
    case "file":
      return (
        <svg {...common}>
          <path d="M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8z" />
          <path d="M14 3v5h5" />
          <path d="m9.5 14.5 2 2 3.5-4" />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-3.8-3.8" />
        </svg>
      );
    case "target":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "spark":
      return (
        <svg {...common}>
          <path d="M12 3.5 13.8 9l5.5 1.8-5.5 1.8L12 18l-1.8-5.4L4.7 10.8 10.2 9z" />
          <path d="M18.5 15.5 19.4 18l2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9z" />
        </svg>
      );
    default:
      return null;
  }
}

function ThemeIcon() {
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  return (
    <>
      <svg
        {...common}
        className="sd-theme-icon sd-theme-icon--sun"
        data-theme-icon="sun"
      >
        <circle cx="12" cy="12" r="3.7" />
        <path d="M12 2.8v2.1M12 19.1v2.1M4.5 4.5l1.5 1.5M18 18l1.5 1.5M2.8 12h2.1M19.1 12h2.1M4.5 19.5 6 18M18 6l1.5-1.5" />
      </svg>
      <svg
        {...common}
        className="sd-theme-icon sd-theme-icon--moon"
        data-theme-icon="moon"
      >
        <path d="M20 14.2A8.1 8.1 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2Z" />
      </svg>
    </>
  );
}

export default function StudentDock() {
  const pathname = usePathname();
  const { open: openPalette } = useCommandPalette();
  const { theme, toggleTheme } = useTheme();
  const { lang } = useLang();
  const copy = studentDict[lang];
  const [compact, setCompact] = useState(false);
  const [thumb, setThumb] = useState({ left: 0, width: 0, ready: false });
  const [focus, setFocus] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const refs = useRef<(HTMLAnchorElement | null)[]>([]);

  const dark = theme === "dark";
  const onDashboard = pathname === "/student";
  const activeIndex = Math.max(
    0,
    items.findIndex((it) =>
      it.exact
        ? pathname === it.href
        : pathname === it.href || pathname.startsWith(it.href + "/"),
    ),
  );

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 140);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Leaving the dashboard ends focus mode; the dimming only exists there.
  useEffect(() => {
    setFocus(false);
    setMenuOpen(false);
  }, [pathname]);

  // Mobile drawer keeps the page scroll-locked while it is open.
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  useEffect(() => {
    function measure() {
      const el = refs.current[activeIndex];
      if (el) {
        setThumb({ left: el.offsetLeft, width: el.offsetWidth, ready: true });
      }
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [activeIndex, pathname, compact]);

  function toggleFocus() {
    const next = !focus;
    setFocus(next);
    window.dispatchEvent(new CustomEvent("sanad:focus", { detail: next }));
  }

  return (
    <div
      className="sd-wrap"
      style={{
        position: "sticky",
        top: compact ? 12 : 20,
        zIndex: 40,
        paddingTop: 12,
        transition: "top 300ms ease",
      }}
    >
      <StudentOrb />
      <nav
        aria-label={copy.nav.navAria}
        className={`sd-nav${compact ? " is-compact" : ""}`}
      >
        <span
          aria-hidden="true"
          className="sd-thumb"
          style={{
            left: thumb.ready ? thumb.left : 6,
            width: thumb.ready ? thumb.width : 0,
            opacity: thumb.ready ? 1 : 0,
          }}
        />
        {items.map((it, i) => {
          const selected = i === activeIndex;
          const label = copy.nav[it.labelKey];
          return (
            <Link
              key={it.href}
              ref={(el) => {
                refs.current[i] = el;
              }}
              href={it.href}
              aria-current={selected ? "page" : undefined}
              className={`sd-item${selected ? " is-active" : ""}`}
              title={label}
            >
              <DockIcon name={it.icon} />
              <span>{label}</span>
            </Link>
          );
        })}
        <span aria-hidden="true" className="sd-sep" />
        <NotificationBell tone={dark ? "dark" : "light"} allHref="/student/notifications" />
        <button
          type="button"
          className="sd-action"
          onClick={openPalette}
          aria-label={copy.nav.searchAria}
          title={copy.nav.searchTitle}
        >
          <DockIcon name="search" />
          <kbd>⌘K</kbd>
        </button>
        {onDashboard && (
          <button
            type="button"
            className={`sd-action${focus ? " is-on" : ""}`}
            onClick={toggleFocus}
            aria-pressed={focus}
            aria-label={focus ? copy.nav.focusExit : copy.nav.focus}
            title={copy.nav.focus}
          >
            <DockIcon name="target" />
          </button>
        )}
        <button
          type="button"
          className="sd-action sd-theme-toggle"
          onClick={toggleTheme}
          aria-label={dark ? copy.nav.themeLight : copy.nav.themeDark}
          title={dark ? copy.nav.themeLightTitle : copy.nav.themeDarkTitle}
        >
          <ThemeIcon />
        </button>
        <span className="sd-lang-switch">
          <LanguageSwitcher />
        </span>
      </nav>

      <button
        type="button"
        className="sd-mobile-toggle"
        aria-expanded={menuOpen}
        aria-controls="sd-mobile-drawer"
        aria-label={menuOpen ? copy.nav.closeMenu : copy.nav.openMenu}
        title={menuOpen ? copy.nav.closeMenu : copy.nav.openMenu}
        onClick={() => setMenuOpen((v) => !v)}
      >
        <svg
          aria-hidden="true"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          {menuOpen ? (
            <>
              <path d="M6 6l12 12" />
              <path d="M18 6L6 18" />
            </>
          ) : (
            <>
              <path d="M4 7h16" />
              <path d="M4 12h16" />
              <path d="M4 17h16" />
            </>
          )}
        </svg>
      </button>

      {menuOpen && (
        <button
          type="button"
          className="sd-drawer-backdrop"
          aria-label={copy.nav.closeMenu}
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside
        id="sd-mobile-drawer"
        className={`sd-drawer${menuOpen ? " is-open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!menuOpen}
        aria-label={copy.nav.menu}
      >
        <div className="sd-drawer-head">
          <strong>{copy.nav.menu}</strong>
          <button
            type="button"
            className="sd-drawer-close"
            aria-label={copy.nav.closeMenu}
            title={copy.nav.closeMenu}
            onClick={() => setMenuOpen(false)}
          >
            ✕
          </button>
        </div>

        <div className="sd-drawer-links">
          {items.map((it, i) => {
            const selected = i === activeIndex;
            const label = copy.nav[it.labelKey];
            return (
              <Link
                key={it.href}
                href={it.href}
                aria-current={selected ? "page" : undefined}
                className={`sd-drawer-link${selected ? " is-active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                <DockIcon name={it.icon} />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>

        <div className="sd-drawer-sep" aria-hidden="true" />

        <div className="sd-drawer-actions">
          {menuOpen && <NotificationBell tone={dark ? "dark" : "light"} allHref="/student/notifications" />}
          <button
            type="button"
            className="sd-drawer-action"
            onClick={() => {
              setMenuOpen(false);
              openPalette();
            }}
          >
            <DockIcon name="search" />
            <span>{copy.nav.search}</span>
          </button>
          {onDashboard && (
            <button
              type="button"
              className={`sd-drawer-action${focus ? " is-on" : ""}`}
              aria-pressed={focus}
              onClick={() => {
                setMenuOpen(false);
                toggleFocus();
              }}
            >
              <DockIcon name="target" />
              <span>{focus ? copy.nav.focusExit : copy.nav.focus}</span>
            </button>
          )}
          <button
            type="button"
            className="sd-drawer-action"
            onClick={toggleTheme}
          >
            <ThemeIcon />
            <span>
              {dark ? copy.nav.themeLightTitle : copy.nav.themeDarkTitle}
            </span>
          </button>
          <div className="sd-drawer-lang">
            <span>{copy.nav.language}</span>
            <LanguageSwitcher />
          </div>
        </div>

        <div className="sd-drawer-sep" aria-hidden="true" />

        <div className="sd-drawer-account">
          <Link
            href="/student/profile"
            onClick={() => setMenuOpen(false)}
            className="sd-drawer-link"
          >
            {copy.nav.profile}
          </Link>
          <button
            type="button"
            className="sd-drawer-logout"
            onClick={() => {
              setMenuOpen(false);
              setLogoutOpen(true);
            }}
          >
            {copy.nav.logout}
          </button>
        </div>
      </aside>

      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}
