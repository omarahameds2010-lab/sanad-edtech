export interface SettingsCopy {
  locale: string;
  breadcrumb: { dashboard: string; current: string };
  title: string;
  notice: string;
  commandLabel: string;
  commandHint: string;
  indexAria: string;
  section: {
    identity: { title: string; lead: string };
    registration: { title: string; lead: string };
    security: { title: string; lead: string };
  };
  statusLabels: {
    PROVISIONING: string;
    ACTIVE: string;
    SUSPENDED: string;
    GRACE_PERIOD: string;
    ARCHIVED: string;
    unknown: string;
  };
  visibility: { public: string; private: string };
  rows: {
    spaceName: string;
    slug: string;
    status: string;
    teacherName: string;
    phone: string;
    sessions: string;
    theme: string;
    language: string;
    motion: string;
    valueEmpty: string;
    valueUnavailable: string;
    valueSessions: string;
    valueSessionsMany: string;
  };
  actions: {
    copySlug: string;
    slugCopied: string;
    openPublic: string;
    copyRegistration: string;
    copied: string;
    copyFailed: string;
    copyFailTitle: string;
    copySuccessTitle: string;
    whatsAppCta: string;
    showPhone: string;
    hidePhone: string;
    logoutHint: string;
    retry: string;
    copyFocusFailed: string;
    themeDark: string;
    themeLight: string;
    motionSystem: string;
    motionReduce: string;
  };
  hero: {
    urlLabel: string;
    copyLabel: string;
    copyDone: string;
    copyFailed: string;
    copyFocusFailed: string;
    shareLabel: string;
    whatsappMessage: (spaceName: string, url: string) => string;
    shareHint: string;
  };
  preview: { eyebrow: string; caption: string; openLabel: string };
  summary: { label: string };
  states: {
    loading: string;
    errorTitle: string;
    errorBody: string;
    errorRetry: string;
  };
  offline: string;
  palette: {
    category: string;
    jumpIdentity: string;
    jumpRegistration: string;
    jumpSecurity: string;
    copyRegistration: string;
    openPublic: string;
    signOut: string;
    signOutDescription: string;
  };
}

const ar: SettingsCopy = {
  locale: "ar",
  breadcrumb: { dashboard: "لوحة التحكم", current: "الإعدادات" },
  title: "الإعدادات",
  notice: "عرض البيانات الحالية فقط؛ لا يمكن التعديل من هذه الصفحة.",
  commandLabel: "ابحث أو نفّذ أمرًا",
  commandHint: "ابحث في الإعدادات أو نفّذ إجراء",
  indexAria: "أقسام الإعدادات",
  section: {
    identity: { title: "هوية المساحة", lead: "ما يعرّف مساحتك للطلاب." },
    registration: {
      title: "رابط الطلاب",
      lead: "الرابط الذي يفتح للطالب التسجيل في مساحتك.",
    },
    security: {
      title: "الأمان والجلسات",
      lead: "بيانات حسابك وجلستك الحالية.",
    },
  },
  statusLabels: {
    PROVISIONING: "قيد التجهيز",
    ACTIVE: "نشطة",
    SUSPENDED: "موقوفة مؤقتًا",
    GRACE_PERIOD: "فترة سماح",
    ARCHIVED: "مؤرشفة",
    unknown: "حالة غير معروفة",
  },
  visibility: { public: "يظهر للطلاب", private: "خاص بك" },
  rows: {
    spaceName: "اسم المساحة",
    slug: "المعرّف (slug)",
    status: "الحالة",
    teacherName: "اسم المدرس",
    phone: "رقم الموبايل",
    sessions: "الجلسات النشطة",
    theme: "المظهر",
    language: "اللغة",
    motion: "الحركة",
    valueEmpty: "غير محدد",
    valueUnavailable: "غير متاح",
    valueSessions: "جلسة",
    valueSessionsMany: "الجلسات",
  },
  actions: {
    copySlug: "نسخ المعرّف",
    slugCopied: "تم نسخ المعرّف",
    openPublic: "فتح صفحتك العامة",
    copyRegistration: "نسخ رابط التسجيل",
    copied: "تم النسخ",
    copyFailed: "تعذر النسخ — النص محدد، اضغط Ctrl+C أو Cmd+C.",
    copyFailTitle: "تعذر نسخ رابط التسجيل.",
    copySuccessTitle: "تم نسخ رابط التسجيل.",
    whatsAppCta: "مشاركة عبر واتساب",
    showPhone: "إظهار",
    hidePhone: "إخفاء",
    logoutHint: "لو خلصت شغلك، اقفل الجلسة بأمان.",
    retry: "حاول تاني",
    copyFocusFailed: "حدّد النص لتقوم بنسخه يدويًا.",
    themeDark: "داكن",
    themeLight: "فاتح",
    motionSystem: "حسب النظام",
    motionReduce: "تقليل الحركة",
  },
  hero: {
    urlLabel: "رابط تسجيل الطلاب",
    copyLabel: "نسخ الرابط",
    copyDone: "تم نسخ الرابط",
    copyFailed: "تعذر النسخ — النص محدد.",
    copyFocusFailed: "حدّد الرابط لتقوم بنسخه يدويًا.",
    shareLabel: "مشاركة عبر واتساب",
    whatsappMessage: (spaceName: string, url: string) =>
      `سجّل في منصة ${spaceName} من هنا: ${url}`,
    shareHint: "المشاركة عبر تطبيق الواتساب.",
  },
  preview: {
    eyebrow: "كيف يرى الطالب",
    caption: "نفس الكارت الظاهر في دليل المعلمين.",
    openLabel: "افتح الدليل",
  },
  summary: { label: "ملخص المساحة" },
  states: {
    loading: "جارٍ تحميل الإعدادات…",
    errorTitle: "تعذر تحميل الإعدادات",
    errorBody: "حصلت مشكلة أثناء جلب بيانات المساحة. جرّب تاني.",
    errorRetry: "حاول تاني",
  },
  offline: "أنت غير متصل بالإنترنت — بعض البيانات قد تكون قديمة.",
  palette: {
    category: "الإعدادات",
    jumpIdentity: "اذهب إلى هوية المساحة",
    jumpRegistration: "اذهب إلى رابط الطلاب",
    jumpSecurity: "اذهب إلى الأمان والجلسات",
    copyRegistration: "انسخ رابط تسجيل الطلاب",
    openPublic: "افتح صفحتك العامة",
    signOut: "تسجيل الخروج",
    signOutDescription: "إنهاء الجلسة الحالية",
  },
};

const en: SettingsCopy = {
  locale: "en",
  breadcrumb: { dashboard: "Dashboard", current: "Settings" },
  title: "Settings",
  notice: "Current data is read-only; nothing can be edited from this page.",
  commandLabel: "Search or run a command",
  commandHint: "Search settings or run an action",
  indexAria: "Settings sections",
  section: {
    identity: {
      title: "Space identity",
      lead: "What identifies your space for students.",
    },
    registration: {
      title: "Student link",
      lead: "The link students use to register for your space.",
    },
    security: {
      title: "Security & sessions",
      lead: "Your account data and current session.",
    },
  },
  statusLabels: {
    PROVISIONING: "Provisioning",
    ACTIVE: "Active",
    SUSPENDED: "Suspended",
    GRACE_PERIOD: "Grace period",
    ARCHIVED: "Archived",
    unknown: "Unknown status",
  },
  visibility: { public: "Public", private: "Private" },
  rows: {
    spaceName: "Space name",
    slug: "Identifier (slug)",
    status: "Status",
    teacherName: "Teacher name",
    phone: "Phone number",
    sessions: "Active sessions",
    theme: "Theme",
    language: "Language",
    motion: "Motion",
    valueEmpty: "Not set",
    valueUnavailable: "Unavailable",
    valueSessions: "session",
    valueSessionsMany: "sessions",
  },
  actions: {
    copySlug: "Copy identifier",
    slugCopied: "Identifier copied",
    openPublic: "Open your public page",
    copyRegistration: "Copy registration link",
    copied: "Copied",
    copyFailed: "Copy failed — text selected, copy manually.",
    copyFailTitle: "Could not copy the link.",
    copySuccessTitle: "Registration link copied.",
    whatsAppCta: "Share via WhatsApp",
    showPhone: "Show",
    hidePhone: "Hide",
    logoutHint: "When you are done, close your session safely.",
    retry: "Retry",
    copyFocusFailed: "Select the text to copy it manually.",
    themeDark: "Dark",
    themeLight: "Light",
    motionSystem: "Follow system",
    motionReduce: "Reduce motion",
  },
  hero: {
    urlLabel: "Student registration URL",
    copyLabel: "Copy link",
    copyDone: "Link copied",
    copyFailed: "Copy failed — text selected.",
    copyFocusFailed: "Select the URL to copy it manually.",
    shareLabel: "Share via WhatsApp",
    whatsappMessage: (spaceName: string, url: string) =>
      `Join ${spaceName} on Sanad: ${url}`,
    shareHint: "Shared through the WhatsApp app.",
  },
  preview: {
    eyebrow: "How students see it",
    caption: "The same card shown in the teacher directory.",
    openLabel: "Open directory",
  },
  summary: { label: "Space summary" },
  states: {
    loading: "Loading settings…",
    errorTitle: "Could not load settings",
    errorBody: "Something went wrong while loading the workspace data. Retry.",
    errorRetry: "Retry",
  },
  offline: "You are offline — some data may be stale.",
  palette: {
    category: "Settings",
    jumpIdentity: "Go to space identity",
    jumpRegistration: "Go to student link",
    jumpSecurity: "Go to security & sessions",
    copyRegistration: "Copy student registration link",
    openPublic: "Open your public page",
    signOut: "Sign out",
    signOutDescription: "End the current session",
  },
};

export const settingsCopy: Record<"ar" | "en", SettingsCopy> = { ar, en };

export function settingsCopyFor(lang: "ar" | "en"): SettingsCopy {
  return settingsCopy[lang];
}
