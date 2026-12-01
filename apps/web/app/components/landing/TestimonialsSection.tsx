"use client";

import { useLang } from "./i18n";
import { RatingStars } from "./RatingStars";
import { RATING_DISTRIBUTION_MIN_COUNT, ratingDistribution, summarizeRatings, testimonials } from "./testimonials";
import { formatCount, formatRating, replaceCount, testimonialsCopyFor } from "./testimonials-copy";
import styles from "./Testimonials.module.css";

export default function Testimonials() {
  const { lang } = useLang();
  const copy = testimonialsCopyFor(lang);
  const summary = summarizeRatings(testimonials);
  const distribution = ratingDistribution(testimonials);
  const showDistribution = summary.count >= RATING_DISTRIBUTION_MIN_COUNT;

  if (testimonials.length === 0) return null;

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

        <div className={styles.grid} role="list">
          {testimonials.map((testimonial) => (
            <article key={testimonial.id} className={styles.card} role="listitem">
              {typeof testimonial.rating === "number" ? (
                <div className={styles.cardRating}>
                  <RatingStars value={testimonial.rating} lang={lang} size={18} />
                  <span className={styles.cardScore}>
                    {formatCount(testimonial.rating, lang)}/{formatCount(5, lang)}
                  </span>
                </div>
              ) : null}
              <blockquote className={styles.quote}>
                <p>{testimonial.text}</p>
              </blockquote>
              <figcaption className={styles.author}>{testimonial.author}</figcaption>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
