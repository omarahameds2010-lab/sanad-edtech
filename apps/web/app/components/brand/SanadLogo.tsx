import type { CSSProperties } from "react";
import SanadMark, { type SanadMarkAccent } from "./SanadMark";

export type SanadLogoColor = "ink" | "ivory";
export type SanadLogoVariant = "horizontal" | "stacked";

export interface SanadLogoProps {
  variant?: SanadLogoVariant;
  /** Canvas-aware palette: ink on Warm Ivory, ivory on Obsidian. */
  color?: SanadLogoColor;
  accent?: SanadMarkAccent;
  /** Symbol height in px; the wordmark and descriptor scale with it. */
  size?: number;
  showDescriptor?: boolean;
  descriptor?: string;
  className?: string;
  style?: CSSProperties;
}

const PALETTE: Record<SanadLogoColor, { word: string; descriptor: string }> = {
  ink: { word: "#0B0F0E", descriptor: "#5A625E" },
  ivory: { word: "#F4EFE3", descriptor: "rgba(244, 239, 227, 0.64)" },
};

const WORD_FONT =
  "'Inter', 'Helvetica Neue', 'Segoe UI', Arial, system-ui, sans-serif";

/**
 * SANAD corporate lockup — the architectural symbol with the tracked SANAD
 * wordmark and the EDUCATION & AI TECHNOLOGY descriptor.
 *
 * Always laid out left-to-right (symbol left, wordmark right) even inside RTL
 * pages, matching the identity specification.
 */
export default function SanadLogo({
  variant = "horizontal",
  color = "ink",
  accent = "emerald",
  size,
  showDescriptor = true,
  descriptor = "EDUCATION & AI TECHNOLOGY",
  className,
  style,
}: SanadLogoProps) {
  const stacked = variant === "stacked";
  const markSize = size ?? (stacked ? 48 : 30);
  const palette = PALETTE[color];
  const wordSize = stacked ? markSize * 0.62 : markSize * 0.68;
  const descriptorSize = Math.max(6.5, wordSize * 0.34);
  const gap = stacked ? markSize * 0.16 : markSize * 0.26;

  return (
    <span
      dir="ltr"
      className={`sanad-lockup sanad-lockup--${variant}${
        className ? ` ${className}` : ""
      }`}
      style={{
        display: "inline-flex",
        flexDirection: stacked ? "column" : "row",
        alignItems: "center",
        justifyContent: "center",
        gap,
        color: palette.word,
        lineHeight: 1,
        textAlign: stacked ? "center" : "left",
        ...style,
      }}
    >
      <SanadMark height={markSize} accent={accent} title="" />
      <span
        style={{
          display: "inline-flex",
          flexDirection: "column",
          alignItems: stacked ? "center" : "flex-start",
          gap: Math.max(3, descriptorSize * 0.55),
          minWidth: 0,
        }}
      >
        <span
          className="sanad-lockup__word"
          style={{
            fontFamily: WORD_FONT,
            fontSize: wordSize,
            fontWeight: 700,
            letterSpacing: "0.18em",
            lineHeight: 1,
            color: palette.word,
            whiteSpace: "nowrap",
          }}
        >
          SANAD
        </span>
        {showDescriptor && (
          <span
            className="sanad-lockup__descriptor"
            style={{
              fontFamily: WORD_FONT,
              fontSize: descriptorSize,
              fontWeight: 600,
              letterSpacing: "0.22em",
              lineHeight: 1,
              color: palette.descriptor,
              whiteSpace: "nowrap",
            }}
          >
            {descriptor}
          </span>
        )}
      </span>
    </span>
  );
}
