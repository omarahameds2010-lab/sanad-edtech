"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLang } from "@/app/components/landing/i18n";
import { apiFetch } from "@/app/lib/api";
import { verifyCopy } from "@/app/components/certificates/certificate-types";
import styles from "./verify.module.css";

interface VerifyResult {
  found: boolean;
  code?: string;
  status?: string;
  valid?: boolean;
  courseId?: string;
  subject?: string;
  performanceLevel?: string;
  courseLevel?: string;
  issuedAt?: string;
  revokedAt?: string | null;
}

export default function VerifyCertificatePage() {
  const params = useParams<{ code: string }>();
  const { lang } = useLang();
  const copy = verifyCopy[lang];
  const rawCode = typeof params.code === "string" ? params.code : Array.isArray(params.code) ? params.code[0] : "";
  const code = rawCode ? decodeURIComponent(rawCode) : "";
  const dir = lang === "ar" ? "rtl" : "ltr";

  const [result, setResult] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<VerifyResult>(
          `/api/v1/certificates/verify/${encodeURIComponent(code)}`,
        );
        if (!cancelled) setResult(data);
      } catch {
        if (!cancelled) setError(copy.error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [code, copy.error]);

  const notFound = !loading && !error && result !== null && result.found === false;
  const revoked = !loading && !error && result !== null && result.found === true && result.valid === false;
  const valid = !loading && !error && result !== null && result.found === true && result.valid === true;

  return (
    <main className={styles.page} dir={dir} lang={lang}>
      <section className={styles.card} aria-labelledby="verify-title">
        <span className={styles.kicker}>{copy.code}</span>
        <h1 id="verify-title">{copy.title}</h1>
        <p className={styles.lead}>{copy.lead}</p>

        <div className={styles.codeBlock}>
          <span>{copy.code}</span>
          <code dir="ltr">{code || "—"}</code>
        </div>

        {loading ? (
          <p className={styles.status} role="status">
            {copy.checking}
          </p>
        ) : error ? (
          <p className={styles.status} role="status">
            {error}
          </p>
        ) : notFound ? (
          <p className={styles.status} role="status">
            {copy.notFound}
          </p>
        ) : revoked ? (
          <p className={styles.status} role="status">
            {copy.found} — {copy.revoked}
          </p>
        ) : valid ? (
          <p className={styles.status} role="status">
            {copy.found} — {copy.valid}
          </p>
        ) : null}

        {result ? (
          <dl className={styles.details}>
            {result.status ? (
              <div className={styles.detailRow}>
                <dt>{copy.code}</dt>
                <dd>{result.code}</dd>
              </div>
            ) : null}
            {result.status ? (
              <div className={styles.detailRow}>
                <dt>{lang === "ar" ? "الحالة" : "Status"}</dt>
                <dd>{result.status}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}

        <Link className={styles.back} href="/certificates/preview">
          {copy.back}
        </Link>
      </section>
    </main>
  );
}
