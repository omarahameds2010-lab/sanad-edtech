import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { NotificationType } from "@prisma/client";
import { PrismaService } from "../tenants/prisma.service";

export interface CreateNotificationInput {
  tenantId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  href?: string | null;
}

export interface ListNotificationsOptions {
  unreadOnly?: boolean;
  limit?: number;
}

/**
 * In-platform notifications.
 *
 * Every row belongs to exactly one student inside one tenant. Reads are always
 * scoped by BOTH tenantId and userId; RLS is the second line of defence.
 * Write helpers called from grading/issuance are fire-and-forget: a failed
 * notification must never roll back the action that produced it.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateNotificationInput) {
    return this.prisma.notification.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        href: input.href ?? null,
      },
    });
  }

  /** Best-effort write: logs and returns null instead of throwing. */
  async notify(input: CreateNotificationInput) {
    try {
      return await this.create(input);
    } catch (error) {
      this.logger.warn(
        `Notification write failed for user ${input.userId} (${input.type}): ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
      return null;
    }
  }

  async list(
    tenantId: string,
    userId: string,
    options: ListNotificationsOptions = {},
  ) {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
    const where = {
      tenantId,
      userId,
      ...(options.unreadOnly ? { readAt: null } : {}),
    };

    const [notifications, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
      this.prisma.notification.count({
        where: { tenantId, userId, readAt: null },
      }),
    ]);

    return { notifications, unreadCount };
  }

  async markRead(tenantId: string, userId: string, notificationId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, tenantId, userId },
    });
    if (!notification) {
      throw new NotFoundException("Notification not found");
    }
    if (notification.readAt) return notification;

    return this.prisma.notification.update({
      where: { id: notification.id },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(tenantId: string, userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { tenantId, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  // ==================== EVENT HELPERS ====================

  async examGraded(input: {
    tenantId: string;
    studentId: string;
    examId: string;
    examTitle: string;
    score: number;
  }) {
    return this.notify({
      tenantId: input.tenantId,
      userId: input.studentId,
      type: NotificationType.EXAM_GRADED,
      title: "امتحانك اتصحح",
      body: `«${input.examTitle}» — درجتك ${input.score}%. شوف إجاباتك واللي محتاج مراجعة.`,
      href: `/student/exams/${input.examId}`,
    });
  }

  async assignmentGraded(input: {
    tenantId: string;
    studentId: string;
    assignmentId: string;
    assignmentTitle: string;
    score: number;
  }) {
    return this.notify({
      tenantId: input.tenantId,
      userId: input.studentId,
      type: NotificationType.ASSIGNMENT_GRADED,
      title: "واجبك اتصحح",
      body: `«${input.assignmentTitle}» — درجتك ${input.score}/100.`,
      href: `/student/assignments/${input.assignmentId}`,
    });
  }

  async certificateIssued(input: {
    tenantId: string;
    studentId: string;
    code: string;
    courseTitle: string;
  }) {
    return this.notify({
      tenantId: input.tenantId,
      userId: input.studentId,
      type: NotificationType.CERTIFICATE_ISSUED,
      title: "شهادتك جاهزة",
      body: `شهادة «${input.courseTitle}» صدرت باسمك. تقدر تطبعها أو تحفظها PDF.`,
      href: `/certificates/${encodeURIComponent(input.code)}/print`,
    });
  }

  /**
   * New published lesson → one notification for every student with an ACTIVE
   * enrollment in that course. One INSERT ... SELECT keeps the fan-out cheap
   * and stays inside the request tenant scope.
   */
  async lessonPublished(input: {
    tenantId: string;
    lessonId: string;
    lessonTitle: string;
    courseId: string;
    courseTitle: string;
  }) {
    try {
      const enrollments = await this.prisma.enrollment.findMany({
        where: {
          tenantId: input.tenantId,
          courseId: input.courseId,
          status: "ACTIVE",
        },
        select: { userId: true },
      });
      const studentIds = [
        ...new Set(
          enrollments
            .map((row) => row.userId)
            .filter((userId): userId is string => Boolean(userId)),
        ),
      ];
      if (studentIds.length === 0) return { created: 0 };

      await this.prisma.notification.createMany({
        data: studentIds.map((userId) => ({
          tenantId: input.tenantId,
          userId,
          type: NotificationType.LESSON_PUBLISHED,
          title: "محاضرة جديدة",
          body: `«${input.lessonTitle}» اتضافت في ${input.courseTitle}.`,
          href: `/student/lessons/${input.lessonId}`,
        })),
      });
      return { created: studentIds.length };
    } catch (error) {
      this.logger.warn(
        `Lesson-published notifications failed for lesson ${input.lessonId}: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
      return { created: 0 };
    }
  }
}
