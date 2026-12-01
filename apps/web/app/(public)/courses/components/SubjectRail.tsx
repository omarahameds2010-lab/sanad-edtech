import type { CSSProperties } from "react";
import type { CatalogFacetValue } from "@/app/lib/api";
import { useLang } from "@/app/components/landing/i18n";
import { catalogCopy } from "../lib/copy";
import { subjectMeta } from "../lib/registry";
import { SubjectGlyph } from "./SubjectGlyph";

export function SubjectRail({
  subjects,
  active,
  total,
  onSelect,
}: {
  subjects: CatalogFacetValue[];
  active: string;
  total: number;
  onSelect: (subject: string) => void;
}) {
  const { lang } = useLang();
  const copy = catalogCopy(lang);
  const numberLocale = lang === "ar" ? "ar-EG" : "en";

  return (
    <nav className="cat-subject-rail" aria-label={copy.subjects}>
      <div className="cat-subject-track">
        <button
          type="button"
          className={`cat-subject-chip${!active ? " is-active" : ""}`}
          aria-pressed={!active}
          onClick={() => onSelect("")}
        >
          <SubjectGlyph icon="other" size={15} />
          <span>{copy.allSubjects}</span>
          <span className="cat-chip-count">{total.toLocaleString(numberLocale)}</span>
        </button>
        {subjects.map((s) => {
          const meta = subjectMeta(s.value);
          const label = lang === "ar" ? meta.labelAr : meta.labelEn;
          return (
            <button
              key={s.value}
              type="button"
              className={`cat-subject-chip${active === s.value ? " is-active" : ""}`}
              aria-pressed={active === s.value}
              style={{ "--cat-accent": meta.accent, "--cat-soft": meta.accentSoft } as CSSProperties}
              onClick={() => onSelect(s.value)}
            >
              <SubjectGlyph icon={meta.icon} size={15} />
              <span>{label}</span>
              <span className="cat-chip-count">{s.count.toLocaleString(numberLocale)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
