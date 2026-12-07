"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/app/lib/auth";
import { api, type CertificateRecord } from "@/app/lib/api";
import { Certificate } from "@/app/components/certificates/Certificate";
import type {
  CertificateLang,
  CertificateSubject,
  CourseLevel,
  PerformanceLevel,
} from "@/app/components/certificates/certificate-types";
import styles from "./print.module.css";

type PageState = "loading" | "ready" | "notfound" | "error" | "auth";

export default function PrintCertificatePage() {
  const params = useParams<{ code: string }>();
  const rawCode =
    typeof params.code === "string"
      ? params.code
      : Array.isArray(params.code)
        ? params.code[0]
        : "";
  const code = rawCode ? decodeURIComponent(rawCode) : "";

  const { token, ready } = useAuth();
  const [certificate, setCertificate] = useState<CertificateRecord | null>(
    null,
  );
  const [source, setSource] = useState<"teacher" | "student" | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [origin, setOrigin] = useState("");
  // The reference design is English; the teacher can print an Arabic copy too.
  const [certLang, setCertLang] = useState<CertificateLang>("en");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    // Wait for the first session-restore attempt so a hard reload does not
    // flash the signed-out state for a signed-in user.
    if (!ready) return;
    if (!token) {
      setState("auth");
      return;
    }

    let cancelled = false;

    async function run() {
      setState("loading");

      // Teachers can print any certificate in their tenant; students can print
      // only certificates linked to their own account. Resolve by code so the
      // same URL works for both roles.
      const [teacherResult, studentResult] = await Promise.allSettled([
        api.listTeacherCertificates(token as string),
        api.listMyCertificates(token as string),
      ]);
      if (cancelled) return;

      const teacherMatch =
        teacherResult.status === "fulfilled"
          ? teacherResult.value.certificates.find((row) => row.code === code)
          : undefined;
      const studentMatch =
        studentResult.status === "fulfilled"
          ? studentResult.value.certificates.find((row) => row.code === code)
          : undefined;
      const match = teacherMatch ?? studentMatch;

      if (match) {
        setCertificate(match);
        setSource(teacherMatch ? "teacher" : "student");
        setState("ready");
      } else {
        setState("notfound");
      }
    }

    run().catch(() => {
      if (!cancelled) setState("error");
    });

    return () => {
      cancelled = true;
    };
  }, [ready, token, code]);

  const backHref =
    source === "teacher" ? "/teacher/certificates" : "/student/profile";

  if (state === "auth") {
    return (
      <main className={styles.page}>
        <div className={styles.stateCard}>
          <h1 className={styles.stateTitle}>سجّل الدخول أولًا</h1>
          <p className={styles.stateBody}>
            صفحة طباعة الشهادة محتاجة تسجيل دخول — المعلم أو الطالب صاحب
            الشهادة.
          </p>
          <Link className={styles.primaryLink} href="/login">
            تسجيل الدخول
          </Link>
        </div>
      </main>
    );
  }

  if (state === "loading") {
    return (
      <main className={styles.page} aria-busy="true" aria-live="polite">
        <div className={styles.stateCard}>
          <h1 className={styles.stateTitle}>بنجهّز الشهادة…</h1>
          <p className={styles.stateBody}>لحظات وهتظهر جاهزة للطباعة.</p>
        </div>
      </main>
    );
  }

  if (state === "notfound" || state === "error" || !certificate) {
    return (
      <main className={styles.page}>
        <div className={styles.stateCard}>
          <h1 className={styles.stateTitle}>
            {state === "notfound" ? "الشهادة مش موجودة" : "تعذر تحميل الشهادة"}
          </h1>
          <p className={styles.stateBody}>
            {state === "notfound"
              ? "الرمز غير معروف أو الشهادة مش مربوطة بحسابك."
              : "حصلت مشكلة أثناء تحميل الشهادة. حاول تحدّث الصفحة."}
          </p>
          <Link className={styles.primaryLink} href={backHref}>
            رجوع
          </Link>
        </div>
      </main>
    );
  }

  if (certificate.status === "REVOKED") {
    return (
      <main className={styles.page}>
        <div className={styles.stateCard}>
          <h1 className={styles.stateTitle}>الشهادة ملغاة</h1>
          <p className={styles.stateBody}>
            الشهادة «{certificate.code}» اتلغت، ومش متاح طباعتها كشهادة سارية.
            صفحة التحقق هتوضّح حالتها.
          </p>
          <div className={styles.stateActions}>
            <Link
              className={styles.primaryLink}
              href={`/verify/${encodeURIComponent(certificate.code)}`}
            >
              صفحة التحقق
            </Link>
            <Link className={styles.ghostBtn} href={backHref}>
              رجوع
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const issuedOn = new Intl.DateTimeFormat(
    certLang === "ar" ? "ar-EG" : "en-GB",
    { dateStyle: "long" },
  ).format(new Date(certificate.issuedAt));

  return (
    <main className={styles.page}>
      <div className={styles.toolbar}>
        <Link className={styles.ghostBtn} href={backHref}>
          ← رجوع
        </Link>
        <div className={styles.actions}>
          <div
            className={styles.langToggle}
            role="group"
            aria-label="لغة الشهادة"
          >
            <button
              type="button"
              className={styles.langBtn}
              data-active={certLang === "en"}
              aria-pressed={certLang === "en"}
              onClick={() => setCertLang("en")}
            >
              English
            </button>
            <button
              type="button"
              className={styles.langBtn}
              data-active={certLang === "ar"}
              aria-pressed={certLang === "ar"}
              onClick={() => setCertLang("ar")}
            >
              العربية
            </button>
          </div>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => window.print()}
          >
            طباعة / حفظ PDF
          </button>
          <Link
            className={styles.ghostBtn}
            href={`/verify/${encodeURIComponent(certificate.code)}`}
          >
            صفحة التحقق
          </Link>
        </div>
      </div>

      <p className={styles.hint} role="note">
        من نافذة الطباعة اختار «حفظ كـ PDF» عشان تحتفظ بنسخة من الشهادة.
      </p>

      <div className={styles.sheet}>
        <Certificate
          variant="issued"
          studentName={certificate.studentName}
          courseTitle={certificate.course?.title ?? ""}
          subject={certificate.subject as CertificateSubject}
          performanceLevel={certificate.performanceLevel as PerformanceLevel}
          courseLevel={certificate.courseLevel as CourseLevel}
          lang={certLang}
          issuer={certificate.tenant?.name ?? "منصة سند التعليمية"}
          instructorName={
            certificate.course?.teacher?.name ??
            certificate.tenant?.name ??
            "SANAD"
          }
          serialNumber={certificate.code}
          dateLabel={issuedOn}
          code={certificate.code}
          verifyUrl={
            origin ? `${origin}/verify/${certificate.code}` : undefined
          }
        />
      </div>
    </main>
  );
}
