import { useLang } from "@/app/components/landing/i18n";
import { catalogCopy } from "../lib/copy";

export function ProgressRing({
  pct,
  label,
  size = 36,
}: {
  pct: number;
  label?: string;
  size?: number;
}) {
  const { lang } = useLang();
  const copy = catalogCopy(lang);
  const value = Math.max(0, Math.min(100, Math.round(pct)));
  const r = 11;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - value / 100);
  const numberLocale = lang === "ar" ? "ar-EG" : "en";
  const display = value.toLocaleString(numberLocale);
  const aria = `${label ?? copy.progress} ${display}${lang === "ar" ? "٪" : "%"}`;
  return (
    <span className="cat-ring" style={{ width: size, height: size }} aria-label={aria} role="img">
      <svg viewBox="0 0 28 28" width={size} height={size} aria-hidden="true">
        <circle className="cat-ring-track" cx="14" cy="14" r={r} />
        <circle
          className="cat-ring-fill"
          cx="14"
          cy="14"
          r={r}
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="cat-ring-text">{display}</span>
    </span>
  );
}
