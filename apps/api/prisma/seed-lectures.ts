/**
 * Real lecture content for Mr. Saleh Hussein's space.
 *
 * Each lecture is one section with exactly three published tasks:
 *   1) the video lesson (YouTube, unlisted/public id)
 *   2) the assignment
 *   3) the exam, locked until the assignment is entered
 *
 * Course mapping follows the teacher's own YouTube playlists:
 *   - الصف الثاني الإعدادي: المعرب والمبني من الأفعال (محاضرة 1)
 *                          المعرب والمبني من الأسماء  (محاضرة 2)
 *   - الصف الثالث الإعدادي: الميزان الصرفي + تمهيد للمشتقات (محاضرة 1)
 *
 * The third-prep course is opened for students (PUBLISHED, free) because the
 * lecture must be reachable.
 *
 * Idempotent: safe to re-run. It never duplicates a section, lesson, video,
 * assignment, exam or question. It also backfills the lesson/exam/assignment
 * entitlements for every already-active enrollment, so students who enrolled
 * before this content existed are not locked out by the entitlement guards.
 *
 * Run with the owner connection (MIGRATION_DATABASE_URL first):
 *   pnpm --filter api seed:lectures
 */
import "dotenv/config";
import { Prisma, PrismaClient } from "@prisma/client";

const databaseUrl =
  process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL or MIGRATION_DATABASE_URL is required to seed the lectures.",
  );
}

const prisma = new PrismaClient({
  datasources: { db: { url: databaseUrl } },
});

const TENANT_SLUG = "sanad-demo";

/**
 * Why an answer is right or wrong, keyed by the exact question text.
 * Shown to the student in the attempt review (the exams enable it).
 */
const EXPLANATIONS: Record<string, string> = {
  "الفعل الماضي في اللغة العربية:":
    "الفعل الماضي مبني دائمًا، ويُبنى على الفتح أو السكون أو الضم حسب ما يتصل به.",
  "«يكتبْنَ» في جملة: «الطالبات يكتبْنَ الدرسَ»:":
    "نون النسوة ضمير مبني، واتصالها بالمضارع يجعله مبنيًا على السكون.",
  "«والله لأجتهدنَّ» — الفعل «أجتهدنَّ»:":
    "نون التوكيد المباشرة تبني الفعل المضارع على الفتح.",
  "علامة بناء الفعل الماضي المتصل بواو الجماعة هي:":
    "واو الجماعة ضمير رفع متحرك، ويناسب آخر الماضي معها الضم.",
  "«كتبْتُ الدرسَ» — الفعل «كتبْتُ» مبني على:":
    "تاء الفاعل المتحركة تبنى الفعل الماضي على السكون.",
  "فعل الأمر مبني دائمًا.":
    "فعل الأمر مبني دائمًا، وبناؤه على ما يُجزم به مضارعه.",
  "الفعل المضارع معرب دائمًا.":
    "المضارع يُبنى إذا اتصلت به نون التوكيد المباشرة أو نون النسوة، وإلا فهو معرب.",
  "الاسم المبني هو الذي:":
    "المبني لا يتغير آخره بتغير موقعه في الجملة، والمعرب هو الذي يتغير.",
  "«هذا» اسم إشارة مبني على:":
    "أسماء الإشارة مبنية، و«هذا» مبني على السكون في محل رفع أو نصب أو جر.",
  "«الذي» اسم موصول مبني على:":
    "الأسماء الموصولة مبنية، و«الذي» مبني على السكون.",
  "«جاء الطالبُ» — علامة إعراب «الطالب»:":
    "«الطالب» فاعل مرفوع، وعلامة رفعه الضمة الظاهرة.",
  "أي الأسماء الآتية معرب؟":
    "«محمد» علم مفرد معرب، أما «هؤلاء» و«الذي» و«أنت» فأسماء مبنية.",
  "الأسماء كلها معربة.":
    "من الأسماء ما هو مبني: أسماء الإشارة والموصولة والضمائر وأسماء الأفعال.",
  "من علامات إعراب الاسم: الرفع والنصب والجر.":
    "الاسم يُرفع ويُنصب ويُجر، ولا يدخله الجزم.",
  "الميزان الصرفي مقياس يُعرف به:":
    "الميزان الصرفي يكشف بنية الكلمة: حروفها الأصلية والزائدة وترتيبها.",
  "وزن كلمة «كاتب»:": "«كاتب» على وزن فاعل، والألف زائدة بعد الفاء والعين.",
  "وزن كلمة «مكتوب»:": "«مكتوب» على وزن مفعول، والميم زائدة في أولها.",
  "في كلمة «استخرج» الحروف الزائدة عن الأصل:":
    "أصلها «خرج»، فوزنها استفعل، والزائد: الهمزة والسين والتاء.",
  "وزن كلمة «انطلق»:": "أصلها «طلق»، فوزنها انفعل، والزائد: الهمزة والنون.",
  "اسم الفاعل من «كتب» هو «مكتوب».":
    "اسم الفاعل «كاتب»، أما «مكتوب» فاسم مفعول.",
  "الميزان الصرفي يساعد على معرفة الحروف الأصلية والزائدة في الكلمة.":
    "بمقارنة الكلمة بالميزان يظهر ما هو أصل وما هو زائد.",
};

interface QuestionSeed {
  type: "MCQ" | "TRUE_FALSE";
  text: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
  explanation?: string;
}

interface LectureSeed {
  courseSlug: string;
  sectionTitle: string;
  slugBase: string;
  topic: string;
  lessonDescription: string;
  youtubeId: string;
  durationSeconds: number;
  assignmentDescription: string;
  examQuestions: QuestionSeed[];
}

const LECTURES: LectureSeed[] = [
  {
    courseSlug: "arabic-2-prep",
    sectionTitle: "المحاضرة الأولى: المعرب والمبني من الأفعال",
    slugBase: "prep2-lecture1",
    topic: "المعرب والمبني من الأفعال",
    lessonDescription:
      "فهرس الفيديو: 00:00 إعراب الفعل المضارع · 14:15 بناء الفعل الماضي · 25:15 بناء الفعل المضارع · 27:44 الفرق بين نون النسوة ونون التوكيد · 35:55 ملاحظات وحركات.\nبعد المشاهدة: حل الواجب ثم امتحن نفسك.",
    youtubeId: "gVEsm5EZAZY",
    durationSeconds: 2315,
    assignmentDescription:
      "أعرب الأفعال التي تحتها خط في النص الآتي، وبيّن لكل فعل: معرب أم مبني؟ وعلامة إعرابه أو بنائه:\n" +
      "«اجتهدَ الطالبُ فنجحَ، وهو يطمحُ إلى التفوق. يا طالبُ، اكتبْ درسَك ولا تهملْ. الطالباتُ يكتبْنَ الدرسَ، والله لأجتهدنَّ.»\n\n" +
      "ثم أجب:\n" +
      "1) ما الفرق بين نون النسوة ونون التوكيد في المثالين السابقين؟\n" +
      "2) اكتب جملة فيها فعل مضارع معرب، وجملة أخرى فيها فعل مضارع مبني.",
    examQuestions: [
      {
        type: "MCQ",
        text: "الفعل الماضي في اللغة العربية:",
        options: [
          { id: "a", text: "معرب دائمًا" },
          { id: "b", text: "مبني دائمًا" },
          { id: "c", text: "يُعرب إذا اتصلت به تاء الفاعل" },
          { id: "d", text: "يُبنى فقط إذا اتصلت به واو الجماعة" },
        ],
        correctOptionId: "b",
        explanation:
          "الفعل الماضي مبني دائمًا، وتختلف علامة بنائه: الفتح، أو السكون، أو الضم.",
      },
      {
        type: "MCQ",
        text: "«يكتبْنَ» في جملة: «الطالبات يكتبْنَ الدرسَ»:",
        options: [
          { id: "a", text: "فعل مضارع مرفوع بالضمة" },
          { id: "b", text: "فعل مضارع مبني على السكون لاتصاله بنون النسوة" },
          { id: "c", text: "فعل مضارع مبني على الفتح لاتصاله بنون التوكيد" },
          { id: "d", text: "فعل مضارع مجزوم" },
        ],
        correctOptionId: "b",
      },
      {
        type: "MCQ",
        text: "«والله لأجتهدنَّ» — الفعل «أجتهدنَّ»:",
        options: [
          { id: "a", text: "معرب منصوب" },
          { id: "b", text: "مبني على الفتح لاتصاله بنون التوكيد" },
          { id: "c", text: "مبني على السكون لاتصاله بنون النسوة" },
          { id: "d", text: "مرفوع بثبوت النون" },
        ],
        correctOptionId: "b",
      },
      {
        type: "MCQ",
        text: "علامة بناء الفعل الماضي المتصل بواو الجماعة هي:",
        options: [
          { id: "a", text: "الضم" },
          { id: "b", text: "الفتح" },
          { id: "c", text: "السكون" },
          { id: "d", text: "حذف النون" },
        ],
        correctOptionId: "a",
      },
      {
        type: "MCQ",
        text: "«كتبْتُ الدرسَ» — الفعل «كتبْتُ» مبني على:",
        options: [
          { id: "a", text: "الفتح" },
          { id: "b", text: "السكون" },
          { id: "c", text: "الضم" },
          { id: "d", text: "حذف حرف العلة" },
        ],
        correctOptionId: "b",
        explanation: "اتصلت به تاء الفاعل المتحركة، فيُبنى على السكون.",
      },
      {
        type: "TRUE_FALSE",
        text: "فعل الأمر مبني دائمًا.",
        options: [
          { id: "true", text: "صح" },
          { id: "false", text: "خطأ" },
        ],
        correctOptionId: "true",
      },
      {
        type: "TRUE_FALSE",
        text: "الفعل المضارع معرب دائمًا.",
        options: [
          { id: "true", text: "صح" },
          { id: "false", text: "خطأ" },
        ],
        correctOptionId: "false",
        explanation:
          "المضارع يُبنى إذا اتصلت به نون التوكيد المباشرة أو نون النسوة.",
      },
    ],
  },
  {
    courseSlug: "arabic-2-prep",
    sectionTitle: "المحاضرة الثانية: المعرب والمبني من الأسماء",
    slugBase: "prep2-lecture2",
    topic: "المعرب والمبني من الأسماء",
    lessonDescription:
      "فهرس الفيديو: 00:00 ما المعرب وما المبني؟ · 16:40 خريطة المعرب والمبني · 23:15 و37:33 الأسماء المعربة وعلامات إعرابها.\nبعد المشاهدة: حل الواجب ثم امتحن نفسك.",
    youtubeId: "Adxr8TkEcK8",
    durationSeconds: 3844,
    assignmentDescription:
      "استخرج من النص الآتي كل اسم، وصنّفه: معرب أم مبني؟ وإن كان مبنيًا فاذكر سبب البناء، وإن كان معربًا فاذكر علامة إعرابه:\n" +
      "«هذا كتابٌ مفيدٌ، قرأتُه في المكتبة. يا فاطمةُ، خذي من هذه الكتبِ ما ينفعك. الذي نجحَ أمس هو صديقي، وقد قابلتُه هناك.»\n\n" +
      "ثم أجب:\n" +
      "1) لماذا تُعدّ «هذا» و«الذي» أسماءً مبنية؟\n" +
      "2) اكتب ثلاث جمل: اسم مرفوع، واسم منصوب، واسم مجرور.",
    examQuestions: [
      {
        type: "MCQ",
        text: "الاسم المبني هو الذي:",
        options: [
          { id: "a", text: "يتغير آخره بتغير موقعه في الجملة" },
          { id: "b", text: "لا يتغير آخره بتغير موقعه في الجملة" },
          { id: "c", text: "يكون مرفوعًا دائمًا" },
          { id: "d", text: "يكون منصوبًا دائمًا" },
        ],
        correctOptionId: "b",
      },
      {
        type: "MCQ",
        text: "«هذا» اسم إشارة مبني على:",
        options: [
          { id: "a", text: "السكون" },
          { id: "b", text: "الفتح" },
          { id: "c", text: "الضم" },
          { id: "d", text: "الكسر" },
        ],
        correctOptionId: "a",
      },
      {
        type: "MCQ",
        text: "«الذي» اسم موصول مبني على:",
        options: [
          { id: "a", text: "الفتح" },
          { id: "b", text: "الضم" },
          { id: "c", text: "السكون" },
          { id: "d", text: "الكسر" },
        ],
        correctOptionId: "c",
      },
      {
        type: "MCQ",
        text: "«جاء الطالبُ» — علامة إعراب «الطالب»:",
        options: [
          { id: "a", text: "الضمة" },
          { id: "b", text: "الفتحة" },
          { id: "c", text: "الكسرة" },
          { id: "d", text: "السكون" },
        ],
        correctOptionId: "a",
      },
      {
        type: "MCQ",
        text: "أي الأسماء الآتية معرب؟",
        options: [
          { id: "a", text: "هؤلاء" },
          { id: "b", text: "الذي" },
          { id: "c", text: "محمدٌ" },
          { id: "d", text: "أنت" },
        ],
        correctOptionId: "c",
      },
      {
        type: "TRUE_FALSE",
        text: "الأسماء كلها معربة.",
        options: [
          { id: "true", text: "صح" },
          { id: "false", text: "خطأ" },
        ],
        correctOptionId: "false",
        explanation:
          "من الأسماء ما هو مبني مثل أسماء الإشارة والأسماء الموصولة والضمائر.",
      },
      {
        type: "TRUE_FALSE",
        text: "من علامات إعراب الاسم: الرفع والنصب والجر.",
        options: [
          { id: "true", text: "صح" },
          { id: "false", text: "خطأ" },
        ],
        correctOptionId: "true",
      },
    ],
  },
  {
    courseSlug: "arabic-3-prep",
    sectionTitle: "المحاضرة الأولى: الميزان الصرفي وتمهيد للمشتقات",
    slugBase: "prep3-lecture1",
    topic: "الميزان الصرفي وتمهيد للمشتقات",
    lessonDescription:
      "فهرس الفيديو: 00:00 مقدمة الدرس · 5:00 الفكرة الأساسية للميزان الصرفي · 24:30 وزن الأفعال · 32:34 وزن الأسماء.\nبعد المشاهدة: حل الواجب ثم امتحن نفسك.",
    youtubeId: "TFIIJBCoYf4",
    durationSeconds: 2226,
    assignmentDescription:
      "زن الكلمات الآتية بالميزان الصرفي، واذكر الحروف الأصلية والزائدة في كل كلمة:\n" +
      "«استخرج — انطلق — كتاب — كاتب — مكتوب — معلّم — صحراء»\n\n" +
      "ثم أجب:\n" +
      "1) ما فائدة الميزان الصرفي في فهم المشتقات؟\n" +
      "2) هات اسم فاعل واسم مفعول من الفعل «علم»، واذكر وزن كل منهما.",
    examQuestions: [
      {
        type: "MCQ",
        text: "الميزان الصرفي مقياس يُعرف به:",
        options: [
          { id: "a", text: "عدد حروف الكلمة فقط" },
          { id: "b", text: "بنية الكلمة والحروف الأصلية والزائدة" },
          { id: "c", text: "إعراب الكلمة" },
          { id: "d", text: "معنى الكلمة" },
        ],
        correctOptionId: "b",
      },
      {
        type: "MCQ",
        text: "وزن كلمة «كاتب»:",
        options: [
          { id: "a", text: "فاعِل" },
          { id: "b", text: "مفعول" },
          { id: "c", text: "فعّال" },
          { id: "d", text: "فعيل" },
        ],
        correctOptionId: "a",
      },
      {
        type: "MCQ",
        text: "وزن كلمة «مكتوب»:",
        options: [
          { id: "a", text: "مفاعل" },
          { id: "b", text: "مفعول" },
          { id: "c", text: "مفعّل" },
          { id: "d", text: "فعول" },
        ],
        correctOptionId: "b",
      },
      {
        type: "MCQ",
        text: "في كلمة «استخرج» الحروف الزائدة عن الأصل:",
        options: [
          { id: "a", text: "الألف والسين والتاء" },
          { id: "b", text: "السين والتاء فقط" },
          { id: "c", text: "الهمزة والنون" },
          { id: "d", text: "الواو والياء" },
        ],
        correctOptionId: "a",
        explanation: "أصلها «خرج»، ووزنها «استفعل».",
      },
      {
        type: "MCQ",
        text: "وزن كلمة «انطلق»:",
        options: [
          { id: "a", text: "افتعل" },
          { id: "b", text: "انفعل" },
          { id: "c", text: "تفعّل" },
          { id: "d", text: "مستفعل" },
        ],
        correctOptionId: "b",
        explanation: "أصلها «طلق»، والهمزة والنون زائدتان.",
      },
      {
        type: "TRUE_FALSE",
        text: "اسم الفاعل من «كتب» هو «مكتوب».",
        options: [
          { id: "true", text: "صح" },
          { id: "false", text: "خطأ" },
        ],
        correctOptionId: "false",
        explanation: "اسم الفاعل «كاتب»، و«مكتوب» اسم مفعول.",
      },
      {
        type: "TRUE_FALSE",
        text: "الميزان الصرفي يساعد على معرفة الحروف الأصلية والزائدة في الكلمة.",
        options: [
          { id: "true", text: "صح" },
          { id: "false", text: "خطأ" },
        ],
        correctOptionId: "true",
      },
    ],
  },
];

async function ensureEntitlement(
  tenantId: string,
  userId: string,
  resourceType: string,
  resourceId: string,
  metadata: Prisma.InputJsonValue,
) {
  const existing = await prisma.entitlement.findFirst({
    where: { tenantId, userId, resourceType, resourceId },
  });
  if (existing) {
    if (existing.status !== "ACTIVE") {
      await prisma.entitlement.update({
        where: { id: existing.id },
        data: { status: "ACTIVE" },
      });
    }
    return;
  }
  await prisma.entitlement.create({
    data: {
      tenantId,
      userId,
      resourceType,
      resourceId,
      source: "admin_grant",
      startsAt: new Date(),
      status: "ACTIVE",
      metadata: metadata as any,
    },
  });
}

async function main() {
  const tenant = await prisma.tenant.findUnique({
    where: { slug: TENANT_SLUG },
  });
  if (!tenant) throw new Error(`Tenant ${TENANT_SLUG} not found`);

  // The third-prep lecture must be reachable by students.
  const thirdPrep = await prisma.course.findUnique({
    where: { tenantId_slug: { tenantId: tenant.id, slug: "arabic-3-prep" } },
  });
  if (thirdPrep) {
    await prisma.course.update({
      where: { id: thirdPrep.id },
      data: {
        status: "PUBLISHED",
        visibility: "PUBLIC",
        price: "0",
        publishedAt: thirdPrep.publishedAt ?? new Date(),
      },
    });
    console.log("[seed-lectures] arabic-3-prep is PUBLISHED and free.");
  }

  for (const lecture of LECTURES) {
    const course = await prisma.course.findUnique({
      where: {
        tenantId_slug: { tenantId: tenant.id, slug: lecture.courseSlug },
      },
    });
    if (!course) {
      throw new Error(`Course ${lecture.courseSlug} not found`);
    }
    const uploaderId =
      course.teacherId ??
      (
        await prisma.user.findFirst({
          where: { tenantId: tenant.id, role: "TEACHER" },
        })
      )?.id;
    if (!uploaderId) throw new Error("No teacher to own the video");

    let section = await prisma.section.findFirst({
      where: {
        tenantId: tenant.id,
        courseId: course.id,
        title: lecture.sectionTitle,
      },
    });
    if (!section) {
      const max = await prisma.section.aggregate({
        where: { courseId: course.id },
        _max: { orderIndex: true },
      });
      section = await prisma.section.create({
        data: {
          tenantId: tenant.id,
          courseId: course.id,
          title: lecture.sectionTitle,
          orderIndex: (max._max.orderIndex ?? -1) + 1,
        },
      });
      console.log(`[seed-lectures] section created: ${lecture.sectionTitle}`);
    }

    const videoSlug = `${lecture.slugBase}-video`;
    const assignmentSlug = `${lecture.slugBase}-assignment`;
    const examSlug = `${lecture.slugBase}-exam`;

    // ---------- 1) video lesson ----------
    let videoLesson = await prisma.lesson.findFirst({
      where: { tenantId: tenant.id, slug: videoSlug },
    });
    const videoLessonData = {
      sectionId: section.id,
      type: "VIDEO" as const,
      title: `درس ${lecture.topic}`,
      description: lecture.lessonDescription,
      duration: lecture.durationSeconds,
      orderIndex: 0,
      status: "PUBLISHED" as const,
      lockStatus: "UNLOCKED" as const,
      unlockType: "NONE" as const,
      publishedAt: new Date(),
    };
    videoLesson = videoLesson
      ? await prisma.lesson.update({
          where: { id: videoLesson.id },
          data: videoLessonData,
        })
      : await prisma.lesson.create({
          data: {
            tenantId: tenant.id,
            slug: videoSlug,
            ...videoLessonData,
          },
        });

    let video = await prisma.video.findFirst({
      where: { tenantId: tenant.id, lessonId: videoLesson.id },
    });
    if (!video) {
      const sameProvider = await prisma.video.findFirst({
        where: {
          tenantId: tenant.id,
          providerVideoId: lecture.youtubeId,
        },
      });
      if (!sameProvider) {
        video = await prisma.video.create({
          data: {
            tenantId: tenant.id,
            lessonId: videoLesson.id,
            title: `درس ${lecture.topic}`,
            provider: "youtube",
            providerVideoId: lecture.youtubeId,
            thumbnailUrl: `https://i.ytimg.com/vi/${lecture.youtubeId}/hqdefault.jpg`,
            duration: lecture.durationSeconds,
            status: "READY",
            uploadedBy: uploaderId,
            uploadedAt: new Date(),
            publishedAt: new Date(),
          },
        });
      } else {
        console.warn(
          `[seed-lectures] video ${lecture.youtubeId} already belongs to lesson ${sameProvider.lessonId}; skipped`,
        );
      }
    }

    // ---------- 2) assignment ----------
    let assignmentLesson = await prisma.lesson.findFirst({
      where: { tenantId: tenant.id, slug: assignmentSlug },
    });
    const assignmentLessonData = {
      sectionId: section.id,
      type: "ASSIGNMENT" as const,
      title: `واجب ${lecture.topic}`,
      description: "تدريب كتابي يفتح الامتحان بعد فتح المحاولة.",
      duration: 300 * 60,
      orderIndex: 1,
      status: "PUBLISHED" as const,
      lockStatus: "UNLOCKED" as const,
      unlockType: "NONE" as const,
      publishedAt: new Date(),
    };
    assignmentLesson = assignmentLesson
      ? await prisma.lesson.update({
          where: { id: assignmentLesson.id },
          data: assignmentLessonData,
        })
      : await prisma.lesson.create({
          data: {
            tenantId: tenant.id,
            slug: assignmentSlug,
            ...assignmentLessonData,
          },
        });

    let assignment = await prisma.assignment.findFirst({
      where: { tenantId: tenant.id, lessonId: assignmentLesson.id },
    });
    const assignmentData = {
      title: `واجب ${lecture.topic}`,
      description: lecture.assignmentDescription,
      instructions:
        "اكتب إجابتك كاملة في المربع، ثم اضغط تسليم قبل انتهاء المؤقت. لديك محاولتان.",
      timerMinutes: 300,
      maxAttempts: 2,
      allowLateSubmission: true,
      latePenaltyPercent: 0,
      status: "PUBLISHED" as const,
    };
    assignment = assignment
      ? await prisma.assignment.update({
          where: { id: assignment.id },
          data: assignmentData,
        })
      : await prisma.assignment.create({
          data: {
            tenantId: tenant.id,
            lessonId: assignmentLesson.id,
            ...assignmentData,
          },
        });

    // ---------- 3) exam ----------
    let examLesson = await prisma.lesson.findFirst({
      where: { tenantId: tenant.id, slug: examSlug },
    });
    const examLessonData = {
      sectionId: section.id,
      type: "EXAM" as const,
      title: `امتحان ${lecture.topic}`,
      description: "امتحان قصير على المحاضرة — يُفتح بعد فتح الواجب.",
      duration: 30 * 60,
      orderIndex: 2,
      status: "PUBLISHED" as const,
      lockStatus: "LOCKED" as const,
      unlockType: "ENTER_ASSIGNMENT" as const,
      unlockTargetId: assignment.id,
      publishedAt: new Date(),
    };
    examLesson = examLesson
      ? await prisma.lesson.update({
          where: { id: examLesson.id },
          data: examLessonData,
        })
      : await prisma.lesson.create({
          data: {
            tenantId: tenant.id,
            slug: examSlug,
            ...examLessonData,
          },
        });

    let exam = await prisma.exam.findFirst({
      where: { tenantId: tenant.id, lessonId: examLesson.id },
    });
    const examData = {
      title: `امتحان ${lecture.topic}`,
      description: `تقييم سريع بعد محاضرة «${lecture.topic}».`,
      instructions:
        "أجب عن جميع الأسئلة ثم اضغط إنهاء الاختبار. يمكنك المحاولة مرتين.",
      timerMinutes: 30,
      passingScore: 60,
      maxAttempts: 2,
      shuffleQuestions: false,
      shuffleOptions: false,
      showResults: true,
      showCorrectAnswers: true,
      status: "PUBLISHED" as const,
    };
    exam = exam
      ? await prisma.exam.update({ where: { id: exam.id }, data: examData })
      : await prisma.exam.create({
          data: {
            tenantId: tenant.id,
            lessonId: examLesson.id,
            ...examData,
          },
        });

    // Upsert by position: keeps question ids (old attempts keep their review)
    // while letting a corrected explanation/answer key reach existing data.
    const existingQuestions = await prisma.examQuestion.findMany({
      where: { tenantId: tenant.id, examId: exam.id },
      orderBy: { position: "asc" },
      select: { id: true, position: true },
    });
    for (const [position, question] of lecture.examQuestions.entries()) {
      const payload = {
        type: question.type,
        text: question.text,
        explanation:
          EXPLANATIONS[question.text] ?? question.explanation ?? null,
        points: 1,
        position,
        options: question.options,
        correctAnswer: { correctOptionId: question.correctOptionId },
      };
      const existing = existingQuestions.find(
        (row: { id: string; position: number }) => row.position === position,
      );
      if (existing) {
        await prisma.examQuestion.update({
          where: { id: existing.id },
          data: payload,
        });
      } else {
        await prisma.examQuestion.create({
          data: {
            tenantId: tenant.id,
            examId: exam.id,
            ...payload,
          },
        });
      }
    }

    // Keep the lesson<->content links explicit for the teacher workspace.
    await prisma.lesson.update({
      where: { id: assignmentLesson.id },
      data: { assignmentId: assignment.id },
    });
    await prisma.lesson.update({
      where: { id: examLesson.id },
      data: { examId: exam.id },
    });

    // ---------- backfill entitlements for active enrollments ----------
    const enrollments = await prisma.enrollment.findMany({
      where: { tenantId: tenant.id, courseId: course.id, status: "ACTIVE" },
      select: { userId: true },
    });
    const lessons = await prisma.lesson.findMany({
      where: {
        tenantId: tenant.id,
        section: { courseId: course.id },
        status: "PUBLISHED",
      },
      select: { id: true },
    });
    const exams = await prisma.exam.findMany({
      where: {
        tenantId: tenant.id,
        status: "PUBLISHED",
        lesson: { section: { courseId: course.id } },
      },
      select: { id: true },
    });
    const assignments = await prisma.assignment.findMany({
      where: {
        tenantId: tenant.id,
        status: "PUBLISHED",
        lesson: { section: { courseId: course.id } },
      },
      select: { id: true },
    });
    for (const enrollment of enrollments) {
      const metadata = { courseId: course.id, seed: "lectures" };
      await ensureEntitlement(
        tenant.id,
        enrollment.userId,
        "course",
        course.id,
        metadata,
      );
      for (const lesson of lessons) {
        await ensureEntitlement(
          tenant.id,
          enrollment.userId,
          "lesson",
          lesson.id,
          metadata,
        );
      }
      for (const examRow of exams) {
        await ensureEntitlement(
          tenant.id,
          enrollment.userId,
          "exam",
          examRow.id,
          metadata,
        );
      }
      for (const assignmentRow of assignments) {
        await ensureEntitlement(
          tenant.id,
          enrollment.userId,
          "assignment",
          assignmentRow.id,
          metadata,
        );
      }
    }

    console.log(
      `[seed-lectures] ${lecture.courseSlug} · ${lecture.sectionTitle} → ` +
        `video ${video?.id ?? "existing"} · assignment ${assignment.id} · exam ${exam.id}`,
    );
  }

  console.log("[seed-lectures] done.");
}

main()
  .catch((error) => {
    console.error("[seed-lectures] failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
