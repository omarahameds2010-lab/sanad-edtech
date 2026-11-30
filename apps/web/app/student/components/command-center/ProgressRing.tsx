'use client';

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import styles from './ProgressRing.module.css';

type Locale = 'ar' | 'en';

export type ProgressRingProps = {
  /** Steps completed by the student for real. */
  completed: number;
  /** Steps currently open, but not yet completed. */
  open: number;
  /** Total steps in the path: completed + open + locked. */
  total: number;
  locale?: Locale;
  /** Optional next step. */
  next?: { label: string; href: string };
  className?: string;
};

type Copy = {
  title: string;
  done: string;
  open: string;
  locked: string;
  of: string;
  completedPrefix: string;
  start: string;
  startSub: string;
  empty: string;
  next: string;
  unit: Record<Intl.LDMLPluralRule, string>;
};

const copy: Record<Locale, Copy> = {
  ar: {
    title: 'تقدمك الكلي',
    done: 'مكتمل',
    open: 'مفتوح',
    locked: 'مقفول',
    of: 'من',
    completedPrefix: 'أكملت',
    start: 'ابدأ',
    startSub: 'أول درس',
    empty: 'مسارك لسه فاضي',
    next: 'الخطوة الجاية:',
    unit: {
      zero: 'خطوة',
      one: 'خطوة',
      two: 'خطوتين',
      few: 'خطوات',
      many: 'خطوة',
      other: 'خطوة',
    },
  },
  en: {
    title: 'Overall progress',
    done: 'Completed',
    open: 'Open',
    locked: 'Locked',
    of: 'of',
    completedPrefix: 'Completed',
    start: 'Start',
    startSub: 'your first lesson',
    empty: 'Your path is empty',
    next: 'Next step:',
    unit: {
      zero: 'steps',
      one: 'step',
      two: 'steps',
      few: 'steps',
      many: 'steps',
      other: 'steps',
    },
  },
};

const SIZE = 120;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const clamp = (n: number, min: number, max: number) =>
  Math.min(Math.max(n, min), max);

export function ProgressRing({
  completed,
  open,
  total,
  locale = 'ar',
  next,
  className,
}: ProgressRingProps) {
  const titleId = useId();
  const [ready, setReady] = useState(false);

  // Draw in after the first paint; reduced-motion users get no animation.
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const t = copy[locale];
  const numberLocale = locale === 'ar' ? 'ar-EG' : 'en-US';
  const nf = new Intl.NumberFormat(numberLocale);
  const pf = new Intl.NumberFormat(numberLocale, {
    style: 'percent',
    maximumFractionDigits: 0,
  });

  const safeTotal = Math.max(0, Math.floor(total) || 0);
  const doneCount = clamp(Math.floor(completed) || 0, 0, safeTotal);
  const openCount = clamp(Math.floor(open) || 0, 0, safeTotal - doneCount);
  const lockedCount = safeTotal - doneCount - openCount;

  const isEmpty = safeTotal === 0;
  const notStarted = !isEmpty && doneCount === 0;

  // Floor so 99.6% never displays as 100% while a step is still incomplete.
  const percent = isEmpty ? 0 : Math.floor((doneCount / safeTotal) * 100);

  const doneLen = isEmpty ? 0 : (doneCount / safeTotal) * CIRCUMFERENCE;
  const openLen = isEmpty
    ? 0
    : ((doneCount + openCount) / safeTotal) * CIRCUMFERENCE;
  const dash = (len: number) => `${ready ? len : 0} ${CIRCUMFERENCE}`;

  const unit = t.unit[new Intl.PluralRules(numberLocale).select(safeTotal)];
  const caption = `${nf.format(doneCount)} ${t.of} ${nf.format(safeTotal)} ${unit}`;

  const progressProps = isEmpty
    ? {}
    : {
        role: 'progressbar',
        'aria-labelledby': titleId,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': percent,
        'aria-valuetext': `${t.completedPrefix} ${caption}`,
      };

  return (
    <section
      className={[styles.root, className].filter(Boolean).join(' ')}
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      aria-labelledby={titleId}
    >
      <h2 id={titleId} className={styles.title}>
        {t.title}
      </h2>

      <div className={styles.ringWrap} {...progressProps}>
        <svg
          className={styles.svg}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          aria-hidden="true"
          focusable="false"
        >
          <circle
            className={styles.track}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
          />
          <circle
            className={`${styles.arc} ${styles.open}`}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            strokeDasharray={dash(openLen)}
          />
          <circle
            className={`${styles.arc} ${styles.done}`}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            strokeDasharray={dash(doneLen)}
          />
        </svg>

        <div className={styles.center}>
          {isEmpty ? (
            <span className={styles.caption}>{t.empty}</span>
          ) : notStarted ? (
            <>
              <span className={styles.startWord}>{t.start}</span>
              <span className={styles.caption}>{t.startSub}</span>
            </>
          ) : (
            <>
              <span className={styles.value}>{pf.format(percent / 100)}</span>
              <span className={styles.caption}>{caption}</span>
            </>
          )}
        </div>
      </div>

      {!isEmpty && (
        <ul className={styles.legend}>
          <li>
            <span className={`${styles.swatch} ${styles.swatchDone}`} />
            {t.done} <strong>{nf.format(doneCount)}</strong>
          </li>
          <li>
            <span className={`${styles.swatch} ${styles.swatchOpen}`} />
            {t.open} <strong>{nf.format(openCount)}</strong>
          </li>
          <li>
            <span className={`${styles.swatch} ${styles.swatchLocked}`} />
            {t.locked} <strong>{nf.format(lockedCount)}</strong>
          </li>
        </ul>
      )}

      {next && (
        <Link href={next.href} className={styles.next}>
          <span>
            {t.next} {next.label}
          </span>
          <span className={styles.chevron} aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

export default ProgressRing;
