"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { ComponentType } from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  type CurrentTenant,
  type TeacherCourse,
  type UserProfile,
} from "@/app/lib/api";
import { useLang } from "@/app/components/landing/i18n";
import { useTheme } from "@/app/lib/theme-provider";
import { useMotionPreference } from "@/app/components/preferences/MotionPreference";
import {
  useCommandPalette,
  type CommandAction,
} from "@/app/hooks/useCommandPalette";
import LogoutButton from "@/app/components/LogoutButton";
import TeacherCard from "@/app/components/TeacherCard";
import { AlertIcon, CheckIcon, CloseIcon } from "../components/TeacherIcons";
import {
  BuildingIcon,
  CopyIcon,
  ExternalIcon,
  EyeIcon,
  LinkIcon,
  LockIcon,
  SearchIcon,
  ShieldIcon,
  WhatsAppIcon,
  type SettingsIconProps,
} from "./SettingsIcons";
import { settingsCopyFor, type SettingsCopy } from "./settings-copy";
import { settingsRegistry, settingsSectionName } from "./settings-registry";
import {
  buildRegistrationUrl,
  maskPhone,
  tenantStatusLabel,
} from "./settings-utils";
import { countWord } from "@/app/lib/format";
import styles from "./settings.module.css";

const SECTION_IDS = ["identity", "registration", "security"] as const;
type SectionId = (typeof SECTION_IDS)[number];

const SECTION_ICONS: Record<string, ComponentType<SettingsIconProps>> = {
  building: BuildingIcon,
  link: LinkIcon,
  shield: ShieldIcon,
};

type LoadState = "loading" | "ready" | "error";

export default function TeacherSettingsPage() {
  const { token, logout, userName } = useAuth();
  const { lang, t, dir, setLang } = useLang();
  const { theme, setTheme } = useTheme();
  const { motion, setMotion } = useMotionPreference();
  const { open: openCommandPalette } = useCommandPalette();
  const copy: SettingsCopy = settingsCopyFor(lang);

  const [tenant, setTenant] = useState<CurrentTenant | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [sessionCount, setSessionCount] = useState<number | null>(null);
  const [publishedCount, setPublishedCount] = useState<number | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  const [showPhone, setShowPhone] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const [slugCopyState, setSlugCopyState] = useState<
    "idle" | "copied" | "failed"
  >("idle");
  const [announcement, setAnnouncement] = useState("");
  const urlRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeSection, setActiveSection] = useState<SectionId>("identity");
  const [indexIndicator, setIndexIndicator] = useState({ left: 0, width: 0 });
  const indexRef = useRef<HTMLElement | null>(null);

  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const registrationUrl = useMemo(() => {
    if (!tenant) return "";
    return buildRegistrationUrl(origin, tenant.slug);
  }, [origin, tenant]);

  const whatsappHref = useMemo(() => {
    if (!tenant) return "";
    const message = copy.hero.whatsappMessage(tenant.name, registrationUrl);
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }, [copy, registrationUrl, tenant]);

  const load = useCallback(
    async (tok: string) => {
      setLoadState("loading");
      setError(null);

      const [tenantResult, profileResult, sessionsResult, coursesResult] =
        await Promise.allSettled([
          api.getCurrentTenant(tok),
          api.getProfile(tok),
          api.listSessions(tok),
          api.listTeacherCourses(tok),
        ]);

      if (tenantResult.status === "rejected") {
        setLoadState("error");
        setError(copy.states.errorBody);
        return;
      }

      setTenant(tenantResult.value);

      if (profileResult.status === "fulfilled") {
        setProfile(profileResult.value);
      } else {
        setProfile(null);
      }

      if (
        sessionsResult.status === "fulfilled" &&
        Array.isArray(sessionsResult.value)
      ) {
        setSessionCount(sessionsResult.value.length);
      }

      if (coursesResult.status === "fulfilled") {
        const published = coursesResult.value.filter(
          (course) => course.status?.toUpperCase() === "PUBLISHED",
        );
        setPublishedCount(published.length);
      }

      setLoadState("ready");
    },
    [copy],
  );

  useEffect(() => {
    if (!token) return;
    void load(token);
  }, [token, load]);

  useEffect(() => {
    const update = () => {
      setOffline(
        typeof window !== "undefined" &&
          typeof navigator !== "undefined" &&
          !navigator.onLine,
      );
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const prefersReducedMotion = useCallback(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const jumpTo = useCallback(
    (id: string) => {
      const element = document.getElementById(id);
      if (!element) return;
      element.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    },
    [prefersReducedMotion],
  );

  const performCopy = useCallback(async () => {
    if (!registrationUrl) return;
    try {
      await navigator.clipboard.writeText(registrationUrl);
      setCopyState("copied");
      setAnnouncement(copy.actions.copySuccessTitle);
    } catch {
      setCopyState("failed");
      setAnnouncement(copy.actions.copyFailTitle);
      urlRef.current?.focus();
      urlRef.current?.select();
    }
  }, [copy, registrationUrl]);

  useEffect(() => {
    if (copyState !== "copied") return;
    timerRef.current = setTimeout(() => setCopyState("idle"), 2000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [copyState]);

  const copySlug = useCallback(async () => {
    if (!tenant) return;
    try {
      await navigator.clipboard.writeText(tenant.slug);
      setSlugCopyState("copied");
      setAnnouncement(copy.actions.slugCopied);
    } catch {
      setSlugCopyState("failed");
      setAnnouncement(copy.actions.copyFailTitle);
    }
  }, [copy, tenant]);

  const openPublic = useCallback(() => {
    if (tenant)
      window.open(`/teachers/${tenant.slug}`, "_blank", "noopener,noreferrer");
  }, [tenant]);

  const handleShare = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (!tenant) return;
      const message = copy.hero.whatsappMessage(tenant.name, registrationUrl);
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function"
      ) {
        event.preventDefault();
        navigator
          .share({ title: tenant.name, text: message, url: registrationUrl })
          .catch(() => null);
        return;
      }
      window.location.assign(whatsappHref);
    },
    [copy, registrationUrl, tenant, whatsappHref],
  );

  const { registerAction, unregisterAction } = useCommandPalette();

  useEffect(() => {
    const actions: CommandAction[] = [
      {
        id: "settings:identity",
        title: copy.palette.jumpIdentity,
        category: copy.palette.category,
        keywords: ["identity", "space", "name", "slug", "visibility", "رئيسية"],
        perform: () => jumpTo("identity"),
      },
      {
        id: "settings:registration",
        title: copy.palette.jumpRegistration,
        category: copy.palette.category,
        keywords: [
          "registration",
          "signup",
          "register",
          "share",
          "copy",
          "رابط",
        ],
        perform: () => jumpTo("registration"),
      },
      {
        id: "settings:security",
        title: copy.palette.jumpSecurity,
        category: copy.palette.category,
        keywords: [
          "security",
          "session",
          "logout",
          "signout",
          "phone",
          "أمان",
          "جلسة",
        ],
        perform: () => jumpTo("security"),
      },
      {
        id: "settings:copy",
        title: copy.palette.copyRegistration,
        category: copy.palette.category,
        keywords: ["copy", "link", "registration", "نسخ", "رابط"],
        perform: () => void performCopy(),
      },
      {
        id: "settings:open-public",
        title: copy.palette.openPublic,
        category: copy.palette.category,
        keywords: ["open", "public", "page", "teacher", "دليل", "معلم"],
        perform: () => openPublic(),
      },
      {
        id: "settings:sign-out",
        title: copy.palette.signOut,
        category: copy.palette.category,
        description: copy.palette.signOutDescription,
        keywords: ["logout", "signout", "خروج", "سجل"],
        perform: () => logout(),
      },
    ];
    actions.forEach((action) => registerAction(action));
    return () => {
      actions.forEach((action) => unregisterAction(action.id));
    };
  }, [
    copy,
    jumpTo,
    logout,
    openPublic,
    performCopy,
    registerAction,
    unregisterAction,
  ]);

  useEffect(() => {
    if (loadState !== "ready" || !tenant) return;
    const sections = SECTION_IDS.map((id) =>
      document.getElementById(id),
    ).filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0)
          setActiveSection(visible[0].target.id as SectionId);
      },
      { rootMargin: "-96px 0px -60% 0px", threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [loadState, tenant]);

  useEffect(() => {
    const nav = indexRef.current;
    if (!nav) return;
    const link = nav.querySelector<HTMLElement>(
      `[data-settings-index-item="${activeSection}"]`,
    );
    if (!link) return;
    setIndexIndicator({ left: link.offsetLeft, width: link.offsetWidth });
  }, [activeSection, loadState]);

  const visibleRegistrySections = useMemo(
    () => [...settingsRegistry].sort((a, b) => a.order - b.order),
    [],
  );

  const isArabic = lang === "ar";
  const statusLabel = tenant ? tenantStatusLabel(tenant.status, lang) : "";
  const statusUpper = tenant?.status?.toUpperCase() ?? "unknown";
  const teacherName =
    profile?.name ?? userName ?? (isArabic ? "حسابك" : "Your account");
  const phoneValue =
    showPhone && profile?.phone ? profile.phone : maskPhone(profile?.phone);
  const phoneText = phoneValue || copy.rows.valueEmpty;
  const directoryTeacher = useMemo(
    () =>
      t.teacherSpaces.teachers.find(
        (teacher) => teacher.tenantSlug === tenant?.slug,
      ) ?? null,
    [t, tenant],
  );
  const initialOf = (value: string) =>
    Array.from(value).find((char) => /\S/.test(char)) ?? value.slice(0, 1);

  const header = (
    <header className={styles.header}>
      <div className={styles.headerMain}>
        <nav className={styles.breadcrumb} aria-label={copy.breadcrumb.current}>
          <Link href="/teacher">{copy.breadcrumb.dashboard}</Link>
          <span aria-hidden="true"> / </span>
          <span>{copy.breadcrumb.current}</span>
        </nav>
        <h1 className={styles.title}>{copy.title}</h1>
        <p className={styles.notice}>{copy.notice}</p>
      </div>
      <div className={styles.headerAction}>
        <button
          type="button"
          className={styles.commandTrigger}
          onClick={openCommandPalette}
        >
          <SearchIcon size={15} />
          <span>{copy.commandLabel}</span>
          <kbd className={styles.kbd}>Ctrl K</kbd>
        </button>
      </div>
    </header>
  );

  const statusBanner =
    loadState === "ready" && tenant && statusUpper !== "ACTIVE" ? (
      <p className={styles.statusBanner} data-status={statusUpper}>
        <AlertIcon size={16} />
        <span>{statusLabel}</span>
      </p>
    ) : null;

  const index = (
    <nav ref={indexRef} className={styles.index} aria-label={copy.indexAria}>
      <span
        className={styles.indexIndicator}
        aria-hidden="true"
        style={{
          left: `${indexIndicator.left}px`,
          width: `${indexIndicator.width}px`,
        }}
      />
      {visibleRegistrySections.map((section) => {
        const Icon = SECTION_ICONS[section.icon] ?? BuildingIcon;
        return (
          <a
            key={section.id}
            href={`#${section.id}`}
            className={styles.indexLink}
            data-settings-index-item={section.id}
            aria-current={activeSection === section.id ? "location" : undefined}
            onClick={(event) => {
              event.preventDefault();
              jumpTo(section.id);
              window.history.replaceState(null, "", `#${section.id}`);
            }}
          >
            <Icon size={14} />
            {settingsSectionName(section, lang)}
          </a>
        );
      })}
    </nav>
  );

  const skeletonIndex = (
    <nav className={styles.index} aria-hidden="true">
      <span
        className={styles.indexIndicator}
        style={{ left: "0px", width: "0px" }}
      />
      <span className={styles.indexLink} style={{ minHeight: 48 }} />
      <span className={styles.indexLink} style={{ minHeight: 48 }} />
      <span className={styles.indexLink} style={{ minHeight: 48 }} />
    </nav>
  );

  const skeletonLedger = (
    <div className={styles.skeletonLedger} aria-hidden="true">
      {visibleRegistrySections.map((section) => (
        <div key={section.id} className={styles.skeletonSection}>
          <div className={styles.row}>
            <span className={styles.rowLabel} />
            <span className={styles.rowValue} />
            <span className={styles.rowEnd} />
          </div>
        </div>
      ))}
    </div>
  );

  const sections = (
    <>
      {visibleRegistrySections.some((section) => section.id === "identity") ? (
        <section
          id="identity"
          className={styles.section}
          aria-labelledby="teacher-settings-space"
        >
          <header className={styles.sectionHead}>
            <span className={styles.sectionIcon}>
              <BuildingIcon size={18} />
            </span>
            <div>
              <h2 className={styles.sectionTitle} id="teacher-settings-space">
                {copy.section.identity.title}
              </h2>
              <p className={styles.sectionLead}>{copy.section.identity.lead}</p>
            </div>
          </header>

          <dl className={styles.ledger}>
            <div className={styles.row}>
              <dt className={styles.rowLabel}>{copy.rows.spaceName}</dt>
              <dd className={styles.rowValue}>
                <bdi>{tenant?.name}</bdi>
              </dd>
              <div className={styles.rowEnd}>
                <span className={styles.visibilityTag} data-visibility="public">
                  <EyeIcon size={12} />
                  {copy.visibility.public}
                </span>
              </div>
            </div>
            <div className={styles.row}>
              <dt className={styles.rowLabel}>{copy.rows.slug}</dt>
              <dd className={styles.rowValue}>
                <bdi dir="ltr" className={styles.rowMono}>
                  {tenant?.slug}
                </bdi>
              </dd>
              <div className={styles.rowEnd}>
                <button
                  type="button"
                  className={styles.tagAction}
                  onClick={() => void copySlug()}
                  aria-label={copy.actions.copySlug}
                >
                  {slugCopyState === "copied" ? (
                    <CheckIcon size={14} />
                  ) : (
                    <CopyIcon size={14} />
                  )}
                  <span>
                    {slugCopyState === "copied"
                      ? copy.actions.slugCopied
                      : copy.actions.copySlug}
                  </span>
                </button>
                <span className={styles.visibilityTag} data-visibility="public">
                  <EyeIcon size={12} />
                  {copy.visibility.public}
                </span>
              </div>
            </div>
            <div className={styles.row}>
              <dt className={styles.rowLabel}>{copy.rows.status}</dt>
              <dd className={styles.rowValue}>
                <span className={styles.statusChip} data-status={statusUpper}>
                  {statusUpper === "ACTIVE" ? (
                    <CheckIcon size={13} />
                  ) : (
                    <AlertIcon size={13} />
                  )}
                  {statusLabel}
                </span>
              </dd>
            </div>
          </dl>

          <a
            className={styles.publicLink}
            href={`/teachers/${tenant?.slug}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {copy.actions.openPublic}
            <ExternalIcon size={14} />
          </a>
        </section>
      ) : null}

      {visibleRegistrySections.some(
        (section) => section.id === "registration",
      ) ? (
        <section
          id="registration"
          className={styles.section}
          aria-labelledby="teacher-settings-registration"
        >
          <header className={styles.sectionHead}>
            <span className={styles.sectionIcon}>
              <LinkIcon size={18} />
            </span>
            <div>
              <h2
                className={styles.sectionTitle}
                id="teacher-settings-registration"
              >
                {copy.section.registration.title}
              </h2>
              <p className={styles.sectionLead}>
                {copy.section.registration.lead}
              </p>
            </div>
          </header>

          <div className={styles.hero}>
            <label
              className={styles.urlLabel}
              htmlFor="teacher-settings-registration-url"
            >
              {copy.hero.urlLabel}
            </label>
            <input
              ref={urlRef}
              id="teacher-settings-registration-url"
              className={styles.urlInput}
              type="text"
              readOnly
              dir="ltr"
              value={registrationUrl}
              onFocus={(event) => {
                event.currentTarget.select();
              }}
            />
            <div className={styles.heroActions}>
              <button
                type="button"
                className={styles.primary}
                onClick={() => void performCopy()}
              >
                {copyState === "copied" ? (
                  <CheckIcon size={15} />
                ) : (
                  <CopyIcon size={15} />
                )}
                {copyState === "copied"
                  ? copy.hero.copyDone
                  : copy.hero.copyLabel}
              </button>
              <button
                type="button"
                className={styles.secondary}
                onClick={handleShare}
              >
                <WhatsAppIcon size={15} />
                {copy.hero.shareLabel}
              </button>
            </div>
            <p className={styles.copyStatus} role="status" aria-live="polite">
              {announcement}
            </p>
            {copyState === "failed" ? (
              <p className={styles.copyHint}>{copy.hero.copyFailed}</p>
            ) : null}
            <p className={styles.heroHint}>{copy.hero.shareHint}</p>
          </div>
        </section>
      ) : null}

      {visibleRegistrySections.some((section) => section.id === "security") ? (
        <section
          id="security"
          className={styles.section}
          aria-labelledby="teacher-settings-account"
        >
          <header className={styles.sectionHead}>
            <span className={styles.sectionIcon}>
              <ShieldIcon size={18} />
            </span>
            <div>
              <h2 className={styles.sectionTitle} id="teacher-settings-account">
                {copy.section.security.title}
              </h2>
              <p className={styles.sectionLead}>{copy.section.security.lead}</p>
            </div>
          </header>

          <dl className={styles.ledger}>
            <div className={styles.row}>
              <dt className={styles.rowLabel}>{copy.rows.teacherName}</dt>
              <dd className={styles.rowValue}>
                <bdi>{teacherName}</bdi>
              </dd>
            </div>
            <div className={styles.row}>
              <dt className={styles.rowLabel}>{copy.rows.phone}</dt>
              <dd className={styles.rowValue} dir="ltr">
                {phoneText}
              </dd>
              <div className={styles.rowEnd}>
                {profile?.phone ? (
                  <button
                    type="button"
                    className={styles.tagAction}
                    onClick={() => setShowPhone((value) => !value)}
                    aria-pressed={showPhone}
                  >
                    {showPhone ? (
                      <CloseIcon size={13} />
                    ) : (
                      <CheckIcon size={13} />
                    )}
                    <span>
                      {showPhone
                        ? copy.actions.hidePhone
                        : copy.actions.showPhone}
                    </span>
                  </button>
                ) : null}
                <span
                  className={styles.visibilityTag}
                  data-visibility="private"
                >
                  <LockIcon size={12} />
                  {copy.visibility.private}
                </span>
              </div>
            </div>
            {sessionCount !== null ? (
              <div className={styles.row}>
                <dt className={styles.rowLabel}>{copy.rows.sessions}</dt>
                <dd className={styles.rowValue}>
                  {sessionCount}{" "}
                  {sessionCount === 1
                    ? copy.rows.valueSessions
                    : copy.rows.valueSessionsMany}
                </dd>
                <div className={styles.rowEnd}>
                  <span
                    className={styles.visibilityTag}
                    data-visibility="private"
                  >
                    <LockIcon size={12} />
                    {copy.visibility.private}
                  </span>
                </div>
              </div>
            ) : null}
            <div className={styles.row}>
              <dt className={styles.rowLabel}>{copy.rows.theme}</dt>
              <dd className={styles.rowValue}>
                <span
                  style={{ display: "inline-flex", gap: 8, flexWrap: "wrap" }}
                >
                  <button
                    type="button"
                    className={styles.tagAction}
                    aria-pressed={theme === "dark"}
                    onClick={() => setTheme("dark")}
                  >
                    <span>{copy.actions.themeDark}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.tagAction}
                    aria-pressed={theme === "light"}
                    onClick={() => setTheme("light")}
                  >
                    <span>{copy.actions.themeLight}</span>
                  </button>
                </span>
              </dd>
              <div className={styles.rowEnd}>
                <span
                  className={styles.visibilityTag}
                  data-visibility="private"
                >
                  <LockIcon size={12} />
                  {copy.visibility.private}
                </span>
              </div>
            </div>
            <div className={styles.row}>
              <dt className={styles.rowLabel}>{copy.rows.language}</dt>
              <dd className={styles.rowValue}>
                <span
                  style={{ display: "inline-flex", gap: 8, flexWrap: "wrap" }}
                >
                  <button
                    type="button"
                    className={styles.tagAction}
                    aria-pressed={lang === "ar"}
                    onClick={() => setLang("ar")}
                  >
                    <span>العربية</span>
                  </button>
                  <button
                    type="button"
                    className={styles.tagAction}
                    aria-pressed={lang === "en"}
                    onClick={() => setLang("en")}
                  >
                    <span>English</span>
                  </button>
                </span>
              </dd>
            </div>
            <div className={styles.row}>
              <dt className={styles.rowLabel}>{copy.rows.motion}</dt>
              <dd className={styles.rowValue}>
                <span
                  style={{ display: "inline-flex", gap: 8, flexWrap: "wrap" }}
                >
                  <button
                    type="button"
                    className={styles.tagAction}
                    aria-pressed={motion === "system"}
                    onClick={() => setMotion("system")}
                  >
                    <span>{copy.actions.motionSystem}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.tagAction}
                    aria-pressed={motion === "reduce"}
                    onClick={() => setMotion("reduce")}
                  >
                    <span>{copy.actions.motionReduce}</span>
                  </button>
                </span>
              </dd>
            </div>
          </dl>

          <p className={styles.note}>{copy.actions.logoutHint}</p>
          <LogoutButton className={styles.logout} />
        </section>
      ) : null}

      {tenant ? (
        <aside className={styles.side}>
          <p className={styles.sideEyebrow}>{copy.preview.eyebrow}</p>
          {directoryTeacher ? (
            <TeacherCard
              slug={directoryTeacher.slug}
              subject={directoryTeacher.subject}
              teacherName={directoryTeacher.name}
              focusAreas={directoryTeacher.focus}
              tagline={directoryTeacher.tagline}
              stage={directoryTeacher.stage}
              openLabel={statusLabel}
              meta={
                publishedCount !== null
                  ? countWord(publishedCount, lang, "course")
                  : undefined
              }
              enter={t.teacherSpaces.enter}
              arrow={lang === "ar" ? "←" : "→"}
            />
          ) : null}
          <p className={styles.sideCaption}>{copy.preview.caption}</p>
        </aside>
      ) : null}
    </>
  );

  return (
    <div className={styles.page} dir={dir} lang={lang}>
      {offline && loadState === "ready" ? (
        <p className={styles.offlineBanner} role="status">
          {copy.offline}
        </p>
      ) : null}
      {statusBanner}

      {header}

      {loadState === "loading"
        ? skeletonIndex
        : loadState === "ready"
          ? index
          : null}

      {loadState === "error" ? (
        <div className={styles.errorCard} role="alert">
          <h2 className={styles.errorTitle}>{copy.states.errorTitle}</h2>
          <p className={styles.errorBody}>{error ?? copy.states.errorBody}</p>
          <button
            type="button"
            className={styles.primary}
            onClick={() => token && void load(token)}
          >
            {copy.states.errorRetry}
          </button>
        </div>
      ) : null}

      {loadState !== "error" ? (
        tenant ? (
          <div className={styles.body}>{sections}</div>
        ) : (
          <div className={styles.skeletonLedger} aria-busy="true">
            {visibleRegistrySections.map((section) => (
              <div key={section.id} className={styles.skeletonSection}>
                <div className={styles.row}>
                  <span className={styles.rowLabel} />
                  <span className={styles.rowValue} />
                  <span className={styles.rowEnd} />
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {loadState === "ready" && tenant ? (
        <div className={styles.mobileSummary} data-desktop-hidden="true">
          <span className={styles.summaryMonogram} aria-hidden="true">
            {initialOf(tenant.name)}
          </span>
          <div className={styles.summaryText}>
            <strong>
              <bdi>{tenant.name}</bdi>
            </strong>
            <span>{statusLabel}</span>
          </div>
          <Link
            className={styles.secondary}
            href={`/teachers/${tenant.slug}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {copy.preview.openLabel}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
