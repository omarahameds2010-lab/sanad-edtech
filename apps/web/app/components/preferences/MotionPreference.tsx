"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  MOTION_ATTRIBUTE,
  MOTION_STORAGE_KEY,
  normalizeMotion,
  type MotionPreference,
} from "@/app/lib/preferences";

interface MotionCtx {
  motion: MotionPreference;
  setMotion: (value: MotionPreference) => void;
}

const Ctx = createContext<MotionCtx>({
  motion: "system",
  setMotion: () => {},
});

export function useMotionPreference(): MotionCtx {
  return useContext(Ctx);
}

const STYLE_ID = "sanad-motion-preference";

/**
 * Kept in one injected rule instead of globals.css so the preference stays
 * self-contained: setting `data-motion="reduce"` collapses every animation
 * and transition on the page.
 */
const REDUCE_CSS = `html[${MOTION_ATTRIBUTE}="reduce"] *, html[${MOTION_ATTRIBUTE}="reduce"] *::before, html[${MOTION_ATTRIBUTE}="reduce"] *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }`;

function ensureStyle() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = REDUCE_CSS;
  document.head.appendChild(style);
}

export function MotionPreferenceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [motion, setMotionState] = useState<MotionPreference>("system");

  useEffect(() => {
    let stored: MotionPreference = "system";
    try {
      stored = normalizeMotion(window.localStorage.getItem(MOTION_STORAGE_KEY));
    } catch {
      // Storage unavailable: follow the system default for this visit.
    }
    setMotionState(stored);
    document.documentElement.setAttribute(MOTION_ATTRIBUTE, stored);
    ensureStyle();
  }, []);

  const setMotion = useCallback((next: MotionPreference) => {
    const value = normalizeMotion(next);
    setMotionState(value);
    document.documentElement.setAttribute(MOTION_ATTRIBUTE, value);
    ensureStyle();
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, value);
    } catch {
      // The in-memory choice still applies for this visit.
    }
  }, []);

  return <Ctx.Provider value={{ motion, setMotion }}>{children}</Ctx.Provider>;
}
