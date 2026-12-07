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

const TENANT_SLUG = "ahmed-gamal";
const TENANT_NAME = "مساحة مستر أحمد جمال";
const SOURCE_TENANT_SLUG = "sanad-demo";
const TEACHER_PHONE = process.env.AHMED_TEACHER_PHONE ?? "01000000003";
const TEACHER_NAME = "أحمد جمال";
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

const COURSE_THUMBNAIL_URL = "/course_cover_ahmed_gamal_16x9_revised.png";

// A demo student inside Ahmed's own tenant so teachers can rehearse the real
// student journey (enroll → lesson → submit → exam) without leaving the space.
const STUDENT_NAME = "طالب تجريبي";
const STUDENT_PHONE = "01000000004";
const STUDENT_PASSWORD = process.env.DEMO_STUDENT_PASSWORD ?? "Student123!";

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
  const sourceTenant = await prisma.tenant.findUnique({
    where: { slug: SOURCE_TENANT_SLUG },
  });
  const tenant = await prisma.tenant.upsert({
    where: { slug: TENANT_SLUG },
    update: { name: TENANT_NAME, status: "ACTIVE", planId: "starter" },
    create: {
      name: TENANT_NAME,
      slug: TENANT_SLUG,
      status: "ACTIVE",
      planId: "starter",
    },
  });

  // A harmless explicit domain for custom-domain/teacher-page flows. The
  // shared live `sanad-edtech.vercel.app` remains mapped to `sanad-demo`;
  // authentication switches tenant from the signed account, not this row.
  await prisma.tenantDomain.upsert({
    where: { domain: TENANT_SLUG },
    update: { tenantId: tenant.id, isPrimary: true },
    create: { tenantId: tenant.id, domain: TENANT_SLUG, isPrimary: true },
  });

  const teacherPasswordHash = await argon2.hash(TEACHER_PASSWORD);
  const legacyTeacherNames = [
    "أحمد جمال",
    "مستر أحمد جمال",
    "الأستاذ أحمد جمال",
  ];
  let existingTeacher = await prisma.user.findFirst({
    where: {
      tenantId: tenant.id,
      role: "TEACHER",
      OR: [{ name: { in: legacyTeacherNames } }, { phone: TEACHER_PHONE }],
    },
  });
  let sourceTenantId: string | null = null;

  if (!existingTeacher && sourceTenant && sourceTenant.id !== tenant.id) {
    existingTeacher = await prisma.user.findFirst({
      where: {
        tenantId: sourceTenant.id,
        role: "TEACHER",
        OR: [{ name: { in: legacyTeacherNames } }, { phone: TEACHER_PHONE }],
      },
    });
    if (existingTeacher) sourceTenantId = sourceTenant.id;
  }

  const teacher = existingTeacher
    ? await prisma.user.update({
        where: { id: existingTeacher.id },
        data: {
          tenantId: tenant.id,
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

  // Older demo databases put Ahmed's four courses in `sanad-demo`, which is
  // exactly the cross-teacher leak this seed removes. Keep Salih's rows; move
  // Ahmed's space to its own tenant and recreate the canonical four below.
  if (sourceTenantId && sourceTenantId !== tenant.id) {
    await prisma.course.deleteMany({
      where: {
        tenantId: sourceTenantId,
        teacherId: teacher.id,
        slug: { in: COURSES.map((course) => course.slug) },
      },
    });
  }

  const courseIds: string[] = [];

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
            subject: "arabic",
            level: "secondary",
            visibility: "PUBLIC",
            price: "0",
            currency: "EGP",
            status: "PUBLISHED",
            publishedAt: existing.publishedAt ?? new Date(),
            teacherId: teacher.id,
            thumbnailUrl: COURSE_THUMBNAIL_URL,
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
            subject: "arabic",
            level: "secondary",
            language: "ar",
            visibility: "PUBLIC",
            price: "0",
            currency: "EGP",
            status: "PUBLISHED",
            publishedAt: new Date(),
            teacherId: teacher.id,
            thumbnailUrl: COURSE_THUMBNAIL_URL,
          },
        });

    courseIds.push(course.id);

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

    async function ensureLesson(slug: string, data: Record<string, unknown>) {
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

  const studentPasswordHash = await argon2.hash(STUDENT_PASSWORD);
  const student = await prisma.user.upsert({
    where: {
      tenantId_phone: { tenantId: tenant.id, phone: STUDENT_PHONE },
    },
    update: {
      name: STUDENT_NAME,
      role: "STUDENT",
      status: "ACTIVE",
      passwordHash: studentPasswordHash,
    },
    create: {
      tenantId: tenant.id,
      name: STUDENT_NAME,
      phone: STUDENT_PHONE,
      role: "STUDENT",
      status: "ACTIVE",
      passwordHash: studentPasswordHash,
    },
  });

  if (courseIds[0]) {
    await prisma.enrollment.upsert({
      where: {
        userId_courseId: { userId: student.id, courseId: courseIds[0] },
      },
      update: { status: "ACTIVE" },
      create: {
        tenantId: tenant.id,
        userId: student.id,
        courseId: courseIds[0],
        startsAt: new Date(),
        status: "ACTIVE",
        source: "seed",
      },
    });
  }

  console.log(
    `[seed-ahmed] demo student ready: ${STUDENT_PHONE} (${student.id})`,
  );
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
