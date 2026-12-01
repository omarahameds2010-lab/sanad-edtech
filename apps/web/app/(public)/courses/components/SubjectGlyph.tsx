import type { CSSProperties } from "react";
import type { SubjectIconKey } from "../lib/registry";

export function SubjectGlyph({
  icon,
  className = "",
  size = 18,
}: {
  icon: SubjectIconKey;
  className?: string;
  size?: number;
}) {
  const style: CSSProperties = { width: size, height: size };
  return (
    <svg
      className={className}
      style={style}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {glyph(icon)}
    </svg>
  );
}

function glyph(icon: SubjectIconKey) {
  switch (icon) {
    case "arabic":
      return (
        <>
          <path d="M5 18c3-10 8-11 14-6" />
          <path d="M6 18h12" />
          <circle cx="9" cy="8.5" r="1" fill="currentColor" stroke="none" />
        </>
      );
    case "math":
      return (
        <>
          <path d="M5 12h14" />
          <path d="M12 5v14" />
          <path d="M5.5 7.5h2M16.5 16.5h2" />
        </>
      );
    case "science":
      return (
        <>
          <path d="M9 3v6.5L5.5 17A2 2 0 0 0 7.2 20h9.6a2 2 0 0 0 1.7-3L15 9.5V3" />
          <path d="M8 3h8M8.5 14h7" />
          <circle cx="11" cy="16" r="1" fill="currentColor" stroke="none" />
        </>
      );
    case "physics":
      return (
        <>
          <circle cx="12" cy="12" r="2.2" />
          <ellipse cx="12" cy="12" rx="9" ry="4" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(60 12 12)" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(120 12 12)" />
        </>
      );
    case "chemistry":
      return (
        <>
          <path d="M10 3v5.5L5.5 17A2 2 0 0 0 7.2 20h9.6a2 2 0 0 0 1.7-3L14 8.5V3" />
          <path d="M9 3h6M8.5 14h7" />
          <path d="M11 12l2-2 2 2-2 2z" />
        </>
      );
    case "biology":
      return (
        <>
          <path d="M5 19c0-8 6-13 14-13-1 8-6 13-14 13z" />
          <path d="M5 19C9 14 13 11 19 6" />
        </>
      );
    case "english":
      return (
        <>
          <path d="M6 18L12 6l6 12" />
          <path d="M8.5 14h7" />
        </>
      );
    case "cs":
      return (
        <>
          <path d="M9 6l-5 6 5 6" />
          <path d="M15 6l5 6-5 6" />
          <path d="M13.5 4l-3 16" />
        </>
      );
    default:
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 8.5v7M8.5 12h7" />
        </>
      );
  }
}
