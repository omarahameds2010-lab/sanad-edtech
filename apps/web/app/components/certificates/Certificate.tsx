import { certificateCopy, type CertificateData, type CertificateSubject } from "./certificate-types";
import styles from "./Certificate.module.css";

const subjectIcons: Record<CertificateSubject, string> = {
  coding: "</>",
  arabic: "ع",
  math: "∑",
  science: "⚛",
  physics: "Φ",
  ai: "AI",
};

/** Reusable, print-safe certificate. `preview` is explicitly not issued; `issued` renders a real persisted certificate. */
export function Certificate(
  data: CertificateData & {
    variant?: "preview" | "issued";
    code?: string;
    verifyUrl?: string;
  },
) {
  const copy = certificateCopy[data.lang];
  const issued = data.variant === "issued";
  const subjectLabel = copy.subjects[data.subject];
  const performanceLabel = copy.performance[data.performanceLevel];
  const studentName = data.studentName.trim() || copy.awardedTo;
  const courseTitle = data.courseTitle.trim() || copy.course;
  const dir = data.lang === "ar" ? "rtl" : "ltr";

  return (
    <article
      className={`${styles.certificate} ${styles[data.subject]}`}
      data-certificate-subject={data.subject}
      data-certificate-performance={data.performanceLevel}
      data-certificate-course-level={data.courseLevel}
      data-certificate-code={issued ? data.code : undefined}
      data-preview-only={issued ? undefined : "true"}
      dir={dir}
      lang={data.lang}
      aria-label={
        issued
          ? `${copy.title}${data.code ? ` — ${data.code}` : ""}`
          : `${copy.title} — ${copy.previewOnly}`
      }
    >
      <div className={styles.paperTexture} aria-hidden="true" />
      <svg className={styles.orbit} viewBox="0 0 800 480" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-20 380 C 140 260 210 430 360 300 S 620 160 830 280" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <path d="M-10 420 C 160 340 240 450 390 350 S 640 250 820 390" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.55" />
        <circle cx="720" cy="92" r="54" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.35" />
        <circle cx="720" cy="92" r="76" fill="none" stroke="currentColor" strokeWidth="0.7" opacity="0.2" />
        <path d="M720 20v144M648 92h144" stroke="currentColor" strokeWidth="0.7" opacity="0.25" />
      </svg>

      <div className={styles.content}>
        <header className={styles.header}>
          <div className={styles.brandBlock}>
            <span className={styles.brandMark} aria-hidden="true">S</span>
            <span className={styles.brandText}>{copy.brand}</span>
            <span className={styles.platformText}>{copy.platform}</span>
          </div>
          {issued ? (
            <div className={styles.issuedBadge}>
              <span className={styles.issuedDot} aria-hidden="true" />
              {copy.verified}
            </div>
          ) : (
            <div className={styles.previewBadge}>
              <span className={styles.previewDot} aria-hidden="true" />
              {copy.eyebrow}
            </div>
          )}
        </header>

        <div className={styles.main}>
          <div className={styles.accentLine} aria-hidden="true" />
          <p className={styles.eyebrow}>{issued ? copy.achievementIssued : copy.achievement}</p>
          <h1 className={styles.title}>{copy.title}</h1>

          <p className={styles.awardedTo}>{copy.awardedTo}</p>
          <p className={styles.studentName}>{studentName}</p>
          <p className={styles.completed}>{copy.completed}</p>
          <p className={styles.courseTitle}>{courseTitle}</p>

          <div className={styles.facts}>
            <div className={styles.fact}>
              <span className={styles.factLabel}>{copy.subject}</span>
              <span className={styles.factValue}><span className={styles.factIcon} aria-hidden="true">{subjectIcons[data.subject]}</span>{subjectLabel}</span>
            </div>
            <div className={styles.fact}>
              <span className={styles.factLabel}>{copy.performanceLevel}</span>
              <span className={styles.factValue}>{performanceLabel}</span>
            </div>
            <div className={styles.fact}>
              <span className={styles.factLabel}>{copy.courseLevel}</span>
              <span className={styles.factValue}>{data.lang === "ar" ? `المستوى ${data.courseLevel}` : `Level ${data.courseLevel}`}</span>
            </div>
          </div>
        </div>

        <div className={styles.footer}>
          <div className={styles.issuerBlock}>
            <span>{issued ? copy.issuedByLabel : copy.issuedBy}</span>
            <strong>{data.issuer}</strong>
            {data.dateLabel ? <span className={styles.dateLabel}>{issued ? copy.issuedOn : copy.date}: {data.dateLabel}</span> : null}
          </div>

          <div className={styles.seal} aria-hidden="true">
            <svg viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="60" cy="60" r="43" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="3 5" />
              <path d="M36 62l17 17 33-39" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
              <path d="M30 91h60" stroke="currentColor" strokeWidth="1" />
            </svg>
            <span>{issued ? copy.sealIssued : copy.seal}</span>
          </div>

          <div className={styles.signatureBlock} aria-hidden="true">
            <span className={styles.signatureLine} />
            <span>{issued ? copy.signatureIssued : copy.issuedBy}</span>
          </div>
        </div>
      </div>

      {issued ? (
        <div className={styles.verifyStrip} role="note">
          <span>
            {copy.codeLabel}: <strong dir="ltr">{data.code}</strong>
          </span>
          <span>{copy.verifyNote}</span>
          {data.verifyUrl ? <span dir="ltr">{data.verifyUrl}</span> : null}
        </div>
      ) : (
        <div className={styles.previewNotice} role="note">
          {data.previewLabel ?? copy.previewOnly}
        </div>
      )}
    </article>
  );
}
