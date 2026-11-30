/**
 * Demo seed — مساحة مستر أحمد جمال (اللغة العربية — المرحلة الثانوية)
 *
 * Adds the teacher user and the four secondary tracks:
 *   - تانية بكالوريا: ترم + شهر
 *   - أولى ثانوي: ترم + شهر
 *
 * Idempotent: safe to run after seed:path2 and on every demo:seed/reset.
 * Run with an owner/superuser connection (MIGRATION_DATABASE_URL first),
 * never with the runtime app_user URL.
 */

import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

const databaseUrl =
  process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL or MIGRATION_DATABASE_URL is required to seed Mr. Ahmed Gamal's space.",
  );
}

const prisma = new PrismaClient({
  datasources: { db: { url: databaseUrl } },
});

const TENANT_SLUG = "sanad-demo";
const TEACHER_PHONE = process.env.AHMED_TEACHER_PHONE ?? "01000000003";
const TEACHER_NAME = "مستر أحمد جمال";
const TEACHER_PASSWORD =
  process.env.AHMED_TEACHER_PASSWORD ??
  process.env.DEMO_AHMED_PASSWORD ??
  "Ahmed-Arabic#2026";

interface CourseSeed {
  slug: string;
  title: string;
  grade: string;
  description: string;
  question: {
    text: string;
    options: { id: string; text: string }[];
    correctOptionId: string;
  };
}

const COURSES: CourseSeed[] = [
  {
    slug: "arabic-2-bacc-term",
    title: "اللغة العربية — تانية بكالوريا (ترم)",
    grade: "تانية بكالوريا",
    description:
      "منهج الترم كامل لتانية بكالوريا: قواعد، بلاغة، نصوص، وتدريب على نمط الامتحان — خطوة بخطوة.",
    question: {
      text: "أي الجمل الآتية تحتوي على مفعول مطلق؟",
      options: [
        { id: "a", text: "اجتهد الطالبُ." },
        { id: "b", text: "اجتهد الطالبُ اجتهادًا." },
        { id: "c", text: "الطالبُ مجتهدٌ." },
        { id: "d", text: "اجتهد الطالبُ في الامتحان." },
      ],
      correctOptionId: "b",
    },
  },
  {
    slug: "arabic-2-bacc-month",
    title: "اللغة العربية — تانية بكالوريا (شهر)",
    grade: "تانية بكالوريا",
    description:
      "مراجعة مكثفة في شهر: أهم القواعد ومهارات الإجابة، مع تدريبات قصيرة ومتابعة.",
    question: {
      text: "ما إعراب كلمة «نصوصًا» في جملة: «قرأ الطالب نصوصًا»؟",
      options: [
        { id: "a", text: "فاعل" },
        { id: "b", text: "مفعول به" },
        { id: "c", text: "مبتدأ" },
        { id: "d", text: "خبر" },
      ],
      correctOptionId: "b",
    },
  },
  {
    slug: "arabic-1-sec-term",
    title: "اللغة العربية — أولى ثانوي (ترم)",
    grade: "أولى ثانوي",
    description:
      "أساسيات اللغة العربية لأولى ثانوي: نحو، بلاغة، ونصوص — بناء قوي من أول الترم.",
    question: {
      text: "حدد نوع «هذا» في جملة: «هذا كتابٌ».",
      options: [
        { id: "a", text: "اسم إشارة" },
        { id: "b", text: "ضمير" },
        { id: "c", text: "اسم موصول" },
        { id: "d", text: "فعل" },
      ],
      correctOptionId: "a",
    },
  },
  {
    slug: "arabic-1-sec-month",
    title: "اللغة العربية — أولى ثانوي (شهر)",
    grade: "أولى ثانوي",
    description:
      "مسار شهر مكثف لأولى ثانوي: أهم المهارات والقواعد، ومراجعة سريعة قبل الامتحان.",
    question: {
      text: "أي الجمل الآتية صحيحة نحويًا؟",
      options: [
        { id: "a", text: "إنّ الطالبُ مجتهدٌ." },
        { id: "b", text: "إنّ الطالبَ مجتهدٌ." },
        { id: "c", text: "إنّ الطالبِ مجتهدٌ." },
        { id: "d", text: "إنّ الطالبَ مجتهدًا." },
      ],
      correctOptionId: "b",
    },
  },
];

async function main() {
  const tenant = await prisma.tenant.findUnique({
    where: { slug: TENANT_SLUG },
  });
  if (!tenant) {
    throw new Error(
      "Demo tenant not found. Run the base demo seed (seed:path2) first.",
    );
  }

  const teacherPasswordHash = await argon2.hash(TEACHER_PASSWORD);
  const existingTeacher =
    (await prisma.user.findFirst({
      where: {
        tenantId: tenant.id,
        role: "TEACHER",
        name: TEACHER_NAME,
      },
    })) ??
    (await prisma.user.findUnique({
      where: {
        tenantId_phone: { tenantId: tenant.id, phone: TEACHER_PHONE },
      },
    }));

  const teacher = existingTeacher
    ? await prisma.user.update({
        where: { id: existingTeacher.id },
        data: {
          name: TEACHER_NAME,
          phone: TEACHER_PHONE,
          passwordHash: teacherPasswordHash,
          role: "TEACHER",
          status: "ACTIVE",
        },
      })
    : await prisma.user.create({
        data: {
          tenantId: tenant.id,
          role: "TEACHER",
          name: TEACHER_NAME,
          phone: TEACHER_PHONE,
          passwordHash: teacherPasswordHash,
          status: "ACTIVE",
        },
      });

  for (const def of COURSES) {
    const existing = await prisma.course.findUnique({
      where: {
        tenantId_slug: { tenantId: tenant.id, slug: def.slug },
      },
    });

    const course = existing
      ? await prisma.course.update({
          where: { id: existing.id },
          data: {
            title: def.title,
            shortDescription: def.description,
            description: def.description,
            grade: def.grade,
            level: "secondary",
            visibility: "PUBLIC",
            price: "0",
            currency: "EGP",
            status: "PUBLISHED",
            publishedAt: existing.publishedAt ?? new Date(),
            teacherId: teacher.id,
          },
        })
      : await prisma.course.create({
          data: {
            tenantId: tenant.id,
            title: def.title,
            slug: def.slug,
            shortDescription: def.description,
            description: def.description,
            grade: def.grade,
            level: "secondary",
            language: "ar",
            visibility: "PUBLIC",
            price: "0",
            currency: "EGP",
            status: "PUBLISHED",
            publishedAt: new Date(),
            teacherId: teacher.id,
          },
        });

    const section =
      (await prisma.section.findFirst({
        where: {
          tenantId: tenant.id,
          courseId: course.id,
          orderIndex: 0,
        },
      })) ??
      (await prisma.section.create({
        data: {
          tenantId: tenant.id,
          courseId: course.id,
          title: "الوحدة الأولى: خطة المسار",
          orderIndex: 0,
        },
      }));

    async function ensureLesson(
      slug: string,
      data: Record<string, unknown>,
    ) {
      const found = await prisma.lesson.findFirst({
        where: { tenantId: tenant.id, slug },
      });
      if (found) return found;
      const payload: any = {
        tenantId: tenant.id,
        sectionId: section.id,
        slug,
        ...data,
      };
      return prisma.lesson.create({ data: payload });
    }

    await ensureLesson(`${def.slug}-intro`, {
      type: "VIDEO",
      title: "الحصة الافتتاحية: خطة المسار",
      description:
        "ابدأ بخطة المسار، واعرف إزاي تدرس وتحل وتذاكر — خطوة بخطوة.",
      duration: 600,
      orderIndex: 0,
      isFree: true,
      status: "PUBLISHED",
      publishedAt: new Date(),
      lockStatus: "UNLOCKED",
    });

    const examLesson = await ensureLesson(`${def.slug}-exam`, {
      type: "EXAM",
      title: "اختبار تشخيصي",
      description:
        "اختبار قصير يحدد نقطة البداية، ويوجهك لأهم حاجة تركز عليها.",
      duration: 1200,
      orderIndex: 1,
      isFree: true,
      status: "PUBLISHED",
      publishedAt: new Date(),
      lockStatus: "UNLOCKED",
    });

    let exam = await prisma.exam.findFirst({
      where: { tenantId: tenant.id, lessonId: examLesson.id },
    });
    if (!exam) {
      exam = await prisma.exam.create({
        data: {
          tenantId: tenant.id,
          lessonId: examLesson.id,
          title: `اختبار تشخيصي — ${def.title}`,
          description: "سؤال قصير لتحديد نقطة البداية.",
          instructions: "أجب عن السؤال ثم اضغط إنهاء الاختبار.",
          timerMinutes: 20,
          passingScore: 60,
          maxAttempts: 1,
          shuffleQuestions: false,
          shuffleOptions: false,
          showResults: true,
          showCorrectAnswers: false,
          status: "PUBLISHED",
        },
      });
    }

    const questionCount = await prisma.examQuestion.count({
      where: { tenantId: tenant.id, examId: exam.id },
    });
    if (questionCount === 0) {
      await prisma.examQuestion.create({
        data: {
          tenantId: tenant.id,
          examId: exam.id,
          type: "MCQ",
          text: def.question.text,
          points: 1,
          position: 0,
          options: def.question.options,
          correctAnswer: { correctOptionId: def.question.correctOptionId },
        },
      });
    }

    console.log(`[seed-ahmed] ${def.slug} ready (${course.id})`);
  }

  console.log(
    `[seed-ahmed] done: ${COURSES.length} courses for ${TEACHER_NAME}`,
  );
}

main()
  .catch((error) => {
    console.error("[seed-ahmed] failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
