"use client";

import Link from "next/link";
import { useState } from "react";
import { useLang } from "@/app/components/landing/i18n";
import { Certificate } from "./Certificate";
import {
  CERTIFICATE_SUBJECTS,
  COURSE_LEVELS,
  PERFORMANCE_LEVELS,
  SAMPLE_CERTIFICATE,
  certificatePreviewCopy,
  type CertificateLang,
  type CertificateSubject,
  type CourseLevel,
  type PerformanceLevel,
} from "./certificate-types";
import styles from "./CertificatePreview.module.css";

export function CertificatePreview() {
  const { lang } = useLang();
  const [certificateLang, setCertificateLang] = useState<CertificateLang>(lang);
  const [studentName, setStudentName] = useState<string>(SAMPLE_CERTIFICATE.studentName);
  const [courseTitle, setCourseTitle] = useState<string>(SAMPLE_CERTIFICATE.courseTitle);
  const [subject, setSubject] = useState<CertificateSubject>("coding");
  const [performanceLevel, setPerformanceLevel] = useState<PerformanceLevel>("gold");
  const [courseLevel, setCourseLevel] = useState<CourseLevel>("2");
  const [sampleDate, setSampleDate] = useState("");
  const [studentNameError, setStudentNameError] = useState("");
  const [courseTitleError, setCourseTitleError] = useState("");

  const copy = certificatePreviewCopy[lang];
  const dir = lang === "ar" ? "rtl" : "ltr";
  const nameInvalid = studentName.trim().length === 0;
  const courseInvalid = courseTitle.trim().length === 0;

  function validate() {
    setStudentNameError(nameInvalid ? copy.requiredHelp : "");
    setCourseTitleError(courseInvalid ? copy.requiredHelp : "");
  }

  function printCertificate() {
    validate();
    if (nameInvalid || courseInvalid) return;
    window.print();
  }

  return (
    <main className={styles.page} dir={dir} lang={lang}>
      <section className={styles.hero} aria-labelledby="certificate-preview-title">
        <div className={styles.heroText}>
          <p className={styles.kicker}>{copy.livePreview}</p>
          <h1 id="certificate-preview-title">{copy.title}</h1>
          <p>{copy.lead}</p>
        </div>
        <div className={styles.topActions}>
          <Link className={styles.secondaryButton} href="/">{copy.back}</Link>
          <button className={styles.primaryButton} type="button" onClick={printCertificate}>{copy.print}</button>
        </div>
      </section>

      <div className={styles.previewBanner} role="note">{copy.previewNotice}</div>

      <div className={styles.workspace}>
        <form className={styles.editor} noValidate onSubmit={(event) => event.preventDefault()}>
          <div className={styles.editorHeading}>
            <p className={styles.kicker}>{copy.editorTitle}</p>
            <h2>{copy.editorTitle}</h2>
            <p>{copy.editorLead}</p>
          </div>

          <div className={styles.field}>
            <label htmlFor="certificate-student-name">{copy.studentName} <span className={styles.required}>{copy.required}</span></label>
            <input
              id="certificate-student-name"
              value={studentName}
              required
              maxLength={120}
              aria-invalid={nameInvalid || Boolean(studentNameError)}
              aria-describedby="certificate-student-name-help"
              onChange={(event) => { setStudentName(event.target.value); if (event.target.value.trim()) setStudentNameError(""); }}
              onBlur={() => setStudentNameError(nameInvalid ? copy.requiredHelp : "")}
            />
            <small id="certificate-student-name-help" className={studentNameError ? styles.error : undefined}>{studentNameError || copy.requiredHelp}</small>
          </div>

          <div className={styles.field}>
            <label htmlFor="certificate-course-title">{copy.courseTitle} <span className={styles.required}>{copy.required}</span></label>
            <input
              id="certificate-course-title"
              value={courseTitle}
              required
              maxLength={180}
              aria-invalid={courseInvalid || Boolean(courseTitleError)}
              aria-describedby="certificate-course-title-help"
              onChange={(event) => { setCourseTitle(event.target.value); if (event.target.value.trim()) setCourseTitleError(""); }}
              onBlur={() => setCourseTitleError(courseInvalid ? copy.requiredHelp : "")}
            />
            <small id="certificate-course-title-help" className={courseTitleError ? styles.error : undefined}>{courseTitleError || copy.requiredHelp}</small>
          </div>

          <div className={styles.field}>
            <label htmlFor="certificate-subject">{copy.subject}</label>
            <select id="certificate-subject" value={subject} onChange={(event) => setSubject(event.target.value as CertificateSubject)}>
              {CERTIFICATE_SUBJECTS.map((value) => <option key={value} value={value}>{copy.subjects[value]}</option>)}
            </select>
          </div>

          <div className={styles.twoCols}>
            <div className={styles.field}>
              <label htmlFor="certificate-performance">{copy.performanceLevel}</label>
              <select id="certificate-performance" value={performanceLevel} onChange={(event) => setPerformanceLevel(event.target.value as PerformanceLevel)}>
                {PERFORMANCE_LEVELS.map((value) => <option key={value} value={value}>{copy.performance[value]}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="certificate-course-level">{copy.courseLevel}</label>
              <select id="certificate-course-level" value={courseLevel} onChange={(event) => setCourseLevel(event.target.value as CourseLevel)}>
                {COURSE_LEVELS.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="certificate-sample-date">{copy.optionalSampleDate}</label>
            <input id="certificate-sample-date" value={sampleDate} maxLength={80} onChange={(event) => setSampleDate(event.target.value)} />
          </div>

          <fieldset className={styles.languageField}>
            <legend>{copy.language}</legend>
            <div className={styles.segmented}>
              <button type="button" aria-pressed={certificateLang === "ar"} onClick={() => setCertificateLang("ar")}>{copy.languageArabic}</button>
              <button type="button" aria-pressed={certificateLang === "en"} onClick={() => setCertificateLang("en")}>{copy.languageEnglish}</button>
            </div>
          </fieldset>

          <p className={styles.backendNote}>{copy.futureBackend}</p>
        </form>

        <section className={styles.previewColumn} aria-label={copy.livePreview}>
          <div className={styles.previewHeading}>
            <h2>{copy.livePreview}</h2>
            <span>{copy.previewNotice}</span>
          </div>
          <Certificate
            studentName={studentName}
            courseTitle={courseTitle}
            subject={subject}
            performanceLevel={performanceLevel}
            courseLevel={courseLevel}
            lang={certificateLang}
            issuer="SANAD"
            dateLabel={sampleDate.trim() || undefined}
            previewLabel={certificatePreviewCopy[certificateLang].previewNotice}
          />
        </section>
      </div>

      <section className={styles.printNote} aria-label={copy.print}>
        <h2>{copy.print}</h2>
        <p>{copy.futureBackend}</p>
        <button className={styles.primaryButton} type="button" onClick={printCertificate}>{copy.print}</button>
      </section>
    </main>
  );
}
