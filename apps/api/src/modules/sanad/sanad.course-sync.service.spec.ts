import { BadRequestException, NotFoundException } from "@nestjs/common";
import {
  AssignmentStatus,
  CourseStatus,
  ExamStatus,
  SanadSourceKind,
  SanadSourceStatus,
} from "@prisma/client";
import { PrismaService } from "../tenants/prisma.service";
import { SanadCourseSyncService } from "./sanad.course-sync.service";
import { SanadIngestService } from "./sanad.ingest.service";

function courseFixture() {
  return {
    id: "c1",
    title: "اللغة العربية",
    status: CourseStatus.PUBLISHED,
    sections: [
      {
        title: "القسم الأول",
        orderIndex: 0,
        lessons: [
          {
            id: "l1",
            title: "درس النحو",
            description: "الفاعل مرفوع.",
            orderIndex: 0,
            videos: [{ title: "شرح الفاعل", description: "فيديو قصير" }],
            assignment: null,
            exam: null,
          },
          {
            id: "l2",
            title: "درس التطبيق",
            description: null,
            orderIndex: 1,
            videos: [],
            assignment: {
              id: "a1",
              title: "واجب الفاعل",
              description: "أعرب الجملة.",
              instructions: "بخط واضح.",
              status: AssignmentStatus.PUBLISHED,
            },
            exam: {
              id: "e1",
              title: "اختبار الفاعل",
              description: null,
              instructions: "أجب عن السؤال.",
              status: ExamStatus.PUBLISHED,
              questions: [
                {
                  text: "ما إعراب الفاعل؟",
                  position: 0,
                  options: [
                    { id: "a", text: "مرفوع" },
                    { id: "b", text: "منصوب" },
                  ],
                  correctAnswer: { correctOptionId: "a" },
                  explanation: "الفاعل مرفوع دائمًا.",
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

function makeService(course: unknown = courseFixture()) {
  const findFirst = jest.fn().mockResolvedValue(course);
  const prisma = {
    course: { findFirst },
  } as unknown as PrismaService;

  const ingest = jest
    .fn()
    .mockImplementation((input: { title: string; kind: SanadSourceKind }) =>
      Promise.resolve({
        ...input,
        status: SanadSourceStatus.INGESTED,
        chunks: 2,
      }),
    );
  const service = new SanadCourseSyncService(prisma, {
    ingest,
  } as unknown as SanadIngestService);

  return { service, findFirst, ingest };
}

describe("SanadCourseSyncService", () => {
  it("rejects unknown and unpublished courses", async () => {
    const missing = makeService(null);
    await expect(
      missing.service.syncCourse("t1", "u1", "c1"),
    ).rejects.toBeInstanceOf(NotFoundException);

    const unpublished = makeService({
      ...courseFixture(),
      status: CourseStatus.DRAFT,
    });
    await expect(
      unpublished.service.syncCourse("t1", "u1", "c1"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(unpublished.ingest).not.toHaveBeenCalled();
  });

  it("indexes published lessons, assignments, and exam questions only", async () => {
    const { service, findFirst, ingest } = makeService();

    const result = await service.syncCourse("t1", "u1", "c1");

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "c1", tenantId: "t1" } }),
    );
    expect(ingest).toHaveBeenCalledTimes(4);

    const bySource = new Map(
      ingest.mock.calls.map(([input]) => [input.sourceId, input]),
    );
    expect([...bySource.keys()].sort()).toEqual([
      "lms_t1_assignment_a1",
      "lms_t1_exam_e1",
      "lms_t1_lesson_l1",
      "lms_t1_lesson_l2",
    ]);

    const exam = bySource.get("lms_t1_exam_e1")!;
    expect(exam.text).toContain("ما إعراب الفاعل؟");
    expect(exam.text).toContain("مرفوع");
    // Answer keys and explanations must never reach the shared library.
    expect(exam.text).not.toContain("correctOptionId");
    expect(exam.text).not.toContain("الفاعل مرفوع دائمًا");

    const lesson = bySource.get("lms_t1_lesson_l1")!;
    expect(lesson.text).toContain("شرح الفاعل");

    expect(result.ingested).toBe(4);
    expect(result.failed).toBe(0);
    expect(result.chunks).toBe(8);
  });

  it("skips unpublished assignments/exams without failing the course", async () => {
    const course = courseFixture();
    course.sections[0].lessons[1].assignment.status = AssignmentStatus.DRAFT;
    course.sections[0].lessons[1].exam.status = ExamStatus.DRAFT;
    const { service, ingest } = makeService(course);

    const result = await service.syncCourse("t1", "u1", "c1");

    expect(ingest).toHaveBeenCalledTimes(2);
    expect(result.ingested).toBe(2);
    expect(result.skipped).toBe(2);
  });

  it("keeps going when one material fails", async () => {
    const { service, ingest } = makeService();
    ingest.mockImplementationOnce(() =>
      Promise.reject(new Error("SANAD unavailable")),
    );

    const result = await service.syncCourse("t1", "u1", "c1");

    expect(ingest).toHaveBeenCalledTimes(4);
    expect(result.failed).toBe(1);
    expect(result.ingested).toBe(3);
  });
});
