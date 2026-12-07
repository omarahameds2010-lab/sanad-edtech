"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { SALEH_TEACHER_BANNER_SRC } from "@/app/lib/teacher-photos";

/* ------------------------------------------------------------------
   TeacherCard — editorial “book cover” card for the directory.
   Ink cover + emerald aurora + monogram ghost, glass/solid badges,
   paper body with name, tagline, focus, meta and the emerald CTA.
   ------------------------------------------------------------------ */

interface TeacherCardProps {
  slug: string;
  subject: string;
  teacherName: string;
  focusAreas: string;
  tagline?: string;
  /** Cover caption, e.g. «المرحلة الإعدادية». */
  stage?: string;
  /** Solid emerald chip on the cover, e.g. «التسجيل مفتوح». */
  openLabel: string;
  /** Small meta line under the focus areas, e.g. «٣ كورسات». */
  meta?: string;
  /** CTA label, e.g. «ادخل المنصة». */
  enter: string;
  arrow?: string;
}

export default function TeacherCard({
  slug,
  subject,
  teacherName,
  focusAreas,
  tagline,
  stage,
  openLabel,
  meta,
  enter,
  arrow = "←",
}: TeacherCardProps) {
  const [salehBannerFailed, setSalehBannerFailed] = useState(false);
  const isSaleh = slug === "saleh-hussein";
  const showSalehBanner = isSaleh && !salehBannerFailed;

  return (
    <article className="tp-card">
      <Link
        href={`/teachers/${slug}`}
        className="tp-card-hit"
        aria-label={`${enter}: ${teacherName}`}
      >
        <div className="tp-cover">
          {showSalehBanner ? (
            <Image
              src={SALEH_TEACHER_BANNER_SRC}
              alt=""
              aria-hidden="true"
              fill
              sizes="(max-width: 900px) 100vw, 50vw"
              loading="eager"
              priority
              onError={() => setSalehBannerFailed(true)}
              style={{
                objectFit: "cover",
                objectPosition: "center 30%",
                zIndex: 0,
              }}
            />
          ) : null}
          <span className="tp-cover-aurora" aria-hidden style={{ zIndex: 1 }} />
          <span className="cover-grain" aria-hidden style={{ zIndex: 1 }} />
          {!showSalehBanner ? (
            <span className="tp-cover-ghost" aria-hidden style={{ zIndex: 1 }}>
              ع
            </span>
          ) : null}
          <div className="tp-cover-badges">
            <span className="ed-badge ed-badge-glass">{subject}</span>
            <span className="ed-badge ed-badge-solid">{openLabel}</span>
          </div>
          <span
            className="tp-cover-shade"
            aria-hidden
            style={{
              zIndex: 1,
              inset: showSalehBanner ? 0 : undefined,
              height: showSalehBanner ? "100%" : undefined,
              background: showSalehBanner
                ? "linear-gradient(to bottom, rgba(11,13,16,.78), rgba(4,120,87,.16) 48%, rgba(11,13,16,.82))"
                : undefined,
            }}
          />
          {stage && <span className="tp-cover-caption">{stage}</span>}
        </div>

        <div className="tp-body">
          <h2 className="tp-name">
            <bdi>{teacherName}</bdi>
          </h2>
          {tagline && <p className="tp-tagline">{tagline}</p>}
          <p className="tp-focus">{focusAreas}</p>
          {meta && <p className="tp-meta">{meta}</p>}
          <span
            className="tp-enter"
            style={
              {
                "--tp-arrow-x": arrow === "→" ? "4px" : "-4px",
              } as CSSProperties
            }
          >
            {enter}
            <span className="tp-arrow" aria-hidden>
              {arrow}
            </span>
          </span>
        </div>
      </Link>
    </article>
  );
}
