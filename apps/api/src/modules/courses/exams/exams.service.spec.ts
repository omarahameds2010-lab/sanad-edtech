import { Test, TestingModule } from "@nestjs/testing";
import {
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { ExamsService } from "./exams.service";
import { PrismaService } from "../../tenants/prisma.service";
import { IdempotencyService } from "../../payments/security/idempotency.service";
import { ProgressionService } from "../progression/progression.service";

describe("ExamsService", () => {
  let service: ExamsService;
  let prisma: any;
  let idempotencyService: any;
  let progressionService: any;
  let examExpiryScheduler: any;

  const tenantId = "tenant1";
  const userId = "user1";

  beforeEach(() => {
    prisma = {
      lesson: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      exam: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      examAttempt: {
        count: jest.fn(),
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      enrollment: { findFirst: jest.fn() },
      studentLessonUnlock: { findFirst: jest.fn() },
    };
    idempotencyService = {
      checkAndStore: jest
        .fn()
        .mockResolvedValue({ isNew: true, existingId: "k1" }),
      markCompleted: jest.fn().mockResolvedValue(undefined),
      markFailed: jest.fn().mockResolvedValue(undefined),
      getStatus: jest.fn().mockResolvedValue(null),
    };
    progressionService = {
      handleEnterExam: jest
        .fn()
        .mockResolvedValue({ unlocked: 1, lessonIds: ["lessonNext"] }),
      handleCompleteExam: jest
        .fn()
        .mockResolvedValue({ unlocked: 0, lessonIds: [] }),
    };
    examExpiryScheduler = {
      scheduleAttemptExpiry: jest.fn().mockResolvedValue(undefined),
    };

    service = new ExamsService(
      prisma,
      idempotencyService,
      progressionService,
      examExpiryScheduler,
    );
  });

  describe("createExam", () => {
    it("throws NotFoundException if lesson does not exist", async () => {
      prisma.lesson.findFirst.mockResolvedValue(null);
      await expect(
        service.createExam(tenantId, userId, "l1", {}),
      ).rejects.toThrow(NotFoundException);
    });

    it("throws ConflictException if lesson already has exam", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        type: "EXAM",
        exam: { id: "e1" },
      });
      await expect(
        service.createExam(tenantId, userId, "l1", {}),
      ).rejects.toThrow(ConflictException);
    });

    it("throws BadRequestException if lesson type is not EXAM", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        type: "VIDEO",
        exam: null,
      });
      await expect(
        service.createExam(tenantId, userId, "l1", {}),
      ).rejects.toThrow(BadRequestException);
    });

    it("creates exam with default 70-minute timer", async () => {
      prisma.lesson.findFirst.mockResolvedValue({
        id: "l1",
        type: "EXAM",
        exam: null,
      });
      prisma.exam.create.mockResolvedValue({ id: "e1", timerMinutes: 70 });
      prisma.lesson.update.mockResolvedValue({});

      const result = await service.createExam(tenantId, userId, "l1", {
        title: "Final",
      });

      expect(prisma.exam.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ timerMinutes: 70 }),
        }),
      );
      expect(prisma.lesson.update).toHaveBeenCalledWith({
        where: { id: "l1" },
        data: { examId: "e1" },
      });
      expect(result.timerMinutes).toBe(70);
    });
  });

  describe("startExamAttempt", () => {
    it("returns cached response on idempotent repeat", async () => {
      const cached = { attemptId: "at1", status: "IN_PROGRESS" };
      idempotencyService.checkAndStore.mockResolvedValue({
        isNew: false,
        response: cached,
      });

      const result = await service.startExamAttempt(
        tenantId,
        userId,
        "e1",
        "key1",
      );
      expect(result).toEqual(cached);
      expect(prisma.exam.findFirst).not.toHaveBeenCalled();
    });

    it("throws BadRequestException when exam is not published", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        id: "e1",
        status: "DRAFT",
        questions: [],
      });
      await expect(
        service.startExamAttempt(tenantId, userId, "e1", "key1"),
      ).rejects.toThrow(BadRequestException);
    });

    it("throws ForbiddenException when not enrolled", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        id: "e1",
        status: "PUBLISHED",
        lessonId: "l1",
        timerMinutes: 70,
        questions: [],
      });
      prisma.lesson.findUnique.mockResolvedValue({
        id: "l1",
        section: { courseId: "c1" },
      });
      prisma.enrollment.findFirst.mockResolvedValue(null);

      await expect(
        service.startExamAttempt(tenantId, userId, "e1", "key1"),
      ).rejects.toThrow(ForbiddenException);
    });

    it("rejects a locked exam without a per-student grant", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        id: "e1",
        status: "PUBLISHED",
        lessonId: "l1",
        timerMinutes: 70,
        questions: [],
        maxAttempts: 3,
      });
      prisma.lesson.findUnique.mockResolvedValue({
        id: "l1",
        lockStatus: "LOCKED",
        section: { courseId: "c1" },
      });
      prisma.enrollment.findFirst.mockResolvedValue({ id: "en1" });
      prisma.studentLessonUnlock.findFirst.mockResolvedValue(null);

      await expect(
        service.startExamAttempt(tenantId, userId, "e1", "key1"),
      ).rejects.toThrow(ForbiddenException);
    });

    it("throws ConflictException when active attempt exists", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        id: "e1",
        status: "PUBLISHED",
        lessonId: "l1",
        timerMinutes: 70,
        questions: [],
        maxAttempts: 3,
      });
      prisma.lesson.findUnique.mockResolvedValue({
        id: "l1",
        section: { courseId: "c1" },
      });
      prisma.enrollment.findFirst.mockResolvedValue({ id: "en1" });
      prisma.examAttempt.count.mockResolvedValue(0);
      prisma.examAttempt.findFirst.mockResolvedValue({ id: "at1" });

      await expect(
        service.startExamAttempt(tenantId, userId, "e1", "key1"),
      ).rejects.toThrow(ConflictException);
    });

    it("creates attempt with server-authoritative timer and triggers progression", async () => {
      const questions = [
        {
          id: "q1",
          type: "MCQ",
          text: "Q?",
          points: 10,
          position: 1,
          options: [{ id: "o1", text: "A" }],
        },
      ];
      prisma.exam.findFirst.mockResolvedValue({
        id: "e1",
        status: "PUBLISHED",
        lessonId: "l1",
        timerMinutes: 70,
        questions,
        maxAttempts: 3,
        shuffleQuestions: false,
        shuffleOptions: false,
      });
      prisma.lesson.findUnique.mockResolvedValue({
        id: "l1",
        section: { courseId: "c1" },
      });
      prisma.enrollment.findFirst.mockResolvedValue({ id: "en1" });
      prisma.examAttempt.count.mockResolvedValue(0);
      prisma.examAttempt.findFirst.mockResolvedValue(null);
      prisma.examAttempt.create.mockResolvedValue({ id: "at1" });

      const result = await service.startExamAttempt(
        tenantId,
        userId,
        "e1",
        "key1",
      );

      const expected = result.startedAt.getTime() + 70 * 60 * 1000;
      expect(Math.abs(result.expiresAt.getTime() - expected)).toBeLessThan(
        1000,
      );
      expect(result.timeRemainingSeconds).toBe(70 * 60);
      expect(result.questions[0]).not.toHaveProperty("correctAnswer");
      expect(examExpiryScheduler.scheduleAttemptExpiry).toHaveBeenCalledWith({
        tenantId,
        examId: "e1",
        attemptId: "at1",
        studentId: userId,
        expiresAt: result.expiresAt,
      });

      expect(progressionService.handleEnterExam).toHaveBeenCalledWith(
        tenantId,
        userId,
        "e1",
        "l1",
        "key1:progression",
      );
      // Single progression call: the unlock result travels inside the SAME
      // idempotent response (audit 2026-10-16 §6.1 — the controller used to
      // call progression a second time and always reported 0 unlocks).
      expect(result.unlocked).toEqual({
        unlocked: 1,
        lessonIds: ["lessonNext"],
      });
      // Unlocks are computed BEFORE the response is cached
      expect(
        progressionService.handleEnterExam.mock.invocationCallOrder[0],
      ).toBeLessThan(
        idempotencyService.markCompleted.mock.invocationCallOrder[0],
      );
      expect(idempotencyService.markCompleted).toHaveBeenCalled();
    });
  });

  describe("submitExamAttempt", () => {
    it("throws NotFoundException when no active attempt", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue(null);
      await expect(
        service.submitExamAttempt(tenantId, userId, "e1", {
          answers: {},
          idempotencyKey: "k1",
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("returns a timed-out response when the expiry worker already closed the attempt", async () => {
      const submittedAt = new Date();
      prisma.examAttempt.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: "at1",
          status: "TIMED_OUT",
          submittedAt,
        });

      const result = await service.submitExamAttempt(tenantId, userId, "e1", {
        answers: {},
        idempotencyKey: "k1",
      });

      expect(result).toMatchObject({
        attemptId: "at1",
        status: "TIMED_OUT",
        submittedAt,
        isTimedOut: true,
      });
      expect(idempotencyService.markCompleted).toHaveBeenCalledWith(
        tenantId,
        "k1",
        expect.objectContaining({ attemptId: "at1", isTimedOut: true }),
      );
    });

    it("marks TIMED_OUT when timer expired", async () => {
      const oldDate = new Date(Date.now() - 80 * 60 * 1000);
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        startedAt: oldDate,
        exam: { timerMinutes: 70 },
      });
      prisma.examAttempt.update.mockResolvedValue({
        id: "at1",
        status: "TIMED_OUT",
        submittedAt: new Date(),
      });

      const result = await service.submitExamAttempt(tenantId, userId, "e1", {
        answers: {},
        idempotencyKey: "k1",
      });

      expect(prisma.examAttempt.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "TIMED_OUT" }),
        }),
      );
      expect(result.isTimedOut).toBe(true);
    });

    it("marks SUBMITTED when within timer", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        startedAt: new Date(),
        exam: { timerMinutes: 70 },
      });
      prisma.examAttempt.update.mockResolvedValue({
        id: "at1",
        status: "SUBMITTED",
        submittedAt: new Date(),
      });

      const result = await service.submitExamAttempt(tenantId, userId, "e1", {
        answers: {},
        idempotencyKey: "k1",
      });

      expect(prisma.examAttempt.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "SUBMITTED" }),
        }),
      );
      expect(result.isTimedOut).toBe(false);
    });

    it("triggers COMPLETE_EXAM progression on submit", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        startedAt: new Date(),
        exam: { timerMinutes: 70 },
      });
      prisma.examAttempt.update.mockResolvedValue({
        id: "at1",
        status: "SUBMITTED",
        submittedAt: new Date(),
      });
      progressionService.handleCompleteExam.mockResolvedValue({
        unlocked: 1,
        lessonIds: ["lessonAfterExam"],
      });

      const result = await service.submitExamAttempt(tenantId, userId, "e1", {
        answers: {},
        idempotencyKey: "k1",
      });

      expect(progressionService.handleCompleteExam).toHaveBeenCalledWith(
        tenantId,
        userId,
        "e1",
      );
      expect(result.unlocked).toEqual({
        unlocked: 1,
        lessonIds: ["lessonAfterExam"],
      });
    });

    it("auto-grades a fully objective exam on submit", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        startedAt: new Date(),
        exam: {
          timerMinutes: 70,
          passingScore: 60,
          questions: [
            {
              id: "q1",
              type: "MCQ",
              points: 1,
              correctAnswer: { correctOptionId: "b" },
            },
            {
              id: "q2",
              type: "TRUE_FALSE",
              points: 1,
              correctAnswer: { correctOptionId: "true" },
            },
          ],
        },
      });
      prisma.examAttempt.update
        .mockResolvedValueOnce({
          id: "at1",
          status: "SUBMITTED",
          submittedAt: new Date(),
        })
        .mockResolvedValueOnce({
          id: "at1",
          status: "GRADED",
          score: 100,
          passed: true,
          submittedAt: new Date(),
        });

      const result = await service.submitExamAttempt(tenantId, userId, "e1", {
        answers: [
          { questionId: "q1", answer: "b" },
          { questionId: "q2", answer: "true" },
        ],
        idempotencyKey: "k1",
      });

      expect(prisma.examAttempt.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "GRADED",
            score: 100,
            passed: true,
          }),
        }),
      );
      expect(progressionService.handleCompleteExam).toHaveBeenCalledWith(
        tenantId,
        userId,
        "e1",
        100,
        true,
      );
      expect(result).toMatchObject({
        autoGraded: true,
        score: 100,
        passed: true,
        status: "GRADED",
      });
    });

    it("keeps an exam with a written question for the teacher", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        startedAt: new Date(),
        exam: {
          timerMinutes: 70,
          passingScore: 60,
          questions: [
            {
              id: "q1",
              type: "MCQ",
              points: 1,
              correctAnswer: { correctOptionId: "a" },
            },
            { id: "q2", type: "ESSAY", points: 2 },
          ],
        },
      });
      prisma.examAttempt.update.mockResolvedValue({
        id: "at1",
        status: "SUBMITTED",
        submittedAt: new Date(),
      });

      const result = await service.submitExamAttempt(tenantId, userId, "e1", {
        answers: [{ questionId: "q1", answer: "a" }],
        idempotencyKey: "k1",
      });

      expect(prisma.examAttempt.update).toHaveBeenCalledTimes(1);
      expect(progressionService.handleCompleteExam).toHaveBeenCalledWith(
        tenantId,
        userId,
        "e1",
      );
      expect(result.autoGraded).toBe(false);
      expect(result.status).toBe("SUBMITTED");
    });
  });

  describe("gradeExamAttempt", () => {
    it("allows re-grading an already graded attempt and updates score", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        status: "GRADED",
        exam: { passingScore: 60 },
        studentId: "student1",
        examId: "e1",
      });
      prisma.examAttempt.update.mockResolvedValue({
        id: "at1",
        status: "GRADED",
        score: 80,
      });
      progressionService.handleCompleteExam.mockResolvedValue({
        unlocked: 0,
        lessonIds: [],
      });

      await expect(
        service.gradeExamAttempt(tenantId, "at1", "t1", { score: 80 }),
      ).resolves.toMatchObject({ id: "at1", score: 80 });
      expect(prisma.examAttempt.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ score: 80, passed: true }),
        }),
      );
    });

    it("computes passed from passingScore", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        status: "SUBMITTED",
        exam: { passingScore: 60 },
      });
      prisma.examAttempt.update.mockResolvedValue({
        id: "at1",
        status: "GRADED",
      });

      await service.gradeExamAttempt(tenantId, "at1", "t1", { score: 75 });

      expect(prisma.examAttempt.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ passed: true }),
        }),
      );
    });

    it("evaluates PASS_EXAM with the grading verdict", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        status: "SUBMITTED",
        studentId: "student1",
        examId: "e1",
        exam: { passingScore: 60 },
      });
      prisma.examAttempt.update.mockResolvedValue({
        id: "at1",
        status: "GRADED",
      });
      progressionService.handleCompleteExam.mockResolvedValue({
        unlocked: 1,
        lessonIds: ["lessonAfterPass"],
      });

      const result = await service.gradeExamAttempt(tenantId, "at1", "t1", {
        score: 75,
      });

      expect(progressionService.handleCompleteExam).toHaveBeenCalledWith(
        tenantId,
        "student1",
        "e1",
        75,
        true,
      );
      expect(result.unlocked).toEqual({
        unlocked: 1,
        lessonIds: ["lessonAfterPass"],
      });
    });
  });

  describe("publishExam", () => {
    it("is idempotent when already published", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        id: "e1",
        status: "PUBLISHED",
      });
      const result = await service.publishExam(tenantId, "e1");
      expect(result.status).toBe("PUBLISHED");
      expect(prisma.exam.update).not.toHaveBeenCalled();
    });
  });

  describe("addQuestion", () => {
    beforeEach(() => {
      prisma.examQuestion = {
        count: jest.fn().mockResolvedValue(2),
        create: jest.fn(({ data }: any) =>
          Promise.resolve({ id: "q3", ...data }),
        ),
      };
    });

    it("throws NotFoundException for unknown exams", async () => {
      prisma.exam.findFirst.mockResolvedValue(null);
      await expect(
        service.addQuestion(tenantId, "nope", { type: "MCQ", text: "Q?" }),
      ).rejects.toThrow(NotFoundException);
    });

    it("rejects invalid question types and empty text", async () => {
      prisma.exam.findFirst.mockResolvedValue({ id: "e1" });
      await expect(
        service.addQuestion(tenantId, "e1", {
          type: "NOPE" as any,
          text: "Q?",
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.addQuestion(tenantId, "e1", { type: "MCQ", text: "  " }),
      ).rejects.toThrow(BadRequestException);
    });

    it("creates the question with server-side defaults", async () => {
      prisma.exam.findFirst.mockResolvedValue({ id: "e1" });
      const result = await service.addQuestion(tenantId, "e1", {
        type: "MCQ",
        text: "2+2?",
        options: [{ id: "a", text: "4" }],
        correctAnswer: { correctOptionId: "a" },
      });
      expect(prisma.examQuestion.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId,
            examId: "e1",
            type: "MCQ",
            points: 1,
            position: 2,
          }),
        }),
      );
      expect(result.id).toBe("q3");
    });
  });

  describe("getStudentExamView", () => {
    // Security regression (leak fix 2026-10-16): the student view used to
    // spread the full exam, including EVERY attempt's answers, score and
    // gradingData. It must query only the caller's attempts.
    const examRow = {
      id: "e1",
      lessonId: "l1",
      timerMinutes: 70,
      maxAttempts: 2,
      questions: [],
      // Deliberately no `attempts` key: the view must not depend on it.
    };

    beforeEach(() => {
      prisma.exam.findFirst.mockResolvedValue({ ...examRow });
      prisma.lesson.findUnique.mockResolvedValue({
        id: "l1",
        section: { courseId: "c1" },
      });
      prisma.enrollment.findFirst.mockResolvedValue({ id: "en1" });
    });

    it("queries ONLY the calling student's attempts", async () => {
      prisma.examAttempt.findMany.mockResolvedValue([]);

      const result = await service.getStudentExamView(tenantId, userId, "e1");

      expect(prisma.examAttempt.findMany).toHaveBeenCalledWith({
        where: { tenantId, examId: "e1", studentId: userId },
        orderBy: { attemptNumber: "desc" },
      });
      expect(result).not.toHaveProperty("attempts");
      expect(result.studentAttemptCount).toBe(0);
      expect(result.bestScore).toBeNull();
    });

    it("returns the best score the server recorded for this student only", async () => {
      prisma.examAttempt.findMany.mockResolvedValue([
        {
          id: "at2",
          studentId: userId,
          status: "GRADED",
          attemptNumber: 2,
          startedAt: new Date(),
          score: 91,
        },
        {
          id: "at1",
          studentId: userId,
          status: "GRADED",
          attemptNumber: 1,
          startedAt: new Date(),
          score: 55,
        },
        {
          id: "at3",
          studentId: userId,
          status: "IN_PROGRESS",
          attemptNumber: 3,
          startedAt: new Date(),
          score: null,
        },
      ]);

      const result = await service.getStudentExamView(tenantId, userId, "e1");

      expect(result.bestScore).toBe(91);
      expect(prisma.examAttempt.findMany).toHaveBeenCalledWith({
        where: { tenantId, examId: "e1", studentId: userId },
        orderBy: { attemptNumber: "desc" },
      });
    });

    it("rejects a locked exam view until the student has a grant", async () => {
      prisma.lesson.findUnique.mockResolvedValue({
        id: "l1",
        lockStatus: "LOCKED",
        section: { courseId: "c1" },
      });
      prisma.studentLessonUnlock.findFirst.mockResolvedValue(null);

      await expect(
        service.getStudentExamView(tenantId, userId, "e1"),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.examAttempt.findMany).not.toHaveBeenCalled();
    });

    it("never requests attempts via the exam include", async () => {
      prisma.examAttempt.findMany.mockResolvedValue([]);

      await service.getStudentExamView(tenantId, userId, "e1");

      expect(prisma.exam.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({ attempts: false }),
        }),
      );
    });

    it("computes remaining time from the student's own IN_PROGRESS attempt", async () => {
      const startedAt = new Date();
      startedAt.setMinutes(startedAt.getMinutes() - 5);
      prisma.examAttempt.findMany.mockResolvedValue([
        { id: "at1", studentId: userId, status: "IN_PROGRESS", startedAt },
      ]);

      const result = await service.getStudentExamView(tenantId, userId, "e1");

      expect(result.activeAttempt).toEqual(
        expect.objectContaining({ id: "at1" }),
      );
      expect(result.timeRemainingSeconds).toBeGreaterThan(64 * 60);
    });

    it("withholds the question paper before an attempt starts", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        ...examRow,
        questions: [
          { id: "q1", type: "MCQ", text: "Secret?", correctAnswer: "A" },
        ],
      });
      prisma.examAttempt.findMany.mockResolvedValue([]);

      const result = await service.getStudentExamView(tenantId, userId, "e1");

      expect(result.questionCount).toBe(1);
      expect(result.questions).toEqual([]);
    });

    it("returns the question paper only while an attempt is active", async () => {
      prisma.exam.findFirst.mockResolvedValue({
        ...examRow,
        questions: [{ id: "q1", type: "MCQ", text: "Q?", correctAnswer: "A" }],
      });
      prisma.examAttempt.findMany.mockResolvedValue([
        { id: "at1", studentId: userId, status: "IN_PROGRESS" },
      ]);

      const result = await service.getStudentExamView(tenantId, userId, "e1");

      expect(result.questionCount).toBe(1);
      expect(result.questions).toEqual([
        expect.objectContaining({ id: "q1", correctAnswer: undefined }),
      ]);
    });
  });

  describe("listExams", () => {
    it("returns navigation metadata only for students", async () => {
      prisma.exam.findMany.mockResolvedValue([]);

      await service.listExams(tenantId, {}, { studentSafe: true });

      const query = prisma.exam.findMany.mock.calls[0][0];
      expect(query.select).toMatchObject({
        id: true,
        title: true,
        status: true,
        lessonId: true,
        timerMinutes: true,
      });
      expect(query.select).not.toHaveProperty("description");
      expect(query.select).not.toHaveProperty("instructions");
      expect(query).not.toHaveProperty("include");
    });

    it("keeps the full authoring shape for teachers", async () => {
      prisma.exam.findMany.mockResolvedValue([]);

      await service.listExams(tenantId, {});

      const query = prisma.exam.findMany.mock.calls[0][0];
      expect(query.include).toEqual({
        lesson: { select: { id: true, title: true } },
      });
      expect(query).not.toHaveProperty("select");
    });
  });

  describe("getStudentAttemptReview", () => {
    const question = (over: Record<string, any>) => ({
      id: "q1",
      type: "MCQ",
      text: "ما إعراب الفاعل؟",
      explanation: "الفاعل مرفوع.",
      points: 1,
      position: 0,
      options: [
        { id: "a", text: "مرفوع" },
        { id: "b", text: "منصوب" },
      ],
      correctAnswer: { correctOptionId: "a" },
      ...over,
    });

    it("is scoped to the calling student's own attempt", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        attemptNumber: 1,
        status: "GRADED",
        score: 100,
        passed: true,
        answers: [{ questionId: "q1", answer: "a" }],
        exam: {
          id: "e1",
          title: "امتحان",
          showCorrectAnswers: false,
          questions: [question({})],
        },
      });

      await service.getStudentAttemptReview(tenantId, userId, "e1", "at1");

      expect(prisma.examAttempt.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: "at1",
            examId: "e1",
            studentId: userId,
            tenantId,
          },
        }),
      );
    });

    it("scores objective answers but hides the key by default", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        attemptNumber: 1,
        status: "GRADED",
        score: 100,
        passed: true,
        answers: [{ questionId: "q1", answer: "a" }],
        exam: {
          id: "e1",
          title: "امتحان",
          showCorrectAnswers: false,
          questions: [question({})],
        },
      });

      const review = await service.getStudentAttemptReview(
        tenantId,
        userId,
        "e1",
        "at1",
      );

      expect(review.correctCount).toBe(1);
      expect(review.questions[0].isCorrect).toBe(true);
      expect(review.questions[0].studentAnswer).toBe("a");
      expect(review.questions[0].correctAnswer).toBeNull();
      expect(review.questions[0].explanation).toBeNull();
    });

    it("reveals the key and the explanation when the exam allows it", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        attemptNumber: 1,
        status: "GRADED",
        score: 0,
        passed: false,
        answers: [{ questionId: "q1", answer: "b" }],
        exam: {
          id: "e1",
          title: "امتحان",
          showCorrectAnswers: true,
          questions: [question({})],
        },
      });

      const review = await service.getStudentAttemptReview(
        tenantId,
        userId,
        "e1",
        "at1",
      );

      expect(review.correctCount).toBe(0);
      expect(review.questions[0].isCorrect).toBe(false);
      expect(review.questions[0].correctAnswer).toEqual({
        correctOptionId: "a",
      });
      expect(review.questions[0].explanation).toBe("الفاعل مرفوع.");
    });

    it("leaves written questions without a machine verdict", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        attemptNumber: 1,
        status: "SUBMITTED",
        answers: [{ questionId: "q2", answer: "إجابة مقالية" }],
        exam: {
          id: "e1",
          title: "امتحان",
          showCorrectAnswers: true,
          questions: [
            question({
              id: "q2",
              type: "ESSAY",
              options: null,
              correctAnswer: null,
            }),
          ],
        },
      });

      const review = await service.getStudentAttemptReview(
        tenantId,
        userId,
        "e1",
        "at1",
      );

      expect(review.questions[0].isCorrect).toBeNull();
      expect(review.questions[0].studentAnswer).toBe("إجابة مقالية");
    });

    it("refuses to review an attempt that is still running", async () => {
      prisma.examAttempt.findFirst.mockResolvedValue({
        id: "at1",
        status: "IN_PROGRESS",
        answers: [],
        exam: {
          id: "e1",
          title: "امتحان",
          showCorrectAnswers: false,
          questions: [],
        },
      });

      await expect(
        service.getStudentAttemptReview(tenantId, userId, "e1", "at1"),
      ).rejects.toThrow(ConflictException);
    });
  });
});
