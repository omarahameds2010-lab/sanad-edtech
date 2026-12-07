import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../tenants/prisma.service";
import {
  CertificateStatus,
  CourseStatus,
  LessonType,
  SubmissionStatus,
} from "@prisma/client";
import { NotificationsService } from "../notifications/notifications.service";

export interface IssueCertificateInput {
  tenantId: string;
  courseId: string;
  studentUserId?: string;
  studentName: string;
  subject: string;
  performanceLevel: string;
  courseLevel: string;
  createdById?: string;
}

export interface VerifyCertificateResult {
  found: boolean;
  code?: string;
  status?: string;
  valid?: boolean;
  courseId?: string;
  subject?: string;
  performanceLevel?: string;
  courseLevel?: string;
  issuedAt?: Date;
  revokedAt?: Date | null;
}

const CERTIFICATE_SUBJECTS = [
  "coding",
  "arabic",
  "math",
  "science",
  "physics",
  "ai",
] as const;
const CERTIFICATE_LEVELS = ["1", "2", "3", "X"] as const;

/** Course subject → certificate subject; unknown subjects fall back to Arabic. */
export function deriveCertificateSubject(subject?: string | null): string {
  const value = (subject ?? "").trim().toLowerCase();
  return (CERTIFICATE_SUBJECTS as readonly string[]).includes(value)
    ? value
    : "arabic";
}

/** Course level/grade → the certificate's course level (1 | 2 | 3 | X). */
export function deriveCourseLevel(
  level?: string | null,
  grade?: string | null,
): string {
  for (const value of [level, grade]) {
    const text = (value ?? "").trim();
    if (
      (CERTIFICATE_LEVELS as readonly string[]).includes(text.toUpperCase())
    ) {
      return text.toUpperCase();
    }
    const first = text.match(/[123]/);
    if (first) return first[0];
    if (/أولى|اولى/.test(text)) return "1";
    if (/تانية|الثاني/.test(text)) return "2";
    if (/الثالث|تالتة|ثالثة/.test(text)) return "3";
  }
  return "1";
}

/** Average score → performance level. No scores at all ⇒ the neutral gold. */
export function derivePerformanceLevel(
  averageScore: number | null,
): "bronze" | "silver" | "gold" | "platinum" | "diamond" {
  if (averageScore === null) return "gold";
  if (averageScore >= 90) return "diamond";
  if (averageScore >= 80) return "platinum";
  if (averageScore >= 70) return "gold";
  if (averageScore >= 60) return "silver";
  return "bronze";
}

/**
 * Certificate issuance and verification (Phase 2 — real issuance + real
 * verification).
 *
 * Issuance creates a real, persisted certificate inside the request tenant
 * scope (RLS + explicit tenantId). The verify lookup is tenant-scoped by code
 * and never returns the student's PII beyond the issued certificate facts.
 */
@Injectable()
export class CertificatesService {
  private readonly logger = new Logger(CertificatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly notifications?: NotificationsService,
  ) {}

  async issue(input: IssueCertificateInput) {
    const course = await this.prisma.course.findFirst({
      where: { id: input.courseId, tenantId: input.tenantId },
    });
    if (!course) {
      throw new NotFoundException("Course not found");
    }

    // A certificate may only be linked to a student of the same tenant: the
    // notification and the student's «شهاداتي» list both resolve by that id.
    if (input.studentUserId) {
      const student = await this.prisma.user.findFirst({
        where: { id: input.studentUserId, tenantId: input.tenantId },
        select: { id: true },
      });
      if (!student) {
        throw new BadRequestException("Student not found in this tenant");
      }
    }

    const code = await this.generateUniqueCode();

    let certificate;
    try {
      certificate = await this.prisma.certificate.create({
        data: {
          tenantId: input.tenantId,
          code,
          courseId: input.courseId,
          studentUserId: input.studentUserId ?? null,
          studentName: input.studentName,
          subject: input.subject,
          performanceLevel: input.performanceLevel,
          courseLevel: input.courseLevel,
          status: CertificateStatus.ISSUED,
          issuedAt: new Date(),
          createdById: input.createdById ?? null,
        },
      });
    } catch (error) {
      // The partial unique index allows one active certificate per student
      // per course; a second manual issue is a clear conflict, not a 500.
      if ((error as { code?: string })?.code === "P2002") {
        throw new ConflictException(
          "An active certificate already exists for this student and course",
        );
      }
      throw error;
    }

    // Only a certificate linked to a real account has someone to notify.
    if (certificate.studentUserId) {
      void this.notifications?.certificateIssued({
        tenantId: input.tenantId,
        studentId: certificate.studentUserId,
        code: certificate.code,
        courseTitle: course.title,
      });
    }

    return certificate;
  }

  async findByCode(tenantId: string, code: string) {
    return this.prisma.certificate.findFirst({
      where: { code, tenantId },
    });
  }

  async verify(
    tenantId: string,
    code: string,
  ): Promise<VerifyCertificateResult> {
    const certificate = await this.findByCode(tenantId, code);
    if (!certificate) {
      return { found: false, code };
    }

    const revoked = certificate.status === CertificateStatus.REVOKED;
    return {
      found: true,
      code: certificate.code,
      status: revoked ? "REVOKED" : "ISSUED",
      valid: !revoked,
      courseId: certificate.courseId,
      subject: certificate.subject,
      performanceLevel: certificate.performanceLevel,
      courseLevel: certificate.courseLevel,
      issuedAt: certificate.issuedAt,
      revokedAt: certificate.revokedAt,
    };
  }

  /** Tenant-scoped certificate history for the teacher workspace. */
  async list(tenantId: string, courseId?: string) {
    return this.prisma.certificate.findMany({
      where: { tenantId, ...(courseId ? { courseId } : {}) },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            teacher: { select: { name: true } },
          },
        },
        tenant: { select: { name: true } },
      },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });
  }

  /** Certificates explicitly linked to one student account. */
  async listForStudent(tenantId: string, studentUserId: string) {
    return this.prisma.certificate.findMany({
      where: { tenantId, studentUserId },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            teacher: { select: { name: true } },
          },
        },
        tenant: { select: { name: true } },
      },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });
  }

  /**
   * Revoke a certificate. Idempotent: revoking an already-revoked certificate
   * returns the stored row unchanged.
   */
  async revoke(tenantId: string, certificateId: string) {
    const certificate = await this.prisma.certificate.findFirst({
      where: { id: certificateId, tenantId },
    });
    if (!certificate) {
      throw new NotFoundException("Certificate not found");
    }
    if (certificate.status === CertificateStatus.REVOKED) {
      return certificate;
    }
    return this.prisma.certificate.update({
      where: { id: certificate.id },
      data: { status: CertificateStatus.REVOKED, revokedAt: new Date() },
    });
  }

  // ==================== AUTOMATIC COMPLETION ====================

  /**
   * Issues a completion certificate once a student has finished a course.
   *
   * Completion is derived from real recorded work only:
   * - every published content lesson (VIDEO / PDF) has a completed lesson row,
   * - every published exam has a passed graded attempt,
   * - every published assignment has a graded submission.
   *
   * Idempotent and safe to call after any completion event: an existing ISSUED
   * certificate for the same course + student short-circuits it. Failures never
   * propagate to the grading request that triggered them.
   */
  async maybeIssueCourseCompletion(input: {
    tenantId: string;
    userId: string;
    courseId: string;
  }) {
    const { tenantId, userId, courseId } = input;
    try {
      const course = await this.prisma.course.findFirst({
        where: { id: courseId, tenantId },
        select: {
          id: true,
          title: true,
          status: true,
          subject: true,
          level: true,
          grade: true,
        },
      });
      if (!course || course.status !== CourseStatus.PUBLISHED) return null;

      const enrollment = await this.prisma.enrollment.findFirst({
        where: { tenantId, userId, courseId, status: "ACTIVE" },
        select: { id: true },
      });
      if (!enrollment) return null;

      const existing = await this.prisma.certificate.findFirst({
        where: {
          tenantId,
          courseId,
          studentUserId: userId,
          status: CertificateStatus.ISSUED,
        },
        select: { id: true },
      });
      if (existing) return null;

      const lessons = await this.prisma.lesson.findMany({
        where: { tenantId, section: { courseId }, status: "PUBLISHED" },
        select: { id: true, type: true },
      });
      const contentLessonIds = lessons
        .filter(
          (lesson) =>
            lesson.type === LessonType.VIDEO || lesson.type === LessonType.PDF,
        )
        .map((lesson) => lesson.id);

      const [exams, assignments] = await Promise.all([
        this.prisma.exam.findMany({
          where: {
            tenantId,
            status: "PUBLISHED",
            lesson: { section: { courseId } },
          },
          select: { id: true },
        }),
        this.prisma.assignment.findMany({
          where: {
            tenantId,
            status: "PUBLISHED",
            lesson: { section: { courseId } },
          },
          select: { id: true },
        }),
      ]);
      const examIds = exams.map((exam) => exam.id);
      const assignmentIds = assignments.map((assignment) => assignment.id);

      // An empty course is never "completed".
      if (
        contentLessonIds.length === 0 &&
        examIds.length === 0 &&
        assignmentIds.length === 0
      ) {
        return null;
      }

      const [progress, attempts, submissions] = await Promise.all([
        contentLessonIds.length
          ? this.prisma.lessonProgress.findMany({
              where: {
                tenantId,
                userId,
                lessonId: { in: contentLessonIds },
                completedAt: { not: null },
              },
              select: { lessonId: true },
            })
          : Promise.resolve([]),
        examIds.length
          ? this.prisma.examAttempt.findMany({
              where: { tenantId, studentId: userId, examId: { in: examIds } },
              select: { examId: true, score: true, passed: true },
            })
          : Promise.resolve([]),
        assignmentIds.length
          ? this.prisma.assignmentSubmission.findMany({
              where: {
                tenantId,
                studentId: userId,
                assignmentId: { in: assignmentIds },
              },
              select: {
                assignmentId: true,
                score: true,
                status: true,
              },
            })
          : Promise.resolve([]),
      ]);

      const seenLessons = new Set(progress.map((row) => row.lessonId));
      if (contentLessonIds.some((id) => !seenLessons.has(id))) return null;

      const bestExam = new Map<string, number>();
      const passedExam = new Set<string>();
      for (const attempt of attempts) {
        if (attempt.passed) passedExam.add(attempt.examId);
        if (attempt.score !== null && attempt.score !== undefined) {
          bestExam.set(
            attempt.examId,
            Math.max(bestExam.get(attempt.examId) ?? 0, attempt.score),
          );
        }
      }
      if (examIds.some((id) => !passedExam.has(id))) return null;

      const bestAssignment = new Map<string, number>();
      const gradedAssignment = new Set<string>();
      for (const submission of submissions) {
        if (submission.status === SubmissionStatus.GRADED) {
          gradedAssignment.add(submission.assignmentId);
        }
        if (submission.score !== null && submission.score !== undefined) {
          bestAssignment.set(
            submission.assignmentId,
            Math.max(
              bestAssignment.get(submission.assignmentId) ?? 0,
              submission.score,
            ),
          );
        }
      }
      if (assignmentIds.some((id) => !gradedAssignment.has(id))) return null;

      const student = await this.prisma.user.findFirst({
        where: { id: userId, tenantId },
        select: { name: true },
      });
      if (!student) return null;

      const scores = [...bestExam.values(), ...bestAssignment.values()];
      const average =
        scores.length > 0
          ? scores.reduce((sum, value) => sum + value, 0) / scores.length
          : null;

      const code = await this.generateUniqueCode();
      let certificate;
      try {
        certificate = await this.prisma.certificate.create({
          data: {
            tenantId,
            code,
            courseId,
            studentUserId: userId,
            studentName: student.name,
            subject: deriveCertificateSubject(course.subject),
            performanceLevel: derivePerformanceLevel(average),
            courseLevel: deriveCourseLevel(course.level, course.grade),
            status: CertificateStatus.ISSUED,
            issuedAt: new Date(),
            source: "AUTO",
          },
        });
      } catch (error) {
        // Two completion events raced: the partial unique index
        // (certificates_active_student_course_key) rejected the second row.
        // That is the expected outcome of the losing request, not a failure.
        if ((error as { code?: string })?.code === "P2002") return null;
        throw error;
      }
      void this.notifications?.certificateIssued({
        tenantId,
        studentId: userId,
        code: certificate.code,
        courseTitle: course.title,
      });

      return certificate;
    } catch (error) {
      // Never let a certificate failure break the action that completed a
      // unit of work (grading, lesson completion).
      this.logger.warn(
        `Automatic certificate failed for user ${userId} on course ${courseId}: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
      return null;
    }
  }

  /** Resolves the course of an exam and checks for completion. */
  async maybeIssueForExam(tenantId: string, userId: string, examId: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, tenantId },
      select: {
        lesson: { select: { section: { select: { courseId: true } } } },
      },
    });
    const courseId = exam?.lesson?.section?.courseId;
    if (!courseId) return null;
    return this.maybeIssueCourseCompletion({ tenantId, userId, courseId });
  }

  /** Resolves the course of an assignment and checks for completion. */
  async maybeIssueForAssignment(
    tenantId: string,
    userId: string,
    assignmentId: string,
  ) {
    const assignment = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, tenantId },
      select: {
        lesson: { select: { section: { select: { courseId: true } } } },
      },
    });
    const courseId = assignment?.lesson?.section?.courseId;
    if (!courseId) return null;
    return this.maybeIssueCourseCompletion({ tenantId, userId, courseId });
  }

  private async generateUniqueCode(): Promise<string> {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const suffix = Array.from(
        { length: 6 },
        () => alphabet[Math.floor(Math.random() * alphabet.length)],
      ).join("");
      const code = `SANAD-${suffix}`;
      const existing = await this.prisma.certificate.findFirst({
        where: { code },
      });
      if (!existing) {
        return code;
      }
    }
    throw new ConflictException("Unable to generate a unique certificate code");
  }
}
