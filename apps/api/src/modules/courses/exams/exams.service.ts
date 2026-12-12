import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../../tenants/prisma.service";
import {
  Prisma,
  ExamStatus,
  AttemptStatus,
  LessonType,
  ExamQuestionType,
} from "@prisma/client";
import { IdempotencyService } from "../../payments/security/idempotency.service";
import { ProgressionService } from "../progression/progression.service";
import { assertLessonAccessible } from "../lessons/lesson-access";
import { ExamExpiryScheduler } from "./expiry/exam-expiry.scheduler";
import { NotificationsService } from "../../notifications/notifications.service";
import { CertificatesService } from "../../certificates/certificates.service";

@Injectable()
export class ExamsService {
  private readonly DEFAULT_TIMER_MINUTES = 70; // 70 minutes default
  private readonly MAX_TIMER_MINUTES = 10080; // 1 week
  private readonly RECENT_TIMEOUT_GRACE_MS = 60_000;

  constructor(
    private prisma: PrismaService,
    private idempotencyService: IdempotencyService,
    private progressionService: ProgressionService,
    @Optional()
    private readonly examExpiryScheduler?: ExamExpiryScheduler,
    @Optional()
    private readonly notifications?: NotificationsService,
    @Optional()
    private readonly certificates?: CertificatesService,
  ) {}

  // ==================== TEACHER METHODS ====================

  async createExam(
    tenantId: string,
    userId: string,
    lessonId: string,
    dto: any,
  ) {
    // Verify lesson exists and belongs to tenant
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, tenantId },
      include: { exam: true },
    });

    if (!lesson) {
      throw new NotFoundException("Lesson not found");
    }
    if (lesson.exam) {
      throw new ConflictException("Lesson already has an exam");
    }
    if (lesson.type !== LessonType.EXAM) {
      throw new BadRequestException(
        "Lesson type must be EXAM to create an exam",
      );
    }

    const timerMinutes = dto.timerMinutes ?? this.DEFAULT_TIMER_MINUTES;
    if (timerMinutes > this.MAX_TIMER_MINUTES) {
      throw new BadRequestException(
        `Timer cannot exceed ${this.MAX_TIMER_MINUTES} minutes`,
      );
    }

    const exam = await this.prisma.exam.create({
      data: {
        tenantId,
        lessonId,
        title: dto.title,
        description: dto.description,
        instructions: dto.instructions,
        timerMinutes,
        passingScore: dto.passingScore ?? 60,
        maxAttempts: dto.maxAttempts ?? 1,
        shuffleQuestions: dto.shuffleQuestions ?? false,
        shuffleOptions: dto.shuffleOptions ?? false,
        showResults: dto.showResults ?? true,
        showCorrectAnswers: dto.showCorrectAnswers ?? false,
        status: ExamStatus.DRAFT,
      },
    });

    // Update lesson with exam reference
    await this.prisma.lesson.update({
      where: { id: lessonId },
      data: { examId: exam.id },
    });

    return exam;
  }

  async getExam(
    tenantId: string,
    examId: string,
    includeQuestions = false,
    includeAttempts = false,
  ) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, tenantId },
      include: {
        lesson: {
          select: { id: true, title: true, sectionId: true },
        },
        questions: includeQuestions
          ? {
              orderBy: { position: "asc" },
            }
          : false,
        attempts: includeAttempts,
      },
    });

    if (!exam) {
      throw new NotFoundException("Exam not found");
    }

    // Hide correct answers from students
    if (includeQuestions) {
      exam.questions = exam.questions.map((q: any) => ({
        ...q,
        correctAnswer: undefined,
      }));
    }

    return exam;
  }

  async listExams(
    tenantId: string,
    filters: {
      lessonId?: string;
      status?: ExamStatus;
      cursor?: string;
      limit?: number;
    },
    options?: { studentSafe?: boolean },
  ) {
    const where: Prisma.ExamWhereInput = { tenantId };
    if (filters.lessonId) where.lessonId = filters.lessonId;
    if (filters.status) where.status = filters.status;

    const limit = filters.limit ?? 20;
    const exams: any[] = options?.studentSafe
      ? await this.prisma.exam.findMany({
          where,
          orderBy: { createdAt: "desc" },
          take: limit + 1,
          cursor: filters.cursor ? { id: filters.cursor } : undefined,
          // Student index: navigation metadata only. Description,
          // instructions, questions and attempts stay behind `/view`, which
          // enforces enrollment + the per-student lesson grant.
          select: {
            id: true,
            title: true,
            status: true,
            lessonId: true,
            timerMinutes: true,
            lesson: { select: { id: true, title: true } },
          },
        })
      : await this.prisma.exam.findMany({
          where,
          orderBy: { createdAt: "desc" },
          take: limit + 1,
          cursor: filters.cursor ? { id: filters.cursor } : undefined,
          include: { lesson: { select: { id: true, title: true } } },
        });

    let nextCursor: string | null = null;
    if (exams.length > limit) {
      const next = exams.pop();
      nextCursor = next!.id;
    }

    return { exams, nextCursor };
  }

  async updateExam(tenantId: string, examId: string, dto: any) {
    const exam = await this.getExam(tenantId, examId);

    // Cannot change timer if there are active attempts
    if (dto.timerMinutes && dto.timerMinutes !== exam.timerMinutes) {
      const activeAttempts = await this.prisma.examAttempt.count({
        where: {
          examId,
          status: { in: [AttemptStatus.IN_PROGRESS, AttemptStatus.SUBMITTED] },
        },
      });
      if (activeAttempts > 0) {
        throw new BadRequestException(
          "Cannot change timer while there are active attempts",
        );
      }
    }

    const updated = await this.prisma.exam.update({
      where: { id: examId },
      data: {
        title: dto.title,
        description: dto.description,
        instructions: dto.instructions,
        timerMinutes: dto.timerMinutes,
        passingScore: dto.passingScore,
        maxAttempts: dto.maxAttempts,
        shuffleQuestions: dto.shuffleQuestions,
        shuffleOptions: dto.shuffleOptions,
        showResults: dto.showResults,
        showCorrectAnswers: dto.showCorrectAnswers,
        status: dto.status,
      },
    });

    return updated;
  }

  /**
   * Add a question to an exam. There is intentionally no other way to
   * create questions — this is the single writer (teacher-only route).
   */
  async addQuestion(
    tenantId: string,
    examId: string,
    dto: {
      type: ExamQuestionType;
      text: string;
      explanation?: string;
      points?: number;
      position?: number;
      options?: any[];
      correctAnswer?: any;
    },
  ) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, tenantId },
    });
    if (!exam) {
      throw new NotFoundException("Exam not found");
    }

    if (!Object.values(ExamQuestionType).includes(dto.type)) {
      throw new BadRequestException("Invalid question type");
    }
    if (!dto.text || dto.text.trim() === "") {
      throw new BadRequestException("Question text is required");
    }

    const position =
      dto.position ??
      (await this.prisma.examQuestion.count({ where: { examId } }));

    return this.prisma.examQuestion.create({
      data: {
        tenantId,
        examId,
        type: dto.type,
        text: dto.text,
        explanation: dto.explanation,
        points: dto.points ?? 1,
        position,
        options: (dto.options ?? null) as any,
        correctAnswer: (dto.correctAnswer ?? null) as any,
      },
    });
  }

  async publishExam(tenantId: string, examId: string) {
    const exam = await this.getExam(tenantId, examId);

    if (exam.status === ExamStatus.PUBLISHED) {
      return exam;
    }

    const updated = await this.prisma.exam.update({
      where: { id: examId },
      data: { status: ExamStatus.PUBLISHED },
    });

    // Also publish the lesson if it's not published
    await this.prisma.lesson.update({
      where: { id: exam.lessonId },
      data: { status: "PUBLISHED", publishedAt: new Date() },
    });

    return updated;
  }

  async archiveExam(tenantId: string, examId: string) {
    const exam = await this.getExam(tenantId, examId);

    const updated = await this.prisma.exam.update({
      where: { id: examId },
      data: { status: ExamStatus.ARCHIVED },
    });

    return updated;
  }

  async gradeExamAttempt(
    tenantId: string,
    attemptId: string,
    teacherId: string,
    dto: { score: number; feedback?: string; gradingData?: any },
  ) {
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, tenantId },
      include: { exam: true },
    });

    if (!attempt) {
      throw new NotFoundException("Attempt not found");
    }
    if (attempt.status === AttemptStatus.IN_PROGRESS) {
      throw new ConflictException("Attempt has not been submitted yet");
    }
    // A graded attempt can be safely re-graded by a teacher in the same tenant
    // (score/feedback are updated, progression is idempotent). No cross-tenant
    // read is possible: findFirst is tenantId-scoped + RLS.
    if (dto.score < 0 || dto.score > 100) {
      throw new BadRequestException("Score must be between 0 and 100");
    }

    const passed = dto.score >= attempt.exam.passingScore;

    const updated = await this.prisma.examAttempt.update({
      where: { id: attemptId },
      data: {
        status: AttemptStatus.GRADED,
        score: dto.score,
        passed,
        gradedBy: teacherId,
        gradedAt: new Date(),
        gradingData: dto.gradingData as any,
      },
    });

    // Grading is the only point where the score and the pass/fail verdict are
    // both known, so PASS_EXAM and SCORE_THRESHOLD are evaluated here.
    // COMPLETE_EXAM was already granted at submit (idempotent no-op).
    const unlocked = await this.progressionService.handleCompleteExam(
      tenantId,
      attempt.studentId,
      attempt.examId,
      dto.score,
      passed,
    );

    // The student sees the result without refreshing the exam list.
    void this.notifications?.examGraded({
      tenantId,
      studentId: attempt.studentId,
      examId: attempt.examId,
      examTitle: attempt.exam.title,
      score: dto.score,
    });
    void this.certificates?.maybeIssueForExam(
      tenantId,
      attempt.studentId,
      attempt.examId,
    );

    return { ...updated, unlocked };
  }

  // ==================== STUDENT METHODS ====================

  async getStudentExamView(tenantId: string, userId: string, examId: string) {
    // Student view: questions only — never load the class's attempts.
    // Fetch ONLY this student's attempts below (leak fix 2026-10-16).
    const exam = await this.getExam(tenantId, examId, true);

    // Check enrollment
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: exam.lessonId },
      include: { section: { include: { course: true } } },
    });

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        userId,
        courseId: lesson.section.courseId,
        status: "ACTIVE",
      },
    });

    if (!enrollment) {
      throw new ForbiddenException("Not enrolled in this course");
    }

    // The lesson page hides locked assessments, so the API must do the same:
    // otherwise the exam id is a direct bypass around the lock.
    await assertLessonAccessible(this.prisma, tenantId, userId, lesson);

    // ONLY this student's attempts — previously every attempt's answers,
    // score and gradingData leaked into the response via `...exam`.
    const attempts = await this.prisma.examAttempt.findMany({
      where: { tenantId, examId, studentId: userId },
      orderBy: { attemptNumber: "desc" },
    });
    const attemptCount = attempts.length;

    // Excellence stars read only scores that the server already recorded for
    // this student. A scoreless attempt stays scoreless; nothing is estimated.
    const bestScore = attempts.reduce<number | null>((best, attempt) => {
      if (attempt.score === null || attempt.score === undefined) return best;
      return best === null ? attempt.score : Math.max(best, attempt.score);
    }, null);

    // Check if can attempt
    const canAttempt = await this.canStudentAttempt(
      exam,
      attemptCount,
      attempts,
    );

    // Get active attempt (in progress)
    const activeAttempt = attempts.find(
      (a) => a.status === AttemptStatus.IN_PROGRESS,
    );

    let timeRemainingSeconds: number | undefined;
    let isExpired = false;

    if (activeAttempt) {
      const now = new Date();
      const expiresAt = new Date(activeAttempt.startedAt);
      expiresAt.setMinutes(expiresAt.getMinutes() + exam.timerMinutes);
      timeRemainingSeconds = Math.max(
        0,
        Math.floor((expiresAt.getTime() - now.getTime()) / 1000),
      );
      isExpired = timeRemainingSeconds === 0;
    }

    return {
      ...exam,
      // The intro/closed screen needs a count, not the paper. Returning the
      // questions before `enter` let a student read the whole exam while the
      // timer was stopped. Only an active attempt may receive the paper.
      questions: activeAttempt ? exam.questions : [],
      questionCount: exam.questions.length,
      studentAttemptCount: attemptCount,
      bestScore,
      canAttempt,
      timeRemainingSeconds,
      isExpired,
      activeAttempt: activeAttempt
        ? {
            id: activeAttempt.id,
            status: activeAttempt.status,
            startedAt: activeAttempt.startedAt,
          }
        : null,
    };
  }

  private async canStudentAttempt(
    exam: any,
    attemptCount: number,
    attempts: any[],
  ): Promise<boolean> {
    if (attemptCount >= exam.maxAttempts) {
      return false;
    }

    // Check if there's an active (in progress) attempt
    const hasActiveAttempt = attempts.some(
      (a) => a.status === AttemptStatus.IN_PROGRESS,
    );

    if (hasActiveAttempt) {
      return false;
    }

    return true;
  }

  async startExamAttempt(
    tenantId: string,
    userId: string,
    examId: string,
    idempotencyKey: string,
  ) {
    // Check idempotency
    const idempotencyResult = await this.idempotencyService.checkAndStore(
      tenantId,
      userId,
      idempotencyKey,
      "exam:start",
      { examId },
    );

    if (!idempotencyResult.isNew && idempotencyResult.response !== undefined) {
      // Return cached response
      return idempotencyResult.response;
    }

    const exam = await this.getExam(tenantId, examId, true);

    if (exam.status !== ExamStatus.PUBLISHED) {
      throw new BadRequestException("Exam is not published");
    }

    // Check enrollment
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: exam.lessonId },
      include: { section: { include: { course: true } } },
    });

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        userId,
        courseId: lesson.section.courseId,
        status: "ACTIVE",
      },
    });

    if (!enrollment) {
      throw new ForbiddenException("Not enrolled in this course");
    }

    // Starting an attempt is the ENTER_EXAM progression event. It must only be
    // reachable after the earlier assignment has unlocked this lesson.
    await assertLessonAccessible(this.prisma, tenantId, userId, lesson);

    // Check attempt count
    const attemptCount = await this.prisma.examAttempt.count({
      where: { examId, studentId: userId },
    });

    if (attemptCount >= exam.maxAttempts) {
      throw new BadRequestException("Maximum attempts reached");
    }

    // Check for active attempt
    const activeAttempt = await this.prisma.examAttempt.findFirst({
      where: {
        examId,
        studentId: userId,
        status: AttemptStatus.IN_PROGRESS,
      },
    });

    if (activeAttempt) {
      throw new ConflictException("You already have an active attempt");
    }

    // Get attempt number
    const attemptNumber = attemptCount + 1;

    // Shuffle questions if enabled
    let questions = exam.questions;
    if (exam.shuffleQuestions) {
      questions = this.shuffleArray([...questions]);
    }

    // Shuffle options if enabled
    if (exam.shuffleOptions) {
      questions = questions.map((q: any) => ({
        ...q,
        options: q.options ? this.shuffleArray([...q.options]) : q.options,
      }));
    }

    // Create attempt with server-authoritative timer
    const startedAt = new Date();
    const expiresAt = new Date(startedAt);
    expiresAt.setMinutes(expiresAt.getMinutes() + exam.timerMinutes);

    const attempt = await this.prisma.examAttempt.create({
      data: {
        tenantId,
        examId,
        studentId: userId,
        attemptNumber,
        status: AttemptStatus.IN_PROGRESS,
        startedAt,
        timeRemainingSeconds: exam.timerMinutes * 60,
      },
    });

    // Server-side expiry: the job survives an API restart and closes an
    // abandoned attempt even when the student's tab never submits. Scheduled a
    // few seconds after the deadline so the client auto-submit wins the normal
    // race. Queue failures are intentionally non-fatal.
    await this.examExpiryScheduler?.scheduleAttemptExpiry({
      tenantId,
      examId,
      attemptId: attempt.id,
      studentId: userId,
      expiresAt,
    });

    // Trigger progression ONCE: ENTER_EXAM → unlock the next lesson for THIS
    // student (audit 2026-10-16 §6.1 — this used to be a tenant-wide flip AND
    // the controller called it a second time). It runs before the idempotent
    // response is stored so retries return the same unlock data.
    const unlocked = await this.progressionService.handleEnterExam(
      tenantId,
      userId,
      examId,
      lesson.id,
      `${idempotencyKey}:progression`,
    );

    const response = {
      attemptId: attempt.id,
      examId,
      attemptNumber,
      startedAt,
      expiresAt,
      timeRemainingSeconds: exam.timerMinutes * 60,
      timerMinutes: exam.timerMinutes,
      questions: questions.map((q: any) => ({
        id: q.id,
        type: q.type,
        text: q.text,
        points: q.points,
        position: q.position,
        options: q.options,
        // correctAnswer intentionally omitted
      })),
      unlocked,
    };

    // Store idempotency response
    await this.idempotencyService.markCompleted(
      tenantId,
      idempotencyKey,
      response,
    );

    return response;
  }

  async submitExamAttempt(
    tenantId: string,
    userId: string,
    examId: string,
    dto: { answers: any; idempotencyKey: string },
  ) {
    // Check idempotency
    const idempotencyResult = await this.idempotencyService.checkAndStore(
      tenantId,
      userId,
      dto.idempotencyKey,
      "exam:submit",
      { examId, answers: dto.answers },
    );

    if (!idempotencyResult.isNew && idempotencyResult.response !== undefined) {
      return idempotencyResult.response;
    }

    // Find active attempt
    const attempt = await this.prisma.examAttempt.findFirst({
      where: {
        tenantId,
        examId,
        studentId: userId,
        status: AttemptStatus.IN_PROGRESS,
      },
      include: { exam: { include: { questions: true } } },
    });

    if (!attempt) {
      // The server-side expiry worker may have closed the attempt between the
      // client's submit click and this request. Return the same timed-out shape
      // instead of a confusing 404 (only for a very recent auto-expiry).
      const recentlyTimedOut = await this.prisma.examAttempt.findFirst({
        where: {
          tenantId,
          examId,
          studentId: userId,
          status: AttemptStatus.TIMED_OUT,
          submittedAt: {
            gte: new Date(Date.now() - this.RECENT_TIMEOUT_GRACE_MS),
          },
        },
        orderBy: { submittedAt: "desc" },
      });

      if (recentlyTimedOut) {
        const response = {
          attemptId: recentlyTimedOut.id,
          status: AttemptStatus.TIMED_OUT,
          submittedAt: recentlyTimedOut.submittedAt,
          isTimedOut: true,
          message: "Exam submitted: timer expired",
        };
        await this.idempotencyService.markCompleted(
          tenantId,
          dto.idempotencyKey,
          response,
        );
        return response;
      }

      throw new NotFoundException("No active attempt found");
    }

    const exam = attempt.exam;
    const now = new Date();
    const expiresAt = new Date(attempt.startedAt);
    expiresAt.setMinutes(expiresAt.getMinutes() + exam.timerMinutes);

    // Check if expired
    const isExpired = now > expiresAt;

    let status: AttemptStatus = AttemptStatus.SUBMITTED;
    if (isExpired) {
      status = AttemptStatus.TIMED_OUT;
    }

    let updated = await this.prisma.examAttempt.update({
      where: { id: attempt.id },
      data: {
        status,
        answers: dto.answers as any,
        submittedAt: now,
      },
    });

    // Fully-objective exams are graded on submit so a class of hundreds never
    // waits in a manual queue for answers a machine can score exactly.
    // Written questions (ESSAY / SHORT_ANSWER / MATCHING) keep the attempt
    // SUBMITTED for the teacher.
    const autoGrade = this.gradeObjectiveExam(exam, dto.answers);
    let unlocked;
    if (autoGrade) {
      updated = await this.prisma.examAttempt.update({
        where: { id: attempt.id },
        data: {
          status: AttemptStatus.GRADED,
          score: autoGrade.score,
          passed: autoGrade.passed,
          gradedAt: new Date(),
          gradingData: {
            autoGraded: true,
            correct: autoGrade.correct,
            questions: autoGrade.questionCount,
          } as any,
        },
      });
      unlocked = await this.progressionService.handleCompleteExam(
        tenantId,
        userId,
        examId,
        autoGrade.score,
        autoGrade.passed,
      );
      void this.notifications?.examGraded({
        tenantId,
        studentId: userId,
        examId,
        examTitle: exam.title,
        score: autoGrade.score,
      });
      void this.certificates?.maybeIssueForExam(tenantId, userId, examId);
    } else {
      // SUBMITTED and TIMED_OUT both close the attempt — the client
      // auto-submits at zero, so the student handed in whatever they had.
      // COMPLETE_EXAM is therefore granted for both, and never while the
      // attempt is still open.
      unlocked = await this.progressionService.handleCompleteExam(
        tenantId,
        userId,
        examId,
      );
    }

    const response = {
      attemptId: updated.id,
      status: updated.status,
      submittedAt: updated.submittedAt,
      isTimedOut: status === AttemptStatus.TIMED_OUT,
      autoGraded: Boolean(autoGrade),
      ...(autoGrade
        ? { score: autoGrade.score, passed: autoGrade.passed }
        : {}),
      message: isExpired
        ? "Exam submitted: timer expired"
        : "Exam submitted successfully",
      unlocked,
    };

    await this.idempotencyService.markCompleted(
      tenantId,
      dto.idempotencyKey,
      response,
    );
    return response;
  }

  /**
   * Scores an exam only when every question is machine-checkable
   * (MCQ / TRUE_FALSE with a stored correctOptionId). A single written
   * question returns null so the attempt stays in the teacher's queue.
   */
  private gradeObjectiveExam(
    exam:
      | {
          passingScore?: number | null;
          questions?: Array<{
            id: string;
            type: ExamQuestionType;
            points?: number | null;
            correctAnswer?: any;
          }>;
        }
      | null
      | undefined,
    answers: any,
  ): {
    score: number;
    passed: boolean;
    correct: number;
    questionCount: number;
  } | null {
    const questions = exam?.questions ?? [];
    if (questions.length === 0) return null;

    const objective = questions.every(
      (question) =>
        (question.type === ExamQuestionType.MCQ ||
          question.type === ExamQuestionType.TRUE_FALSE) &&
        question.correctAnswer &&
        typeof question.correctAnswer === "object" &&
        typeof question.correctAnswer.correctOptionId === "string",
    );
    if (!objective) return null;

    const byQuestion = this.answersByQuestion(answers);

    let earned = 0;
    let totalPoints = 0;
    let correct = 0;
    for (const question of questions) {
      const points =
        question.points && question.points > 0 ? question.points : 1;
      totalPoints += points;
      const answer = this.normalizeAnswerValue(byQuestion.get(question.id));
      if (answer === question.correctAnswer.correctOptionId) {
        earned += points;
        correct += 1;
      }
    }
    if (totalPoints === 0) return null;

    const score = Math.round((earned / totalPoints) * 100);
    return {
      score,
      passed: score >= (exam?.passingScore ?? 60),
      correct,
      questionCount: questions.length,
    };
  }

  /** The stored answer payload may be an array (web) or an object (legacy). */
  private answersByQuestion(answers: any): Map<string, any> {
    const map = new Map<string, any>();
    if (Array.isArray(answers)) {
      for (const entry of answers) {
        if (entry && typeof entry === "object" && entry.questionId) {
          map.set(String(entry.questionId), entry.answer);
        }
      }
    } else if (answers && typeof answers === "object") {
      for (const [questionId, answer] of Object.entries(answers)) {
        map.set(questionId, answer);
      }
    }
    return map;
  }

  private normalizeAnswerValue(raw: any): string | null {
    if (typeof raw === "string") return raw;
    if (raw && typeof raw === "object") {
      const value = raw.optionId ?? raw.answer ?? raw.correctOptionId;
      return typeof value === "string" ? value : null;
    }
    return null;
  }

  /**
   * Student-safe review of one of their own attempts.
   *
   * Returns the question, the student's answer and per-question correctness.
   * The answer key and the explanation leave the server only when the exam
   * has showCorrectAnswers enabled. Another student's attempt is unreachable:
   * the lookup is scoped by tenant AND studentId.
   */
  async getStudentAttemptReview(
    tenantId: string,
    userId: string,
    examId: string,
    attemptId: string,
  ) {
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, examId, studentId: userId, tenantId },
      include: {
        exam: {
          include: { questions: { orderBy: { position: "asc" } } },
        },
      },
    });

    if (!attempt) throw new NotFoundException("Attempt not found");
    if (attempt.status === AttemptStatus.IN_PROGRESS) {
      throw new ConflictException("Attempt is still in progress");
    }

    const exam = attempt.exam;
    const answers = this.answersByQuestion(attempt.answers);
    let earnedPoints = 0;
    let totalPoints = 0;
    let correctCount = 0;

    const questions = exam.questions.map((question) => {
      const points = question.points > 0 ? question.points : 1;
      totalPoints += points;
      const studentAnswer = answers.get(question.id) ?? null;
      const normalized = this.normalizeAnswerValue(studentAnswer);
      const key =
        question.correctAnswer &&
        typeof question.correctAnswer === "object" &&
        typeof (question.correctAnswer as any).correctOptionId === "string"
          ? ((question.correctAnswer as any).correctOptionId as string)
          : null;
      const isObjective =
        question.type === ExamQuestionType.MCQ ||
        question.type === ExamQuestionType.TRUE_FALSE;
      const isCorrect = isObjective && key !== null && normalized === key;
      if (isCorrect) {
        earnedPoints += points;
        correctCount += 1;
      }

      return {
        id: question.id,
        type: question.type,
        text: question.text,
        points,
        options: question.options,
        studentAnswer,
        // null for written questions: only the teacher can judge them.
        isCorrect: isObjective ? isCorrect : null,
        correctAnswer: exam.showCorrectAnswers
          ? (question.correctAnswer ?? null)
          : null,
        explanation: exam.showCorrectAnswers
          ? (question.explanation ?? null)
          : null,
      };
    });

    return {
      attemptId: attempt.id,
      examId,
      examTitle: exam.title,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      submittedAt: attempt.submittedAt,
      gradedAt: attempt.gradedAt,
      score: attempt.score,
      passed: attempt.passed,
      showCorrectAnswers: exam.showCorrectAnswers,
      correctCount,
      questionCount: questions.length,
      earnedPoints,
      totalPoints,
      questions,
    };
  }

  async getExamTimer(tenantId: string, userId: string, examId: string) {
    const attempt = await this.prisma.examAttempt.findFirst({
      where: {
        examId,
        studentId: userId,
        status: AttemptStatus.IN_PROGRESS,
      },
      include: { exam: true },
    });

    if (!attempt) {
      throw new NotFoundException("No active attempt found");
    }

    const exam = attempt.exam;
    const now = new Date();
    const expiresAt = new Date(attempt.startedAt);
    expiresAt.setMinutes(expiresAt.getMinutes() + exam.timerMinutes);
    const timeRemainingSeconds = Math.max(
      0,
      Math.floor((expiresAt.getTime() - now.getTime()) / 1000),
    );
    const isExpired = timeRemainingSeconds === 0;

    return {
      expiresAt,
      timeRemainingSeconds,
      isExpired,
      status: attempt.status,
    };
  }

  async getStudentExamAttempts(
    tenantId: string,
    userId: string,
    examId: string,
  ) {
    const attempts = await this.prisma.examAttempt.findMany({
      where: { examId, studentId: userId, tenantId },
      orderBy: { startedAt: "desc" },
      include: {
        exam: {
          select: { timerMinutes: true, passingScore: true, showResults: true },
        },
      },
    });

    return attempts.map((a) => {
      const expiresAt = new Date(a.startedAt);
      expiresAt.setMinutes(
        expiresAt.getMinutes() +
          (a.exam?.timerMinutes ?? this.DEFAULT_TIMER_MINUTES),
      );
      const now = new Date();
      const timeRemainingSeconds = Math.max(
        0,
        Math.floor((expiresAt.getTime() - now.getTime()) / 1000),
      );
      const isExpired = timeRemainingSeconds === 0;

      // Hide answers if showResults is false
      const showAnswers = a.exam?.showResults ?? true;

      return {
        ...a,
        answers: showAnswers ? a.answers : undefined,
        timeRemainingSeconds,
        isExpired,
      };
    });
  }

  // ==================== TEACHER GRADING ====================

  async getAttemptsForGrading(
    tenantId: string,
    examId: string,
    filters: { status?: AttemptStatus; cursor?: string; limit?: number },
  ) {
    const where: Prisma.ExamAttemptWhereInput = {
      examId,
      tenantId,
      // Only submitted/timed-out/graded attempts are teacher review work;
      // in-progress and cancelled attempts never enter the grading queue.
      status: { notIn: [AttemptStatus.IN_PROGRESS, AttemptStatus.CANCELLED] },
      submittedAt: { not: null },
    };
    if (filters.status) where.status = filters.status;

    const limit = filters.limit ?? 20;
    const attempts = await this.prisma.examAttempt.findMany({
      where,
      orderBy: { startedAt: "asc" }, // Oldest first for grading queue
      take: limit + 1,
      cursor: filters.cursor ? { id: filters.cursor } : undefined,
      include: {
        student: { select: { id: true, name: true, phone: true, email: true } },
        exam: {
          select: { timerMinutes: true, passingScore: true, maxAttempts: true },
        },
      },
    });

    let nextCursor: string | null = null;
    if (attempts.length > limit) {
      const next = attempts.pop();
      nextCursor = next!.id;
    }

    return {
      attempts: attempts.map((a) => {
        const expiresAt = new Date(a.startedAt);
        expiresAt.setMinutes(
          expiresAt.getMinutes() +
            (a.exam?.timerMinutes ?? this.DEFAULT_TIMER_MINUTES),
        );
        const now = new Date();
        const timeRemainingSeconds = Math.max(
          0,
          Math.floor((expiresAt.getTime() - now.getTime()) / 1000),
        );
        const isExpired = timeRemainingSeconds === 0;
        return {
          ...a,
          timeRemainingSeconds,
          isExpired,
        };
      }),
      nextCursor,
    };
  }

  // ==================== HELPER METHODS ====================

  private shuffleArray<T>(array: T[]): T[] {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }
}
