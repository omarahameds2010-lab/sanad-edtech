import type { CSSProperties } from "react";

export type SanadMarkAccent = "emerald" | "gold" | "none";

export interface SanadMarkProps {
  /** Mark height in px. Width follows the 7:6 architectural grid. */
  height?: number;
  /** Apex node colour: Emerald (#10B981), Antique Gold (#C8A45C) or currentColor. */
  accent?: SanadMarkAccent;
  className?: string;
  style?: CSSProperties;
  /** Accessible label. Pass "" when the mark is decorative. */
  title?: string;
}

const ACCENT: Record<SanadMarkAccent, string> = {
  emerald: "#10B981",
  gold: "#C8A45C",
  none: "currentColor",
};

/**
 * SANAD brand symbol — the interlocking modular "S" on a 7 × 6 isometric grid.
 *
 * Structural foundation (cantilevers, pier, cube ring and plinth) renders in
 * currentColor so light/dark surfaces only change one CSS colour. The elevated
 * apex node is the intelligence accent.
 */
export default function SanadMark({
  height = 28,
  accent = "emerald",
  className,
  style,
  title = "SANAD",
}: SanadMarkProps) {
  const decorative = title === "";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 70 60"
      width={(height * 7) / 6}
      height={height}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative ? true : undefined}
      focusable="false"
      className={className}
      style={{ display: "block", flexShrink: 0, ...style }}
    >
      {/* Elevated apex node */}
      <path d="M40 0H60L70 10H50L40 0Z" fill={ACCENT[accent]} />
      {/* Upper cantilevered beams + vertical pier */}
      <path
        d="M20 10H55V20H65L55 30V40H45V30H20L30 20H10L20 10Z"
        fill="currentColor"
      />
      {/* Lower cube ring with negative-space core + foundation plinth */}
      <path
        d="M0 30H20L30 40V50H35L45 60H10L0 50V30ZM10 40V50H20V40H10Z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}
