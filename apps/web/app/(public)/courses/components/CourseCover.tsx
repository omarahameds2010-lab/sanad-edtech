import { useState, type CSSProperties } from "react";
import type { SubjectIconKey, SubjectMeta } from "../lib/registry";
import { SubjectGlyph } from "./SubjectGlyph";

function patternNodes(icon: SubjectIconKey) {
  switch (icon) {
    case "math":
      return (
        <>
          <path d="M0 30h120M0 60h120M0 90h120M30 0v120M60 0v120M90 0v120" stroke="currentColor" strokeWidth="0.6" opacity="0.35" fill="none" />
          <circle cx="30" cy="30" r="2.5" fill="currentColor" opacity="0.4" />
          <circle cx="90" cy="90" r="2.5" fill="currentColor" opacity="0.4" />
        </>
      );
    case "science":
    case "physics":
    case "chemistry":
    case "biology":
      return (
        <>
          <circle cx="60" cy="60" r="28" stroke="currentColor" strokeWidth="0.8" opacity="0.3" fill="none" />
          <circle cx="60" cy="60" r="50" stroke="currentColor" strokeWidth="0.6" opacity="0.22" fill="none" />
          <ellipse cx="60" cy="60" rx="50" ry="22" stroke="currentColor" strokeWidth="0.6" opacity="0.25" fill="none" transform="rotate(45 60 60)" />
        </>
      );
    case "english":
      return (
        <>
          <path d="M14 18l16-16M54 58l16-16M94 98l16-16M14 58l16-16M54 98l16-16" stroke="currentColor" strokeWidth="1.4" opacity="0.3" fill="none" />
        </>
      );
    case "cs":
      return (
        <>
          <path d="M18 24l-8 8 8 8M42 56l-8 8 8 8M66 88l-8 8 8 8M30 24h20M70 56h20M110 88h10" stroke="currentColor" strokeWidth="0.9" opacity="0.3" fill="none" />
        </>
      );
    default:
      return (
        <>
          <path d="M20 25c14-14 44-14 58 0M20 60c14-14 44-14 58 0M20 95c14-14 44-14 58 0" stroke="currentColor" strokeWidth="1" opacity="0.28" fill="none" />
          <circle cx="95" cy="22" r="4" fill="currentColor" opacity="0.25" />
        </>
      );
  }
}

function arabicDigitToLatin(numeral: string): string {
  return numeral
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
}

export function CourseCover({
  subject,
  numeral,
  gradeLabel,
  levelLabel,
  lang,
  thumbnailUrl,
  title,
  loading = "lazy",
}: {
  subject: SubjectMeta;
  numeral: string;
  gradeLabel?: string | null;
  levelLabel?: string | null;
  lang: "ar" | "en";
  thumbnailUrl?: string | null;
  title: string;
  loading?: "lazy" | "eager";
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const style = {
    "--cat-accent": subject.accent,
    "--cat-soft": subject.accentSoft,
  } as CSSProperties;
  const shownNumeral = lang === "ar" ? numeral : arabicDigitToLatin(numeral);
  const subjectLabel = lang === "ar" ? subject.labelAr : subject.labelEn;

  return (
    <div className="cat-cover" style={style}>
      {thumbnailUrl && !imageFailed ? (
        // Server-provided raster is optional; generated CSS/SVG cover is always underneath.
        <img
          className="cat-cover-image"
          src={thumbnailUrl}
          alt=""
          loading={loading}
          style={{ objectFit: "cover", objectPosition: "center" }}
          onError={() => setImageFailed(true)}
        />
      ) : null}
      <svg className="cat-cover-pattern" viewBox="0 0 120 120" preserveAspectRatio="none" aria-hidden="true">
        {patternNodes(subject.icon)}
      </svg>
      <span className="cat-cover-numeral" aria-hidden="true">{shownNumeral}</span>
      <span className="cat-cover-badge">
        <SubjectGlyph icon={subject.icon} size={14} />
        <span>{subjectLabel}</span>
      </span>
      {levelLabel ? <span className="cat-cover-level">{levelLabel}</span> : null}
      <span className="cat-cover-title-hidden" aria-hidden="true">{title}</span>
      {gradeLabel ? <span className="cat-cover-grade">{gradeLabel}</span> : null}
    </div>
  );
}
