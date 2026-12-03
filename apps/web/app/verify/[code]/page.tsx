"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useLang } from "@/app/components/landing/i18n";
import { verifyCopy } from "@/app/components/certificates/certificate-types";
import styles from "./verify.module.css";

export default function VerifyCertificatePage() {
  const params = useParams<{ code: string }>();
  const { lang } = useLang();
  const copy = verifyCopy[lang];
  const rawCode = typeof params.code === "string" ? params.code : Array.isArray(params.code) ? params.code[0] : "";
  const code = rawCode ? decodeURIComponent(rawCode) : "";
  const dir = lang === "ar" ? "rtl" : "ltr";

  return (
    <main className={styles.page} dir={dir} lang={lang}>
      <section className={styles.card} aria-labelledby="verify-title">
        <span className={styles.kicker}>{copy.previewOnly}</span>
        <h1 id="verify-title">{copy.title}</h1>
        <p className={styles.lead}>{copy.lead}</p>

        <div className={styles.codeBlock}>
          <span>{copy.code}</span>
          <code dir="ltr">{code || "—"}</code>
        </div>

        <div className={styles.status} role="status">
          <span className={styles.statusDot} aria-hidden="true" />
          <strong>{copy.status}</strong>
        </div>
        <p>{copy.unavailable}</p>
        <p className={styles.backend}>{copy.backend}</p>
        <p className={styles.previewOnly}>{copy.previewOnly}</p>

        <Link className={styles.back} href="/certificates/preview">{copy.back}</Link>
      </section>
    </main>
  );
}
