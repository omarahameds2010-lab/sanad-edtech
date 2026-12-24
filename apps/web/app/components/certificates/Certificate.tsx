import SanadMark from "@/app/components/brand/SanadMark";
import { certificateCopy, type CertificateData } from "./certificate-types";
import styles from "./Certificate.module.css";

/**
 * The printed certificate.
 *
 * `preview` is explicitly not issued and says so; `issued` renders a real
 * persisted certificate with its code, verification URL and issue date.
 * Every visual fact comes from props — nothing is invented here.
 */
export function Certificate(
  data: CertificateData & {
    variant?: "preview" | "issued";
    code?: string;
    verifyUrl?: string;
  },
) {
  const copy = certificateCopy[data.lang];
  const issued = data.variant === "issued";
  const studentName = data.studentName.trim() || copy.awardedTo;
  const courseTitle = data.courseTitle.trim() || copy.course;
  const instructor = (data.instructorName ?? data.issuer).trim() || data.issuer;
  const category =
    copy.subjects[data.subject] ?? (data.subject as string) ?? copy.category;
  const serial =
    data.serialNumber ??
    data.code ??
    (data.lang === "ar" ? "سند — معاينة" : "SANAD — PREVIEW");
  const dateLabel = data.dateLabel?.trim() || copy.sampleDate;
  const dir = data.lang === "ar" ? "rtl" : "ltr";

  return (
    <article
      className={styles.certificate}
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
      <span className={styles.haloLeft} aria-hidden="true" />
      <span className={styles.haloRight} aria-hidden="true" />
      <span className={styles.grain} aria-hidden="true" />

      <svg
        className={styles.frame}
        viewBox="0 0 1040 735"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <rect
          x="18"
          y="18"
          width="1004"
          height="699"
          rx="3"
          className={styles.frameOuter}
        />
        <rect
          x="31"
          y="31"
          width="978"
          height="673"
          rx="2"
          className={styles.frameInner}
        />

        {/* Ornamented corners: a curling arc, a diamond and a short rule. */}
        <g className={styles.corner}>
          <path d="M18 76 Q18 18 76 18" />
          <path d="M31 84 Q31 31 84 31" />
          <path d="M92 18 H148 M18 92 V148" />
          <path d="m55 55 7-7 7 7-7 7z" />
        </g>
        <g className={styles.corner} transform="translate(1040 0) scale(-1 1)">
          <path d="M18 76 Q18 18 76 18" />
          <path d="M31 84 Q31 31 84 31" />
          <path d="M92 18 H148 M18 92 V148" />
          <path d="m55 55 7-7 7 7-7 7z" />
        </g>
        <g className={styles.corner} transform="translate(0 735) scale(1 -1)">
          <path d="M18 76 Q18 18 76 18" />
          <path d="M31 84 Q31 31 84 31" />
          <path d="M92 18 H148 M18 92 V148" />
          <path d="m55 55 7-7 7 7-7 7z" />
        </g>
        <g
          className={styles.corner}
          transform="translate(1040 735) scale(-1 -1)"
        >
          <path d="M18 76 Q18 18 76 18" />
          <path d="M31 84 Q31 31 84 31" />
          <path d="M92 18 H148 M18 92 V148" />
          <path d="m55 55 7-7 7 7-7 7z" />
        </g>
      </svg>

      {issued ? (
        <span className={styles.verifiedTag}>{copy.verified}</span>
      ) : (
        <span className={styles.previewTag}>
          {data.previewLabel ?? copy.previewOnlyPrint}
        </span>
      )}

      <div className={styles.inner}>
        <header className={styles.brand}>
          <span className={styles.logoMark} aria-hidden="true">
            <SanadMark
              height={44}
              accent="gold"
              title=""
              style={{ color: "var(--cert-gold)" }}
            />
          </span>
          <span className={styles.brandName}>SANAD</span>
        </header>

        <p className={styles.documentTitle}>{copy.title}</p>

        <p className={styles.certify}>{copy.certifyThat}</p>
        <h1 className={styles.studentName}>{studentName}</h1>

        <p className={styles.completed}>{copy.completedCourse}</p>
        <p className={styles.courseTitle}>{courseTitle}</p>

        <p className={styles.recognition}>{copy.recognition}</p>

        <p className={styles.pill}>
          <span>{courseTitle}</span>
          <span className={styles.pillDivider} aria-hidden="true" />
          <span>{instructor}</span>
        </p>

        <dl className={styles.facts}>
          <div className={styles.fact}>
            <dt>{copy.serialNumber}</dt>
            <dd dir="ltr">{serial}</dd>
          </div>
          <div className={styles.fact}>
            <dt>{copy.category}</dt>
            <dd>{category}</dd>
          </div>
          <div className={styles.fact}>
            <dt>{copy.issueDate}</dt>
            <dd>{dateLabel}</dd>
          </div>
        </dl>

        <footer className={styles.footer}>
          <div className={styles.signatureBlock}>
            <span className={styles.signatureName}>{copy.sanadTeam}</span>
            <span className={styles.signatureLine} aria-hidden="true" />
            <span className={styles.signatureRole}>{copy.tagline}</span>
          </div>

          <div className={styles.seal} aria-hidden="true">
            <svg viewBox="0 0 120 120">
              <circle
                cx="60"
                cy="60"
                r="55"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <circle
                cx="60"
                cy="60"
                r="47"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.7"
              />
              <path
                d="M60 14l4.2 8.5 9.4 1.4-6.8 6.6 1.6 9.3L60 35.4l-8.4 4.4 1.6-9.3-6.8-6.6 9.4-1.4z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
              <text
                x="60"
                y="66"
                textAnchor="middle"
                fontSize="15"
                className={styles.sealWord}
                fill="currentColor"
              >
                سند
              </text>
              <path
                d="M38 79h44"
                stroke="currentColor"
                strokeWidth="0.8"
                opacity="0.7"
              />
              <text
                x="60"
                y="90"
                textAnchor="middle"
                fontSize="5.6"
                letterSpacing="1.6"
                fill="currentColor"
                opacity="0.85"
              >
                SANAD
              </text>
            </svg>
          </div>

          <div className={styles.signatureBlock}>
            <span className={styles.signatureName}>{instructor}</span>
            <span className={styles.signatureLine} aria-hidden="true" />
            <span className={styles.signatureRole}>
              {copy.courseInstructor}
            </span>
          </div>
        </footer>

        {issued ? (
          <p className={styles.verifyLine} dir="ltr">
            {copy.codeLabel}: <strong>{data.code}</strong>
            {data.verifyUrl ? <span> · {data.verifyUrl}</span> : null}
          </p>
        ) : null}
      </div>
    </article>
  );
}
