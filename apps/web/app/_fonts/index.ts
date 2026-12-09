import localFont from "next/font/local";

/**
 * The Arabic type system — four voices, one identity.
 *
 * Fustat    → interface, controls, notifications, tables (the workhorse).
 * Amiri     → long-form reading: lesson prose, questions, assignment answers.
 * Aref Ruqaa→ signature moments only: teacher name, hero, certificate name.
 * Reem Kufi → small display: section labels, course titles, chips.
 *
 * No per-page fonts. A screen may use two roles, never four at random.
 */
export const fustat = localFont({
  src: [
    {
      path: "./Fustat-Variable.woff2",
      weight: "200 800",
      style: "normal",
    },
  ],
  variable: "--font-ui",
  display: "swap",
  preload: true,
  fallback: ["IBM Plex Sans Arabic", "Noto Sans Arabic", "system-ui", "sans-serif"],
});

export const amiri = localFont({
  src: [
    { path: "./Amiri-Regular.woff2", weight: "400", style: "normal" },
    { path: "./Amiri-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-reading",
  display: "swap",
  preload: false,
  fallback: ["Noto Naskh Arabic", "Traditional Arabic", "serif"],
});

export const arefRuqaa = localFont({
  src: [
    { path: "./ArefRuqaa-Regular.woff2", weight: "400", style: "normal" },
    { path: "./ArefRuqaa-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-display",
  display: "swap",
  preload: false,
  fallback: ["Amiri", "serif"],
});

export const reemKufi = localFont({
  src: [
    {
      path: "./ReemKufi-Variable.woff2",
      weight: "400 700",
      style: "normal",
    },
  ],
  variable: "--font-accent",
  display: "swap",
  preload: false,
  fallback: ["Fustat", "system-ui", "sans-serif"],
});
