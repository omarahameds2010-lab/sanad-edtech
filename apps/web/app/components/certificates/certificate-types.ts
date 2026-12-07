export type CertificateLang = "ar" | "en";
export type CertificateSubject =
  "coding" | "arabic" | "math" | "science" | "physics" | "ai";
export type PerformanceLevel =
  "bronze" | "silver" | "gold" | "platinum" | "diamond";
export type CourseLevel = "1" | "2" | "3" | "X";

export interface CertificateData {
  studentName: string;
  courseTitle: string;
  subject: CertificateSubject;
  performanceLevel: PerformanceLevel;
  courseLevel: CourseLevel;
  lang: CertificateLang;
  issuer: string;
  /** The course instructor's name, printed next to the seal. */
  instructorName?: string;
  /** Visible serial number; the issued certificate passes its real code. */
  serialNumber?: string;
  /** Optional illustrative date only; never a real issued date. */
  dateLabel?: string;
  /** Optional visible preview marker; preview-only is always rendered anyway. */
  previewLabel?: string;
}

export const PERFORMANCE_LEVELS = [
  "bronze",
  "silver",
  "gold",
  "platinum",
  "diamond",
] as const satisfies readonly PerformanceLevel[];
export const COURSE_LEVELS = [
  "1",
  "2",
  "3",
  "X",
] as const satisfies readonly CourseLevel[];
export const CERTIFICATE_SUBJECTS = [
  "coding",
  "arabic",
  "math",
  "science",
  "physics",
  "ai",
] as const satisfies readonly CertificateSubject[];

export const certificateCopy = {
  ar: {
    brand: "سند",
    platform: "منصة سند التعليمية",
    eyebrow: "شهادة تجريبية",
    title: "شهادة إنجاز",
    achievement: "شهادة توضيحية تعليمية",
    achievementIssued: "شهادة معتمدة برمز تحقق فريد",
    awardedTo: "تُمنح لـ",
    completed: "لتقدير مسار التعلّم المكتمل في",
    course: "الدورة",
    subject: "المجال",
    performanceLevel: "مستوى الأداء",
    courseLevel: "مستوى الدورة",
    date: "تاريخ تجريبي",
    issuedBy: "تصميم توضيحي من",
    seal: "عنصر زخرفي تجريبي",
    sealIssued: "ختم التحقق",
    signatureIssued: "توقيع المُصدر",
    previewOnly: "معاينة فقط — هذه الشهادة غير صادرة وغير قابلة للتحقق.",
    previewOnlyPrint: "معاينة فقط — غير صادرة وغير قابلة للتحقق.",
    verified: "شهادة موثّقة",
    issuedByLabel: "صادرة من",
    issuedOn: "تاريخ الإصدار",
    codeLabel: "رمز الشهادة",
    verifyNote: "تحقق من الشهادة عبر رمزها في صفحة التحقق.",
    certifyThat: "تشهد منصة سند التعليمية أن",
    completedCourse: "قد أتم بنجاح دورة",
    recognition:
      "تُمنح هذه الشهادة تقديرًا لالتزامه ومشاركته الفعّالة وإتمامه للمسار بنجاح.",
    serialNumber: "الرقم التسلسلي",
    category: "التصنيف",
    issueDate: "تاريخ الإصدار",
    sanadTeam: "فريق سند",
    tagline: "منصة تعليمية أثرها باقٍ",
    courseInstructor: "مدرّس الدورة",
    sampleDate: "—",
    subjects: {
      coding: "البرمجة",
      arabic: "اللغة العربية",
      math: "الرياضيات",
      science: "العلوم",
      physics: "الفيزياء",
      ai: "الذكاء الاصطناعي",
    },
    performance: {
      bronze: "Bronze — برونزي",
      silver: "Silver — فضي",
      gold: "Gold — ذهبي",
      platinum: "Platinum — بلاتيني",
      diamond: "Diamond — ماسي",
    },
  },
  en: {
    brand: "SANAD",
    platform: "SANAD Learning Platform",
    eyebrow: "Sample certificate",
    title: "Certificate of Achievement",
    achievement: "Illustrative learning certificate",
    achievementIssued: "Certified with a unique verification code",
    awardedTo: "Awarded to",
    completed: "in recognition of the completed learning path in",
    course: "Course",
    subject: "Subject",
    performanceLevel: "Performance level",
    courseLevel: "Course level",
    date: "Sample date",
    issuedBy: "Design preview by",
    seal: "Original decorative preview seal",
    sealIssued: "Verification seal",
    signatureIssued: "Issuer signature",
    previewOnly:
      "PREVIEW ONLY — This certificate has not been issued and cannot be verified.",
    previewOnlyPrint: "PREVIEW ONLY — not issued; cannot be verified.",
    verified: "Verified certificate",
    issuedByLabel: "Issued by",
    issuedOn: "Issued on",
    codeLabel: "Certificate code",
    verifyNote:
      "Verify this certificate with its code on the verification page.",
    certifyThat: "This is to certify that",
    completedCourse: "has successfully completed the course",
    recognition:
      "This certificate is awarded in recognition of your dedication, active participation, and successful completion.",
    serialNumber: "Serial Number",
    category: "Course Category",
    issueDate: "Issue Date",
    sanadTeam: "Sanad Team",
    tagline: "A trusted platform for lasting impact",
    courseInstructor: "Course Instructor",
    sampleDate: "—",
    subjects: {
      coding: "Coding",
      arabic: "Arabic language",
      math: "Mathematics",
      science: "Science",
      physics: "Physics",
      ai: "Artificial intelligence",
    },
    performance: {
      bronze: "Bronze",
      silver: "Silver",
      gold: "Gold",
      platinum: "Platinum",
      diamond: "Diamond",
    },
  },
} as const;

export const certificatePreviewCopy = {
  ar: {
    title: "معاينة شكل الشهادة",
    lead: "جرّب العناصر محليًا. كل البيانات تجريبية، والشهادة غير صادرة وغير قابلة للتحقق.",
    editorTitle: "تخصيص البيانات التجريبية",
    editorLead: "تغييراتك تظهر في المعاينة مباشرة ولا تحفظ كسجل رسمي.",
    studentName: "اسم الطالب",
    courseTitle: "اسم الدورة",
    subject: "المجال",
    performanceLevel: "مستوى الأداء",
    courseLevel: "مستوى الدورة",
    language: "لغة الشهادة",
    print: "طباعة / حفظ PDF",
    back: "العودة",
    required: "مطلوب",
    requiredHelp: "اكتب اسمًا غير فارغ.",
    optionalSampleDate: "تاريخ تجريبي اختياري",
    previewNotice: "معاينة فقط — هذه الشهادة غير صادرة وغير قابلة للتحقق.",
    livePreview: "معاينة حية",
    futureBackend: "الإصدار الحقيقي والتحقق يحتاجان مرحلة backend لاحقة.",
    languageArabic: "العربية",
    languageEnglish: "English",
    performance: certificateCopy.ar.performance,
    subjects: certificateCopy.ar.subjects,
  },
  en: {
    title: "Preview certificate design",
    lead: "Try everything locally. All data is sample data; the certificate has not been issued and cannot be verified.",
    editorTitle: "Customize sample data",
    editorLead:
      "Your changes update the preview live and are not saved as an official record.",
    studentName: "Student name",
    courseTitle: "Course title",
    subject: "Subject",
    performanceLevel: "Performance level",
    courseLevel: "Course level",
    language: "Certificate language",
    print: "Print / Save PDF",
    back: "Back",
    required: "Required",
    requiredHelp: "Enter a non-empty name.",
    optionalSampleDate: "Optional sample date",
    previewNotice:
      "PREVIEW ONLY — This certificate has not been issued and cannot be verified.",
    livePreview: "Live preview",
    futureBackend:
      "Real issuance and verification require a later backend phase.",
    languageArabic: "العربية",
    languageEnglish: "English",
    performance: certificateCopy.en.performance,
    subjects: certificateCopy.en.subjects,
  },
} as const;

export const verifyCopy = {
  ar: {
    title: "تحقق من الشهادة",
    lead: "نتيجة التحقق من الشهادة المعيارية.",
    code: "رمز الشهادة",
    checking: "جارٍ التحقق من الشهادة…",
    notFound: "لم تُصدر هذه الشهادة.",
    found: "تم العثور على الشهادة.",
    valid: "الشهادة سارية المفعول.",
    revoked: "الشهادة ملغاة.",
    error: "تعذر التحقق من الشهادة حالياً.",
    back: "العودة إلى المعاينة",
  },
  en: {
    title: "Verify certificate",
    lead: "Certificate verification result.",
    code: "Certificate code",
    checking: "Checking certificate…",
    notFound: "This certificate was not issued.",
    found: "Certificate found.",
    valid: "Certificate is currently valid.",
    revoked: "Certificate is revoked.",
    error: "Certificate verification is temporarily unavailable.",
    back: "Back to preview",
  },
} as const;

export const SAMPLE_CERTIFICATE = {
  studentName: "اسم طالب تجريبي / Sample Student",
  courseTitle: "دورة تجريبية في التعلّم / Sample Learning Course",
  issuer: "SANAD",
} as const;
