"use client";

import { publicAssetUrl } from "@/app/lib/public-site-url";
import "./cover-picker.css";

export interface CourseCover {
  id: string;
  label: string;
  url: string;
}

export const COURSE_COVERS: CourseCover[] = [
  {
    id: "cover-emerald-wave",
    label: "غلاف موجة زمردية",
    url: publicAssetUrl("covers/cover-emerald-wave.svg"),
  },
  {
    id: "cover-emerald-orbit",
    label: "غلاف دائرة زمردية",
    url: publicAssetUrl("covers/cover-emerald-orbit.svg"),
  },
  {
    id: "cover-paper-stack",
    label: "غلاف صفحات ورقية",
    url: publicAssetUrl("covers/cover-paper-stack.svg"),
  },
  {
    id: "cover-geometric-path",
    label: "غلاف مسار هندسي",
    url: publicAssetUrl("covers/cover-geometric-path.svg"),
  },
  {
    id: "cover-soft-grid",
    label: "غلاف شبكة هادئة",
    url: publicAssetUrl("covers/cover-soft-grid.svg"),
  },
  {
    id: "cover-light-lamp",
    label: "غلاف مصباح",
    url: publicAssetUrl("covers/cover-light-lamp.svg"),
  },
  {
    id: "cover-calm-book",
    label: "غلاف كتاب",
    url: publicAssetUrl("covers/cover-calm-book.svg"),
  },
  {
    id: "cover-learning-path",
    label: "غلاف مسار تعلم",
    url: publicAssetUrl("covers/cover-learning-path.svg"),
  },
];

export const DEFAULT_COURSE_COVER_ID = "cover-emerald-wave";

export function defaultCourseCoverUrl(): string {
  const cover =
    COURSE_COVERS.find((c) => c.id === DEFAULT_COURSE_COVER_ID) ??
    COURSE_COVERS[0];
  return cover.url;
}

interface CoverPickerProps {
  value: string | null | undefined;
  onChange: (url: string) => void;
}

export default function CoverPicker({ value, onChange }: CoverPickerProps) {
  const currentUrl = value || defaultCourseCoverUrl();
  const selected =
    COURSE_COVERS.find((c) => c.url === currentUrl) ?? COURSE_COVERS[0];

  return (
    <fieldset className="lp-cover-picker">
      <legend>غلاف الكورس</legend>
      <div
        className="lp-cover-grid"
        role="radiogroup"
        aria-label="اختيار غلاف الكورس"
      >
        {COURSE_COVERS.map((cover) => {
          const isSelected = cover.id === selected.id;
          return (
            <button
              key={cover.id}
              type="button"
              className={
                isSelected ? "lp-cover-option is-selected" : "lp-cover-option"
              }
              aria-pressed={isSelected}
              aria-label={cover.label}
              onClick={() => onChange(cover.url)}
            >
              <span className="lp-cover-thumb">
                <img src={cover.url} alt="" aria-hidden="true" loading="lazy" />
              </span>
              <span className="lp-cover-label">
                {isSelected ? `${cover.label} — مختار` : cover.label}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
