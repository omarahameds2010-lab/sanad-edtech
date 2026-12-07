import {
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { LessonsService } from "./lessons.service";

describe("LessonsService", () => {
  let service: LessonsService;
  let prisma: any;

  const tenantId = "tenant1";
  const userId = "user1";

  beforeEach(() => {
    prisma = {
      section: { findFirst: jest.fn() },
      lesson: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        aggregate: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      enrollment: { findFirst: jest.fn() },
      exam: { findFirst: jest.fn() },
      assignment: { findFirst: jest.fn() },
      studentLessonUnlock: { findFirst: jest.fn() },
      lessonProgress: { findUnique: jest.fn() },
      $transaction: jest.fn((ops: any) => Promise.all(ops)),
    };
    service = new LessonsService(prisma);
  });

  describe("createLesson", () => {
    it("throws NotFoundException if section not found", async () => {
      prisma.section.findFirst.mockResolvedValue(null);
      await expect(
        service.createLesson(tenantId, "sec1", {
          title: "L",
          type: "VIDEO" as any,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("creates lesson with slug and auto orderIndex", async () => {
      prisma.section.findFirst.mockResolvedValue({ id: "sec1" });
      prisma.lesson.aggregate.mockResolvedValue({ _max: { orderIndex: 0 } });
      prisma.lesson.create.mockImplementation((args: any) =>
        Promise.resolve({ id: "l1", ...args.data }),
      );

      const result = await service.createLesson(tenantId, "sec1", {
        title: "Intro Video",
        type: "VIDEO" as any,
      });

      expect(prisma.lesson.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            orderIndex: 1,
            slug: expect.stringContaining("intro-video"),
          }),
        }),
      );
      expect(result.slug).toContain("intro-video");
    });
  });

  describe("unlock rule authoring", () => {
    beforeEach(() => {
      prisma.section.findFirst.mockResolvedValue({
        id: "sec1",
        courseId: "c1",
      });
      prisma.lesson.aggregate.mockResolvedValue({ _max: { orderIndex: 0 } });
      prisma.lesson.create.mockImplementation((args: any) =>
        Promise.resolve({ id: "l1", ...args.data }),
      );
    });

    it("rejects an unknown unlockType before touching the database", async () => {
      await expect(
        service.createLesson(tenantId, "sec1", {
          title: "L",
          type: "VIDEO" as any,
          unlockType: "BOGUS" as any,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.lesson.create).not.toHaveBeenCalled();
    });

    it("rejects a target that belongs to another course", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        id: "exam1",
        lesson: { section: { courseId: "c2" } },
      });
      prisma.assignment.findFirst.mockResolvedValue(null);

      await expect(
        service.createLesson(tenantId, "sec1", {
          title: "L",
          type: "VIDEO" as any,
          unlockType: "COMPLETE_EXAM" as any,
          unlockTargetId: "exam1",
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.exam.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "exam1", tenantId } }),
      );
      expect(prisma.lesson.create).not.toHaveBeenCalled();
    });

    it("rejects an exam rule that points at an assignment", async () => {
      prisma.exam.findFirst.mockResolvedValue(null);
      prisma.assignment.findFirst.mockResolvedValue({
        id: "a1",
        lesson: { section: { courseId: "c1" } },
      });

      await expect(
        service.createLesson(tenantId, "sec1", {
          title: "L",
          type: "VIDEO" as any,
          unlockType: "PASS_EXAM" as any,
          unlockTargetId: "a1",
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it("requires a threshold for SCORE_THRESHOLD", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        id: "exam1",
        lesson: { section: { courseId: "c1" } },
      });

      await expect(
        service.createLesson(tenantId, "sec1", {
          title: "L",
          type: "VIDEO" as any,
          unlockType: "SCORE_THRESHOLD" as any,
          unlockTargetId: "exam1",
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it("stores the exam threshold and locks the lesson automatically", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        id: "exam1",
        lesson: { section: { courseId: "c1" } },
      });

      await service.createLesson(tenantId, "sec1", {
        title: "Next lesson",
        type: "VIDEO" as any,
        unlockType: "SCORE_THRESHOLD" as any,
        unlockTargetId: "exam1",
        examPassingScore: 75,
      });

      expect(prisma.lesson.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            lockStatus: "LOCKED",
            unlockType: "SCORE_THRESHOLD",
            unlockTargetId: "exam1",
            examPassingScore: 75,
            assignmentPassingScore: null,
          }),
        }),
      );
    });

    it("keeps the lock status the caller explicitly chose", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        id: "exam1",
        lesson: { section: { courseId: "c1" } },
      });

      await service.createLesson(tenantId, "sec1", {
        title: "Preview",
        type: "VIDEO" as any,
        unlockType: "PASS_EXAM" as any,
        unlockTargetId: "exam1",
        lockStatus: "UNLOCKED" as any,
      });

      expect(prisma.lesson.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ lockStatus: "UNLOCKED" }),
        }),
      );
    });

    it("clears a stale target when the rule is removed", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        section: { courseId: "c1" },
      });
      prisma.lesson.update.mockResolvedValue({ id: "l1" });

      await service.updateLesson(tenantId, "l1", {
        unlockType: "NONE" as any,
      });

      expect(prisma.lesson.update).toHaveBeenCalledWith({
        where: { id: "l1" },
        data: expect.objectContaining({
          unlockType: "NONE",
          unlockTargetId: null,
          assignmentPassingScore: null,
          examPassingScore: null,
        }),
      });
    });

    it("rejects an invalid lockStatus on update", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        section: { courseId: "c1" },
      });

      await expect(
        service.updateLesson(tenantId, "l1", {
          lockStatus: "MAYBE" as any,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("publishLesson", () => {
    it("is idempotent when already published", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        status: "PUBLISHED",
      });
      const result = await service.publishLesson(tenantId, "l1");
      expect(result.status).toBe("PUBLISHED");
      expect(prisma.lesson.update).not.toHaveBeenCalled();
    });

    it("publishes a draft lesson", async () => {
      prisma.lesson.findFirst.mockResolvedValue({ id: "l1", status: "DRAFT" });
      prisma.lesson.update.mockResolvedValue({ id: "l1", status: "PUBLISHED" });
      const result = await service.publishLesson(tenantId, "l1");
      expect(result.status).toBe("PUBLISHED");
    });
  });

  describe("getStudentLesson", () => {
    it("throws NotFoundException when lesson does not exist", async () => {
      prisma.lesson.findFirst.mockResolvedValue(null);
      await expect(
        service.getStudentLesson(tenantId, userId, "l1"),
      ).rejects.toThrow(NotFoundException);
    });

    it("throws ForbiddenException when not enrolled and not free", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        isFree: false,
        section: { courseId: "c1" },
        assignment: null,
        exam: null,
        lockStatus: "UNLOCKED",
        unlockType: "NONE",
      });
      prisma.enrollment.findFirst.mockResolvedValue(null);
      await expect(
        service.getStudentLesson(tenantId, userId, "l1"),
      ).rejects.toThrow(ForbiddenException);
    });

    it("returns lesson access state for enrolled student", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        title: "L1",
        type: "VIDEO",
        isFree: false,
        section: { courseId: "c1" },
        assignment: null,
        exam: null,
        lockStatus: "LOCKED",
        unlockType: "ENTER_ASSIGNMENT",
        description: null,
        duration: 600,
        orderIndex: 1,
        status: "PUBLISHED",
      });
      prisma.enrollment.findFirst.mockResolvedValue({ id: "e1" });

      const result = await service.getStudentLesson(tenantId, userId, "l1");

      expect(result.access.isLocked).toBe(true);
      expect(result.access.unlockType).toBe("ENTER_ASSIGNMENT");
      expect(result.lesson.title).toBe("L1");
    });

    it("redacts video and assessment content from a locked lesson", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        title: "Locked exam",
        type: "EXAM",
        isFree: false,
        section: { courseId: "c1" },
        assignment: { id: "a1", title: "Assignment" },
        exam: { id: "e1", title: "Final exam" },
        videos: [{ id: "v1", providerVideoId: "secret-video" }],
        lockStatus: "LOCKED",
        unlockType: "ENTER_ASSIGNMENT",
        description: null,
        duration: 600,
        orderIndex: 1,
        status: "PUBLISHED",
      });
      prisma.enrollment.findFirst.mockResolvedValue({ id: "e1" });

      const result = await service.getStudentLesson(tenantId, userId, "l1");

      expect(result.access.isLocked).toBe(true);
      expect(result.assignment).toBeNull();
      expect(result.exam).toBeNull();
      expect(result.videos).toEqual([]);
    });

    it("honours a per-student unlock grant even when the lesson is authored LOCKED", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        title: "L1",
        type: "VIDEO",
        isFree: false,
        section: { courseId: "c1" },
        assignment: null,
        exam: null,
        lockStatus: "LOCKED",
        unlockType: "ENTER_ASSIGNMENT",
        description: null,
        duration: 600,
        orderIndex: 1,
        status: "PUBLISHED",
      });
      prisma.enrollment.findFirst.mockResolvedValue({ id: "e1" });
      prisma.studentLessonUnlock.findFirst.mockResolvedValue({ id: "u1" });

      const result = await service.getStudentLesson(tenantId, userId, "l1");

      expect(result.access.isLocked).toBe(false);
      expect(result.access.lockStatus).toBe("UNLOCKED");
    });

    it("returns the student's own watch position for resume", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        title: "L1",
        type: "VIDEO",
        isFree: false,
        section: { courseId: "c1" },
        assignment: null,
        exam: null,
        videos: [],
        lockStatus: "UNLOCKED",
        unlockType: "NONE",
        description: null,
        duration: 600,
        orderIndex: 1,
        status: "PUBLISHED",
      });
      prisma.enrollment.findFirst.mockResolvedValue({ id: "e1" });
      prisma.lessonProgress.findUnique.mockResolvedValue({
        watchedSeconds: 220,
        lastPosition: 200,
        completedAt: null,
      });

      const result = await service.getStudentLesson(tenantId, userId, "l1");

      expect(prisma.lessonProgress.findUnique).toHaveBeenCalledWith({
        where: {
          tenantId_userId_lessonId: { tenantId, userId, lessonId: "l1" },
        },
        select: {
          watchedSeconds: true,
          lastPosition: true,
          completedAt: true,
        },
      });
      expect(result.progress).toEqual({
        watchedSeconds: 220,
        lastPosition: 200,
        completed: false,
      });
    });

    it("allows access to free lesson without enrollment", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        title: "Preview",
        type: "VIDEO",
        isFree: true,
        section: { courseId: "c1" },
        assignment: null,
        exam: null,
        videos: [],
        lockStatus: "UNLOCKED",
        unlockType: "NONE",
        description: null,
        duration: 300,
        orderIndex: 1,
        status: "PUBLISHED",
      });
      prisma.enrollment.findFirst.mockResolvedValue(null);

      const result = await service.getStudentLesson(tenantId, userId, "l1");
      expect(result.lesson.title).toBe("Preview");
    });

    it("returns watchable videos for the lesson", async () => {
      const videos = [
        {
          id: "v1",
          title: "Intro",
          provider: "youtube",
          providerVideoId: "dQw4w9WgXcQ",
          status: "READY",
          duration: 180,
        },
      ];
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        title: "L1",
        type: "VIDEO",
        isFree: false,
        section: { courseId: "c1" },
        assignment: null,
        exam: null,
        videos,
        lockStatus: "UNLOCKED",
        unlockType: "NONE",
        description: null,
        duration: 600,
        orderIndex: 1,
        status: "PUBLISHED",
      });
      prisma.enrollment.findFirst.mockResolvedValue({ id: "e1" });

      const result = await service.getStudentLesson(tenantId, userId, "l1");
      expect(result.videos).toEqual(videos);
    });
  });

  describe("reorderLessons", () => {
    it("throws when lesson does not belong to section", async () => {
      prisma.lesson.findMany.mockResolvedValue([{ id: "l1" }]);
      await expect(
        service.reorderLessons(tenantId, "sec1", [
          { id: "l_other", position: 1 },
        ]),
      ).rejects.toThrow();
    });
  });
});
