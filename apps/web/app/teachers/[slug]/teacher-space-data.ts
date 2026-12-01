import type { Dict, Lang } from "../../components/landing/dict";

/* ------------------------------------------------------------------
   Per-teacher course order + copy for the shared teacher-space shell.
   The public page still fetches every number (lessons, exams, duration,
   price) from the API; these records only choose which courses belong
   to the space and how the space speaks about them.
   ------------------------------------------------------------------ */

export const SALEH_COURSES = [
  { slug: "arabic-1-prep", numeral: "١", full: true },
  { slug: "arabic-2-prep", numeral: "٢", full: false },
  { slug: "arabic-3-prep", numeral: "٣", full: false },
] as const;

export const AHMED_COURSES = [
  { slug: "arabic-2-bacc-term", numeral: "١", full: true },
  { slug: "arabic-2-bacc-month", numeral: "٢", full: false },
  { slug: "arabic-1-sec-term", numeral: "٣", full: true },
  { slug: "arabic-1-sec-month", numeral: "٤", full: false },
] as const;

export type TeacherSpaceCopy = Dict["teacherSpace"];

export const AHMED_SPACE: Record<Lang, TeacherSpaceCopy> = {
  ar: {
    stage: "المرحلة الثانوية",
    tagline: "اللغة العربية مش حفظ… فهم، تدريب، ودرجة.",
    coursesCount: "٤ مسارات",
    bio: "مستر أحمد جمال — اللغة العربية للمرحلة الثانوية. شرح يبني الفكرة من القاعدة، وتدريب على نمط الامتحان، ومتابعة تخلي الطالب عارف خطوته الجاية. مسارات ترم وشهر لتانية بكالوريا وأولى ثانوي.",
    focus: ["نحو", "بلاغة", "نصوص", "تدريب امتحانات"],
    ctaPrimary: "استكشف المسارات",
    ctaSecondary: "تسجيل الدخول",
    ctaPrimaryHref: "#courses",
    ctaSecondaryHref: "/login?tenant=ahmed-gamal",
    coursesSection: {
      eyebrow: "مسارات المستر أحمد جمال",
      title: "ترم كامل أو شهر مكثف — اختار اللي يناسبك.",
      lead: "أربعة مسارات واضحة: تانية بكالوريا وأولى ثانوي. كل مسار فيه خطة، تدريب، واختبار — والبداية دايمًا من اللي محتاجه.",
      view: "ادخل الكورس",
      full: "المسار الكامل: ترم",
      open: "متاح الآن",
    },
    courses: [
      {
        slug: "arabic-2-bacc-term",
        grade: "تانية بكالوريا · ترم",
        desc: "منهج الترم كامل لتانية بكالوريا: قواعد، بلاغة، نصوص، وتدريب على نمط الامتحان — خطوة بخطوة.",
      },
      {
        slug: "arabic-2-bacc-month",
        grade: "تانية بكالوريا · شهر",
        desc: "مراجعة مكثفة في شهر: أهم القواعد ومهارات الإجابة، مع تدريبات قصيرة ومتابعة.",
      },
      {
        slug: "arabic-1-sec-term",
        grade: "أولى ثانوي · ترم",
        desc: "أساسيات اللغة العربية لأولى ثانوي: نحو، بلاغة، ونصوص — بناء قوي من أول الترم.",
      },
      {
        slug: "arabic-1-sec-month",
        grade: "أولى ثانوي · شهر",
        desc: "مسار شهر مكثف لأولى ثانوي: أهم المهارات والقواعد، ومراجعة سريعة قبل الامتحان.",
      },
    ],
    triad: [
      {
        icon: "unlock",
        title: "خطوة واضحة من أول يوم",
        body: "المسار مرتب: درس، تدريب، اختبار — وكل خطوة بتفتح اللي بعدها، من غير تشتيت.",
      },
      {
        icon: "clock",
        title: "تدريب على وقت الامتحان",
        body: "اختبارات قصيرة ومؤقتة تعوّدك على إدارة الوقت قبل الامتحان الكبير.",
      },
      {
        icon: "brain",
        title: "فهم قبل الحفظ",
        body: "شرح يبني القاعدة من منطقها، وتدريب يكشف اللي محتاج تركيز أكتر — والدرجة النهائية باعتماد المعلم.",
      },
    ],
    final: {
      title: "ابدأ من المسار اللي يناسبك.",
      body: "تانية بكالوريا أو أولى ثانوي — ترم كامل أو شهر مكثف. اختار وابدأ بخطوة واضحة.",
      login: "تسجيل الدخول",
      signup: "تسجيل طالب جديد",
      browse: "كل الكورسات",
    },
    footerNote: "مستر أحمد جمال · مساحة تعليمية على سند",
    mobileCta: "اختر مسارك",
    mobileCtaHref: "#courses",
  },
  en: {
    stage: "Secondary stage",
    tagline:
      "Arabic isn't memorization — it's understanding, practice, and the mark.",
    coursesCount: "4 tracks",
    bio: "Mr. Ahmed Gamal — Arabic for the secondary stage. Explanations that build the rule, practice that follows the exam pattern, and a clear next step. Term and month tracks for 2nd Baccalaureate and 1st Secondary.",
    focus: ["Grammar", "Rhetoric", "Texts", "Exam practice"],
    ctaPrimary: "Explore the tracks",
    ctaSecondary: "Log in",
    ctaPrimaryHref: "#courses",
    ctaSecondaryHref: "/login?tenant=ahmed-gamal",
    coursesSection: {
      eyebrow: "Mr. Ahmed Gamal's tracks",
      title: "A full term or an intensive month — pick your pace.",
      lead: "Four clear tracks: 2nd Baccalaureate and 1st Secondary. Every track has a plan, practice, and a diagnostic exam — and starts from what you actually need.",
      view: "View course",
      full: "Full term track",
      open: "Available now",
    },
    courses: [
      {
        slug: "arabic-2-bacc-term",
        grade: "2nd Baccalaureate · Term",
        desc: "The full term for 2nd Baccalaureate: grammar, rhetoric, texts, and exam-pattern practice — step by step.",
      },
      {
        slug: "arabic-2-bacc-month",
        grade: "2nd Baccalaureate · Month",
        desc: "An intensive month: the core rules and answer skills, with short practice and follow-up.",
      },
      {
        slug: "arabic-1-sec-term",
        grade: "1st Secondary · Term",
        desc: "Arabic foundations for 1st Secondary: grammar, rhetoric, and texts — built strong from day one.",
      },
      {
        slug: "arabic-1-sec-month",
        grade: "1st Secondary · Month",
        desc: "A focused month for 1st Secondary: the key skills and rules, with a quick review before the exam.",
      },
    ],
    triad: [
      {
        icon: "unlock",
        title: "A clear step from day one",
        body: "The path is ordered: lesson, practice, exam — each step opens the next, with no noise.",
      },
      {
        icon: "clock",
        title: "Practice against exam time",
        body: "Short timed checks get you used to managing the clock before the big exam.",
      },
      {
        icon: "brain",
        title: "Understanding before memorization",
        body: "Explanations build the rule from its logic, and practice shows what needs more focus — the final grade stays with the teacher.",
      },
    ],
    final: {
      title: "Start from the track that fits you.",
      body: "2nd Baccalaureate or 1st Secondary — a full term or an intensive month. Pick one and start with a clear step.",
      login: "Log in",
      signup: "Create a student account",
      browse: "All courses",
    },
    footerNote: "Mr. Ahmed Gamal · a teaching space on Sanad",
    mobileCta: "Pick your track",
    mobileCtaHref: "#courses",
  },
};
