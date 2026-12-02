"use client";

import { useState, type KeyboardEvent } from "react";
import { useLang } from "./i18n";
import { RatingStars } from "./RatingStars";
import {
  RATING_DISTRIBUTION_MIN_COUNT,
  TESTIMONIALS_COLLAPSE_MIN_COUNT,
  ratingDistribution,
  summarizeRatings,
  testimonialRows,
  testimonials,
} from "./testimonials";
import { formatCount, formatRating, replaceCount, testimonialsCopyFor } from "./testimonials-copy";
import styles from "./Testimonials.module.css";

const SCROLL_STEP = 280;

export default function Testimonials() {
  const { lang } = useLang();
  const copy = testimonialsCopyFor(lang);
  const summary = summarizeRatings(testimonials);
  const distribution = ratingDistribution(testimonials);
  const showDistribution = summary.count >= RATING_DISTRIBUTION_MIN_COUNT;
  const orderedTestimonials = [...testimonials].sort((a, b) => a.order - b.order);
  const testimonialGridRows = testimonialRows(orderedTestimonials);
  const [expanded, setExpanded] = useState(false);
  const collapsed = !expanded && orderedTestimonials.length > TESTIMONIALS_COLLAPSE_MIN_COUNT;

  if (testimonials.length === 0) return null;

  function handleGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = event.currentTarget;

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      list.scrollBy({
        left: event.key === "ArrowLeft" ? -SCROLL_STEP : SCROLL_STEP,
        behavior: "smooth",
      });
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      list.scrollTo({ left: 0, behavior: "smooth" });
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      list.scrollTo({ left: list.scrollWidth, behavior: "smooth" });
    }
  }

  return (
    <section className={styles.section} aria-labelledby="testimonials-title" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="lp-container">
        <header className={styles.header}>
          <p className="lp-eyebrow">{copy.readOnly}</p>
          <h2 id="testimonials-title" className="lp-h2">{copy.title}</h2>
          <p className="lp-lead">{copy.lead}</p>
        </header>

        {summary.count > 0 ? (
          <div className={styles.summary} aria-label={copy.summaryLabel}>
            <div className={styles.summaryMain}>
              <span className={styles.average} aria-label={copy.summaryLabel}>
                {formatRating(summary.average, lang)}
              </span>
              <RatingStars value={summary.average} lang={lang} size={22} />
              <span className={styles.summaryCount}>
                {replaceCount(copy.fromReviews, summary.count, lang)}
              </span>
            </div>

            {showDistribution ? (
              <div className={styles.distribution} aria-label={copy.distributionTitle}>
                <h3>{copy.distributionTitle}</h3>
                <ul>
                  {distribution.map((bucket) => (
                    <li key={bucket.rating}>
                      <span className={styles.bucketLabel}>{formatCount(bucket.rating, lang)}★</span>
                      <span className={styles.bar} aria-hidden="true">
                        <span className={styles.barFill} style={{ width: `${bucket.percentage}%` }} />
                      </span>
                      <span className={styles.bucketCount}>{formatCount(bucket.count, lang)}</span>
                      <span className={styles.srOnly}>
                        {copy.bucketLabel.replace("{rating}", formatCount(bucket.rating, lang))}: {formatCount(bucket.count, lang)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        <div
          id="testimonials-list"
          className={`${styles.grid} ${collapsed ? styles.collapsed : styles.expanded}`}
          role="list"
          aria-label={copy.scrollableListLabel}
          tabIndex={0}
          onKeyDown={handleGridKeyDown}
        >
          {testimonialGridRows.flat().map(({ testimonial, span }) => (
            <article
              key={testimonial.id}
              className={styles.card}
              role="listitem"
              style={{ order: testimonial.order, gridColumn: `span ${span}` }}
            >
              {typeof testimonial.rating === "number" ? (
                <div className={styles.cardRating}>
                  <RatingStars value={testimonial.rating} lang={lang} size={18} />
                  <span className={styles.cardScore}>
                    {formatCount(testimonial.rating, lang)}/{formatCount(5, lang)}
                  </span>
                </div>
              ) : null}
              <blockquote className={styles.quote} dir="auto">
                <p>{lang === "ar" ? testimonial.text : testimonial.textEn ?? testimonial.text}</p>
              </blockquote>
              <figcaption className={styles.author} dir="auto">
                <span className={styles.authorName}>
                  {lang === "ar" ? testimonial.author.ar : testimonial.author.en ?? testimonial.author.ar}
                </span>
                {(lang === "ar" ? testimonial.school?.ar : testimonial.school?.en) ? (
                  <span className={styles.authorSchool}>
                    {lang === "ar" ? testimonial.school?.ar : testimonial.school?.en}
                  </span>
                ) : null}
              </figcaption>
            </article>
          ))}
        </div>

        {!expanded && orderedTestimonials.length > TESTIMONIALS_COLLAPSE_MIN_COUNT ? (
          <div className={styles.showAllWrap}>
            <button
              type="button"
              className={styles.showAll}
              aria-expanded={false}
              aria-controls="testimonials-list"
              onClick={() => setExpanded(true)}
            >
              {copy.showAll}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
