"use client";

import { useRef } from "react";
import type { PublicCatalogCourse } from "@/app/lib/api";
import { CourseCard } from "@/app/(public)/courses/components/CourseCard";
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

interface CoverPreviewInput {
  title?: string;
  shortDescription?: string | null;
  slug?: string;
  grade?: string | null;
  subject?: string | null;
  term?: string | null;
  price?: number | string;
  currency?: string;
  lessonsCount?: number;
  examsCount?: number;
  durationMin?: number;
  teacherName?: string | null;
}

interface CoverPickerProps {
  value: string | null | undefined;
  onChange: (url: string) => void;
  preview?: CoverPreviewInput;
  showPreview?: boolean;
}

export function CourseCoverPreview({
  coverUrl,
  preview,
}: {
  coverUrl: string;
  preview?: CoverPreviewInput;
}) {
  const previewCourse: PublicCatalogCourse = {
    id: "cover-preview",
    title: preview?.title?.trim() || "عنوان الكورس",
    slug: preview?.slug ?? "course-preview",
    shortDescription: preview?.shortDescription ?? null,
    thumbnailUrl: coverUrl,
    level: null,
    language: "ar",
    grade: preview?.grade ?? null,
    subject: preview?.subject ?? null,
    term: preview?.term ?? null,
    price: preview?.price ?? 0,
    currency: preview?.currency ?? "EGP",
    teacher: preview?.teacherName
      ? { id: "cover-preview-teacher", name: preview.teacherName }
      : null,
    lessonsCount: preview?.lessonsCount ?? 0,
    examsCount: preview?.examsCount ?? 0,
    durationMin: preview?.durationMin ?? 0,
    createdAt: new Date(0).toISOString(),
  };

  return (
    <div className="lp-cover-preview" inert>
      <p className="lp-cover-preview-title">هكذا سيظهر الكورس</p>
      <CourseCard course={previewCourse} className="lp-cover-preview-card" />
    </div>
  );
}

export default function CoverPicker({
  value,
  onChange,
  preview,
  showPreview = true,
}: CoverPickerProps) {
  const currentUrl = value || defaultCourseCoverUrl();
  const selected =
    COURSE_COVERS.find((c) => c.url === currentUrl) ?? COURSE_COVERS[0];
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function moveSelection(index: number, event: React.KeyboardEvent) {
    const keys = [
      "ArrowRight",
      "ArrowDown",
      "ArrowLeft",
      "ArrowUp",
      "Home",
      "End",
    ];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const rtl = document.documentElement.dir === "rtl";
    let next = index;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = COURSE_COVERS.length - 1;
    else if (event.key === "ArrowDown") next = index + 1;
    else if (event.key === "ArrowUp") next = index - 1;
    else if (event.key === "ArrowRight") next = index + (rtl ? -1 : 1);
    else if (event.key === "ArrowLeft") next = index + (rtl ? 1 : -1);
    next = (next + COURSE_COVERS.length) % COURSE_COVERS.length;
    onChange(COURSE_COVERS[next].url);
    optionRefs.current[next]?.focus();
  }

  return (
    <fieldset className="lp-cover-picker">
      <legend>غلاف الكورس</legend>
      <div
        className="lp-cover-grid"
        role="radiogroup"
        aria-label="اختيار غلاف الكورس"
      >
        {COURSE_COVERS.map((cover, index) => {
          const isSelected = cover.id === selected.id;
          return (
            <button
              key={cover.id}
              ref={(node) => {
                optionRefs.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={cover.label}
              tabIndex={isSelected ? 0 : -1}
              className={
                isSelected ? "lp-cover-option is-selected" : "lp-cover-option"
              }
              onClick={() => onChange(cover.url)}
              onKeyDown={(event) => moveSelection(index, event)}
            >
              <span className="lp-cover-thumb">
                <img
                  src={cover.url}
                  alt={cover.label}
                  loading="lazy"
                  draggable={false}
                />
                {isSelected ? (
                  <span className="lp-cover-check" aria-hidden="true">
                    ✓
                  </span>
                ) : null}
              </span>
              <span className="lp-cover-label">
                {cover.label}
                {isSelected ? (
                  <span className="lp-visually-hidden"> — مختار</span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {showPreview ? (
        <CourseCoverPreview coverUrl={currentUrl} preview={preview} />
      ) : null}
    </fieldset>
  );
}
