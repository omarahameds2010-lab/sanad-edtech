import type { Lang } from "@/app/components/landing/dict";

/**
 * Student workspace copy. The landing dictionary owns the public pages; this
 * one keeps the signed-in dashboard, dock and command-center widgets in the
 * same language the student picked on the landing page.
 */
export interface StudentDict {
  nav: {
    navAria: string;
    dashboard: string;
    courses: string;
    assignments: string;
    exams: string;
    sanad: string;
    search: string;
    searchTitle: string;
    searchAria: string;
    focus: string;
    focusExit: string;
    themeLight: string;
    themeDark: string;
    themeLightTitle: string;
    themeDarkTitle: string;
    menu: string;
    openMenu: string;
    closeMenu: string;
    profile: string;
    logout: string;
    account: string;
    language: string;
    online: string;
  };
  dashboard: {
    loginPrompt: string;
    loginLink: string;
    loadError: string;
    friend: string;
    eyebrow: string;
    greeting: (name: string) => string;
    enrolled: (count: string) => string;
    noCourses: string;
    continueLearning: string;
    browseCourses: string;
    overallTitle: string;
    orbitNote: string;
    statCourses: string;
    statOpen: string;
    statSubmissions: string;
    agendaTitle: string;
    assignments: string;
    exams: string;
    chartTitle: string;
    chartSub: string;
    passportsTitle: string;
    badgesTitle: string;
    chainTitle: string;
  };
  widgets: {
    chartActivity: (count: number) => string;
    chartAria: (day: string, count: number) => string;
    chartMore: (count: number) => string;
    chartNoActivity: string;
    chartEmpty: string;
    chartToday: string;
    agendaEmpty: string;
    badgeEarnedAt: (date: string) => string;
    badgeEarned: string;
    badgeLocked: string;
    passportCalculating: string;
    passportOpen: string;
    resumeEyebrow: string;
    resumeNoTargetTitle: string;
    resumeNoTargetBody: string;
    resumeOpenCourses: string;
    resumeContinue: string;
    feedbackFrom: (name: string) => string;
    feedbackFromTeacher: string;
    feedbackScore: (score: number) => string;
    openAssignment: string;
    chainNodes: [string, string, string];
    chainOpen: string;
    chainCurrent: string;
    chainLocked: string;
    chainNote: string;
    loading: string;
    emptyTitle: string;
    emptyBody: string;
    emptyCta: string;
  };
  logout: {
    eyebrow: string;
    title: string;
    body: string;
    confirm: string;
    cancel: string;
    busyLabel: string;
  };
}

export const studentDict: Record<Lang, StudentDict> = {
  ar: {
    nav: {
      navAria: "تنقل الطالب",
      dashboard: "لوحتي",
      courses: "كورساتي",
      assignments: "واجباتي",
      exams: "اختباراتي",
      sanad: "سند",
      search: "بحث سريع",
      searchTitle: "بحث سريع — Ctrl+K",
      searchAria: "بحث سريع (Ctrl+K)",
      focus: "وضع التركيز",
      focusExit: "إلغاء وضع التركيز",
      themeLight: "التحويل إلى الوضع الأكاديمي المضيء",
      themeDark: "التحويل إلى الوضع المظلم",
      themeLightTitle: "الوضع الأكاديمي المضيء",
      themeDarkTitle: "الوضع المظلم",
      menu: "القائمة",
      openMenu: "فتح القائمة",
      closeMenu: "إغلاق القائمة",
      profile: "الملف الشخصي",
      logout: "تسجيل الخروج",
      account: "حسابي",
      language: "اللغة",
      online: "متصل",
    },
    dashboard: {
      loginPrompt: "سجّل الدخول أولًا.",
      loginLink: "تسجيل الدخول",
      loadError: "تعذر تحميل اللوحة",
      friend: "صديق سند",
      eyebrow: "مسارك منظم — وكل خطوة محسوبة",
      greeting: (name) => `أهلاً ${name}، جاهز لخطوتك التالية؟`,
      enrolled: (count) => `مسجل في ${count} — أكمل من حيث توقفت.`,
      noCourses: "اختر كورسك الأول وابدأ الرحلة.",
      continueLearning: "أكمل التعلم",
      browseCourses: "تصفح الكورسات",
      overallTitle: "تقدمك الكلي",
      orbitNote: "مفتوح من مسارك",
      statCourses: "كورساتي",
      statOpen: "دروس مفتوحة",
      statSubmissions: "تسليماتي",
      agendaTitle: "المهام والمواعيد",
      assignments: "واجباتي",
      exams: "اختباراتي",
      chartTitle: "إشارة التعلم",
      chartSub: "آخر ٧ أيام — من سجل السيرفر",
      passportsTitle: "جوازاتك الدراسية",
      badgesTitle: "رف الإنجازات",
      chainTitle: "شفافية التقدم",
    },
    widgets: {
      chartActivity: (count) => (count === 1 ? "نشاط واحد" : `${count} أنشطة`),
      chartAria: (day, count) => `${day} — ${count} نشاط`,
      chartMore: (count) => `+${count} تاني`,
      chartNoActivity: "مفيش نشاط",
      chartEmpty: "لسه مفيش نشاط في آخر ٧ أيام.",
      chartToday: "النهاردة",
      agendaEmpty: "مفيش مهام مفتوحة دلوقتي.",
      badgeEarnedAt: (date) => `اتكسبت ${date}`,
      badgeEarned: "مكسوبة",
      badgeLocked: "لسه",
      passportCalculating: "جاري حساب التقدم…",
      passportOpen: "افتح المسار",
      resumeEyebrow: "أكمل من حيث توقفت",
      resumeNoTargetTitle: "كل مساراتك متاحة — اختار درسك الجاي",
      resumeNoTargetBody: "مفتاح المسار بيتفتح تلقائيًا مع كل خطوة بتخلصها.",
      resumeOpenCourses: "افتح كورساتي",
      resumeContinue: "أكمل التعلم الآن",
      feedbackFrom: (name) => `آخر ملاحظة من ${name}`,
      feedbackFromTeacher: "آخر ملاحظة من مدرسك",
      feedbackScore: (score) => `الدرجة ${score}`,
      openAssignment: "افتح الواجب",
      chainNodes: ["واجب", "امتحان", "الدرس التالي"],
      chainOpen: "مفتوح",
      chainCurrent: "الحالي",
      chainLocked: "مقفل",
      chainNote:
        "محاكاة توضيحية — اضغط أي عقدة: تقدمك الحقيقي يعتمد كليًا على الدخول والتفاعل، والسيرفر وحده يملك التوقيت. التلاعب بساعة المتصفح لا يجدي.",
      loading: "جاري تحميل لوحتك",
      emptyTitle: "اختر كورسك الأول وابدأ الرحلة",
      emptyBody: "لسه مش مسجل في أي كورس — أول خطوة على بعد ضغطة واحدة.",
      emptyCta: "تصفح الكورسات",
    },
    logout: {
      eyebrow: "تسجيل الخروج",
      title: "متأكد إنك عايز تسجّل خروجك يا صحبي؟ 😊",
      body: "الجلسة هتتقفل على الجهاز ده، وهتحتاج تسجّل دخول تاني عشان تكمل. أي حاجة لسه مكتوبة هتضيع.",
      confirm: "أيوه، سجّل خروجي",
      cancel: "خليني أكمل",
      busyLabel: "لحظة واحدة…",
    },
  },
  en: {
    nav: {
      navAria: "Student navigation",
      dashboard: "My Space",
      courses: "My courses",
      assignments: "My assignments",
      exams: "My exams",
      sanad: "Sanad",
      search: "Quick search",
      searchTitle: "Quick search — Ctrl+K",
      searchAria: "Quick search (Ctrl+K)",
      focus: "Focus mode",
      focusExit: "Exit focus mode",
      themeLight: "Switch to light academic mode",
      themeDark: "Switch to dark mode",
      themeLightTitle: "Light academic mode",
      themeDarkTitle: "Dark mode",
      menu: "Menu",
      openMenu: "Open menu",
      closeMenu: "Close menu",
      profile: "Profile",
      logout: "Log out",
      account: "My account",
      language: "Language",
      online: "Online",
    },
    dashboard: {
      loginPrompt: "Please log in first.",
      loginLink: "Log in",
      loadError: "We couldn't load your dashboard.",
      friend: "Sanad friend",
      eyebrow: "Your path, organized — every step counts",
      greeting: (name) => `Welcome, ${name}. Ready for your next step?`,
      enrolled: (count) =>
        `Enrolled in ${count} — continue where you left off.`,
      noCourses: "Pick your first course and start the journey.",
      continueLearning: "Continue learning",
      browseCourses: "Browse courses",
      overallTitle: "Overall progress",
      orbitNote: "open across your path",
      statCourses: "My courses",
      statOpen: "Open lessons",
      statSubmissions: "My submissions",
      agendaTitle: "Tasks & dates",
      assignments: "My assignments",
      exams: "My exams",
      chartTitle: "Learning signal",
      chartSub: "Last 7 days — from server activity",
      passportsTitle: "Course passports",
      badgesTitle: "Achievement shelf",
      chainTitle: "Progress transparency",
    },
    widgets: {
      chartActivity: (count) =>
        count === 1 ? "1 activity" : `${count} activities`,
      chartAria: (day, count) =>
        `${day} — ${count} ${count === 1 ? "activity" : "activities"}`,
      chartMore: (count) => `+${count} more`,
      chartNoActivity: "No activity",
      chartEmpty: "No activity in the last 7 days yet.",
      chartToday: "Today",
      agendaEmpty: "No open tasks right now.",
      badgeEarnedAt: (date) => `Earned ${date}`,
      badgeEarned: "Earned",
      badgeLocked: "Not yet",
      passportCalculating: "Calculating progress…",
      passportOpen: "Open path",
      resumeEyebrow: "Continue where you left off",
      resumeNoTargetTitle: "All your paths are open — pick your next lesson",
      resumeNoTargetBody:
        "Your path key opens automatically after every completed step.",
      resumeOpenCourses: "Open my courses",
      resumeContinue: "Continue learning now",
      feedbackFrom: (name) => `Latest note from ${name}`,
      feedbackFromTeacher: "Latest note from your teacher",
      feedbackScore: (score) => `Score ${score}`,
      openAssignment: "Open assignment",
      chainNodes: ["Assignment", "Exam", "Next lesson"],
      chainOpen: "Open",
      chainCurrent: "Current",
      chainLocked: "Locked",
      chainNote:
        "An illustrative simulation — tap any node. Your real progress depends only on entry and activity, and the server owns the timing. Changing your browser clock does nothing.",
      loading: "Loading your dashboard",
      emptyTitle: "Pick your first course and start the journey",
      emptyBody:
        "You're not enrolled in a course yet — your first step is one click away.",
      emptyCta: "Browse courses",
    },
    logout: {
      eyebrow: "Log out",
      title: "Are you sure you want to log out? 😊",
      body: "This session will end on this device, and you'll need to log in again to continue. Anything not saved will be lost.",
      confirm: "Yes, log me out",
      cancel: "Keep going",
      busyLabel: "One moment…",
    },
  },
};

/** Locale used by the dashboard date formatter (server-driven dates only). */
export function dashboardDateLocale(lang: Lang): string {
  return lang === "ar" ? "ar-EG" : "en-GB";
}
