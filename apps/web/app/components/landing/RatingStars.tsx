import { useId } from "react";
import type { TestimonialsLang } from "./testimonials-copy";
import { testimonialsCopyFor } from "./testimonials-copy";

const STAR_PATH =
  "M12 2.2 14.9 8.2 21.5 9.1 16.7 13.7 17.9 20.3 12 17.1 6.1 20.3 7.3 13.7 2.5 9.1 9.1 8.2Z";

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

/** Inline SVG rating. Read-only; not color-only; partial fills are clipped. */
export function RatingStars({
  value,
  lang = "ar",
  size = 18,
  label,
  ariaHidden = false,
}: {
  value: number;
  lang?: TestimonialsLang;
  size?: number;
  label?: string;
  ariaHidden?: boolean;
}) {
  const copy = testimonialsCopyFor(lang);
  const safeValue = clamp01(value / 5) * 5;
  const isRtl = lang === "ar";
  const reactId = useId();
  const idBase = reactId.replace(/:/g, "");
  const accessibleLabel = label ?? copy.starAria.replace("{value}", formatRating(value, lang));

  return (
    <span
      className="lp-rating-stars"
      role={ariaHidden ? undefined : "img"}
      aria-label={ariaHidden ? undefined : accessibleLabel}
      aria-hidden={ariaHidden ? true : undefined}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "2px",
        color: "var(--rating-amber, #a35000)",
        lineHeight: 1,
        flex: "0 0 auto",
        ["--star-size" as string]: `${size}px`,
      }}
    >
      {Array.from({ length: 5 }).map((_, i) => {
        const fillAmount = clamp01(safeValue - i); // 0, .5, 1...
        const clipId = `${idBase}-star-${i}`;
        const fillWidth = 24 * fillAmount;
        const clipX = isRtl ? 24 - fillWidth : 0;
        return (
          <svg
            key={i}
            className="lp-rating-star"
            viewBox="0 0 24 24"
            width={size}
            height={size}
            direction={isRtl ? "rtl" : "ltr"}
            aria-hidden="true"
            style={{ display: "block", flex: "0 0 auto" }}
          >
            <defs>
              <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
                <rect x={clipX} y={0} width={fillWidth} height={24} />
              </clipPath>
            </defs>
            {/* outline always present -> filled vs outline is not color-only */}
            <path d={STAR_PATH} fill="none" stroke="currentColor" strokeWidth={1.4} />
            <path d={STAR_PATH} fill="currentColor" stroke="none" clipPath={`url(#${clipId})`} />
          </svg>
        );
      })}
    </span>
  );
}

function formatRating(value: number, lang: TestimonialsLang): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(clamp01(value / 5) * 5);
}
