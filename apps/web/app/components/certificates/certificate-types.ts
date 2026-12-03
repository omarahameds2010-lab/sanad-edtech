export type CertificateLang = "ar" | "en";
export type CertificateSubject =
  | "coding"
  | "arabic"
  | "math"
  | "science"
  | "physics"
  | "ai";
export type PerformanceLevel = "bronze" | "silver" | "gold" | "platinum" | "diamond";
export type CourseLevel = "1" | "2" | "3" | "X";

export interface CertificateData {
  studentName: string;
  courseTitle: string;
  subject: CertificateSubject;
  performanceLevel: PerformanceLevel;
  courseLevel: CourseLevel;
  lang: CertificateLang;
  issuer: string;
  /** Optional illustrative date only; never a real issued date. */
  dateLabel?: string;
  /** Optional visible preview marker; preview-only is always rendered anyway. */
  previewLabel?: string;
}

export const PERFORMANCE_LEVELS = ["bronze", "silver", "gold", "platinum", "diamond"] as const satisfies readonly PerformanceLevel[];
export const COURSE_LEVELS = ["1", "2", "3", "X"] as const satisfies readonly CourseLevel[];
export const CERTIFICATE_SUBJECTS = ["coding", "arabic", "math", "science", "physics", "ai"] as const satisfies readonly CertificateSubject[];

export const certificateCopy = {
  ar: {
    brand: "سند",
    platform: "منصة سند التعليمية",
    eyebrow: "شهادة تجريبية",
    title: "شهادة إنجاز",
    achievement: "شهادة توضيحية تعليمية",
    awardedTo: "تُمنح لـ",
    completed: "لتقدير مسار التعلّم المكتمل في",
    course: "الدورة",
    subject: "المجال",
    performanceLevel: "مستوى الأداء",
    courseLevel: "مستوى الدورة",
    date: "تاريخ تجريبي",
    issuedBy: "تصميم توضيحي من",
    seal: "عنصر زخرفي تجريبي",
    previewOnly: "معاينة فقط — هذه الشهادة غير صادرة وغير قابلة للتحقق.",
    previewOnlyPrint: "معاينة فقط — غير صادرة وغير قابلة للتحقق.",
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
    awardedTo: "Awarded to",
    completed: "in recognition of the completed learning path in",
    course: "Course",
    subject: "Subject",
    performanceLevel: "Performance level",
    courseLevel: "Course level",
    date: "Sample date",
    issuedBy: "Design preview by",
    seal: "Original decorative preview seal",
    previewOnly: "PREVIEW ONLY — This certificate has not been issued and cannot be verified.",
    previewOnlyPrint: "PREVIEW ONLY — not issued; cannot be verified.",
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
    editorLead: "Your changes update the preview live and are not saved as an official record.",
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
    previewNotice: "PREVIEW ONLY — This certificate has not been issued and cannot be verified.",
    livePreview: "Live preview",
    futureBackend: "Real issuance and verification require a later backend phase.",
    languageArabic: "العربية",
    languageEnglish: "English",
    performance: certificateCopy.en.performance,
    subjects: certificateCopy.en.subjects,
  },
} as const;

export const verifyCopy = {
  ar: {
    title: "واجهة تحقق شكلية",
    lead: "هذه واجهة مبدئية فقط. التحقق الفعلي غير متاح بعد.",
    code: "رمز توضيحي من الرابط",
    status: "غير مؤكد / غير متاح",
    unavailable: "التحقق الفعلي غير متاح بعد.",
    backend: "إصدار الشهادات والتحقق منها يتطلبان backend في مرحلة لاحقة.",
    previewOnly: "معاينة فقط — هذه الشهادة غير صادرة وغير قابلة للتحقق.",
    back: "العودة إلى المعاينة",
  },
  en: {
    title: "Illustrative verification interface",
    lead: "This is an initial interface only. Real verification is not available yet.",
    code: "Illustrative code from link",
    status: "Unconfirmed / unavailable",
    unavailable: "Real verification is not available yet.",
    backend: "Certificate issuance and verification require backend work in a later phase.",
    previewOnly: "PREVIEW ONLY — This certificate has not been issued and cannot be verified.",
    back: "Back to preview",
  },
} as const;

export const SAMPLE_CERTIFICATE = {
  studentName: "اسم طالب تجريبي / Sample Student",
  courseTitle: "دورة تجريبية في التعلّم / Sample Learning Course",
  issuer: "SANAD",
} as const;
