import { useCallback, useEffect, useRef, useState } from "react";
import { useLang } from "@/app/components/landing/i18n";
import type { CatalogFacetValue, CatalogTeacherFacet } from "@/app/lib/api";
import { catalogCopy } from "../lib/copy";
import { gradeLabel, levelLabel, termLabel, languageLabel } from "../lib/registry";
import {
  activeFilterCount,
  CATALOG_FILTER_KEYS,
  type CatalogFilterKey,
  type CatalogFilters,
  type CatalogSort,
  type CatalogView,
} from "../lib/catalog";

interface FilterOptions {
  grades: CatalogFacetValue[];
  teachers: CatalogTeacherFacet[];
  terms: CatalogFacetValue[];
  levels: CatalogFacetValue[];
  languages: CatalogFacetValue[];
  priceCounts: { free: number; paid: number };
}

export function FilterBar({
  filters,
  options,
  resultCount,
  onChange,
  onClear,
}: {
  filters: CatalogFilters;
  options: FilterOptions;
  resultCount: number;
  onChange: (patch: Partial<CatalogFilters>, mode?: "push" | "replace") => void;
  onClear: () => void;
}) {
  const { lang } = useLang();
  const copy = catalogCopy(lang);
  const [sheetOpen, setSheetOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const activeCount = activeFilterCount(filters);
  const numberLocale = lang === "ar" ? "ar-EG" : "en";

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (sheetOpen && !d.open) d.showModal();
    if (!sheetOpen && d.open) d.close();
  }, [sheetOpen]);

  const closeSheet = useCallback(() => setSheetOpen(false), []);

  function set<K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]) {
    onChange({ [key]: value } as Partial<CatalogFilters>, "push");
  }

  function renderFields(prefix: string) {
    return (
      <div className="cat-filter-fields">
        {options.grades.length > 1 ? (
          <label className="cat-filter">
            <span>{copy.grade}</span>
            <select value={filters.grade} onChange={(e) => set("grade", e.target.value)}>
              <option value="">{copy.all}</option>
              {options.grades.map((g) => <option key={g.value} value={g.value}>{gradeLabel(g.value, lang) ?? g.value} ({g.count})</option>)}
            </select>
          </label>
        ) : null}

        {options.teachers.length > 1 ? (
          <label className="cat-filter">
            <span>{copy.teacher}</span>
            <select value={filters.teacher} onChange={(e) => set("teacher", e.target.value)}>
              <option value="">{copy.all}</option>
              {options.teachers.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.count})</option>)}
            </select>
          </label>
        ) : null}

        {options.priceCounts.free > 0 && options.priceCounts.paid > 0 ? (
          <label className="cat-filter">
            <span>{copy.price}</span>
            <select value={filters.price} onChange={(e) => set("price", e.target.value as CatalogFilters["price"])}>
              <option value="">{copy.all}</option>
              <option value="free">{copy.free} ({options.priceCounts.free})</option>
              <option value="paid">{copy.paid} ({options.priceCounts.paid})</option>
            </select>
          </label>
        ) : null}

        {options.terms.length > 0 ? (
          <label className="cat-filter">
            <span>{copy.term}</span>
            <select value={filters.term} onChange={(e) => set("term", e.target.value)}>
              <option value="">{copy.all}</option>
              {options.terms.map((t) => <option key={t.value} value={t.value}>{termLabel(t.value, lang) ?? t.value} ({t.count})</option>)}
            </select>
          </label>
        ) : null}

        {options.levels.length > 1 ? (
          <label className="cat-filter">
            <span>{copy.level}</span>
            <select value={filters.level} onChange={(e) => set("level", e.target.value)}>
              <option value="">{copy.all}</option>
              {options.levels.map((l) => <option key={l.value} value={l.value}>{levelLabel(l.value, lang) ?? l.value} ({l.count})</option>)}
            </select>
          </label>
        ) : null}

        {options.languages.length > 1 ? (
          <label className="cat-filter">
            <span>{copy.language}</span>
            <select value={filters.language} onChange={(e) => set("language", e.target.value)}>
              <option value="">{copy.all}</option>
              {options.languages.map((l) => <option key={l.value} value={l.value}>{languageLabel(l.value, lang)} ({l.count})</option>)}
            </select>
          </label>
        ) : null}

        <label className="cat-filter">
          <span>{copy.sort}</span>
          <select value={filters.sort} onChange={(e) => set("sort", e.target.value as CatalogSort)}>
            <option value="newest">{copy.sortNewest}</option>
            <option value="oldest">{copy.sortOldest}</option>
            <option value="price-asc">{copy.sortPriceAsc}</option>
            <option value="price-desc">{copy.sortPriceDesc}</option>
            <option value="title">{copy.sortTitle}</option>
          </select>
        </label>
      </div>
    );
  }

  const chips = (CATALOG_FILTER_KEYS as readonly CatalogFilterKey[])
    .filter((key) => Boolean(filters[key]))
    .map((key) => ({ key, value: filters[key] }));

  return (
    <div className="cat-filterbar">
      <div className="cat-filter-summary">
        <button type="button" className="cat-filter-toggle" onClick={() => setSheetOpen(true)}>
          {copy.filters}{activeCount > 0 ? ` (${activeCount.toLocaleString(numberLocale)})` : ""}
        </button>
        <div className="cat-filter-inline">{renderFields("desktop")}</div>
        <p className="cat-result-count" aria-live="polite" aria-atomic="true">
          {resultCount.toLocaleString(numberLocale)} {resultCount === 1 ? copy.courseOne : copy.courses}
        </p>
        <div className="cat-view-toggle" role="group" aria-label={copy.viewMode}>
          <button type="button" aria-pressed={filters.view === "grid"} onClick={() => onChange({ view: "grid" as CatalogView }, "replace")}>{copy.viewGrid}</button>
          <button type="button" aria-pressed={filters.view === "list"} onClick={() => onChange({ view: "list" as CatalogView }, "replace")}>{copy.viewList}</button>
        </div>
      </div>

      {chips.length > 0 ? (
        <div className="cat-active-chips" aria-label={copy.activeFilters}>
          {chips.map((chip) => (
            <button key={chip.key} type="button" className="cat-active-chip" onClick={() => set(chip.key, ("" as never))} title={copy.removeFilter}>
              <span>{chipLabel(chip.key, String(chip.value), filters, options, lang, copy)}</span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" className="cat-clear-all" onClick={onClear}>{copy.clearAll}</button>
        </div>
      ) : null}

      <dialog ref={dialogRef} className="cat-filter-sheet" onClose={closeSheet} aria-label={copy.filters}>
        <div className="cat-sheet-head"><h2>{copy.filters}</h2><button type="button" onClick={closeSheet} aria-label={copy.closeFilters}>×</button></div>
        <div className="cat-sheet-body">{renderFields("mobile")}</div>
        <div className="cat-sheet-foot">
          <button type="button" className="cat-clear-all" onClick={onClear}>{copy.clearAll}</button>
          <button type="button" className="cat-apply" onClick={closeSheet}>{copy.applyFilters}</button>
        </div>
      </dialog>
    </div>
  );
}

// (keys list is stable)

function chipLabel(
  key: CatalogFilterKey,
  value: string,
  filters: CatalogFilters,
  options: FilterOptions,
  lang: "ar" | "en",
  copy: ReturnType<typeof catalogCopy>,
): string {
  const prefix =
    key === "q" ? copy.filters :
    key === "subject" ? copy.subjects :
    key === "grade" ? copy.grade :
    key === "teacher" ? copy.teacher :
    key === "price" ? copy.price :
    key === "term" ? copy.term :
    key === "level" ? copy.level :
    copy.language;
  let label = value;
  if (key === "price") label = value === "free" ? copy.free : copy.paid;
  if (key === "grade") label = gradeLabel(value, lang) ?? value;
  if (key === "level") label = levelLabel(value, lang) ?? value;
  if (key === "term") label = termLabel(value, lang) ?? value;
  if (key === "language") label = languageLabel(value, lang);
  if (key === "teacher") label = options.teachers.find((t) => t.id === value)?.name ?? value;
  return `${prefix}: ${label}`;
}
