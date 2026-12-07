import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../../tenants/prisma.service";
import { applyTenantContext } from "../../../common/prisma/tenant-context";
import {
  ContentLockStatus,
  ContentUnlockType,
  LessonType,
  VideoStatus,
} from "@prisma/client";
import { NotificationsService } from "../../notifications/notifications.service";
import { Optional } from "@nestjs/common";

@Injectable()
export class LessonsService {
  constructor(
    private prisma: PrismaService,
    @Optional()
    private readonly notifications?: NotificationsService,
  ) {}

  private slugify(title: string): string {
    return (
      title
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-") +
      "-" +
      Date.now().toString(36)
    );
  }

  private assertLockStatus(lockStatus?: ContentLockStatus) {
    if (
      lockStatus !== undefined &&
      !Object.values(ContentLockStatus).includes(lockStatus)
    ) {
      throw new BadRequestException("Invalid lockStatus");
    }
  }

  /**
   * Validates an authored unlock rule before it is written and returns the
   * normalized columns. Returning null means "the caller did not change the
   * rule" so Prisma leaves the existing values untouched.
   *
   * The target is always re-fetched under (tenantId, id) and checked against
   * the lesson's own course: a client can never point a lesson at another
   * tenant's assessment, or at an assessment from a different course.
   */
  private async resolveUnlockRule(
    tenantId: string,
    courseId: string,
    rule: {
      unlockType?: ContentUnlockType | null;
      unlockTargetId?: string | null;
      assignmentPassingScore?: number | null;
      examPassingScore?: number | null;
    },
  ): Promise<{
    unlockType: ContentUnlockType;
    unlockTargetId: string | null;
    assignmentPassingScore: number | null;
    examPassingScore: number | null;
  } | null> {
    if (rule.unlockType === undefined || rule.unlockType === null) {
      return null;
    }

    const unlockType = rule.unlockType;
    if (!Object.values(ContentUnlockType).includes(unlockType)) {
      throw new BadRequestException("Invalid unlockType");
    }

    const cleared = {
      unlockType,
      unlockTargetId: null,
      assignmentPassingScore: null,
      examPassingScore: null,
    };

    if (
      unlockType === ContentUnlockType.NONE ||
      unlockType === ContentUnlockType.MANUAL ||
      unlockType === ContentUnlockType.TIME_ELAPSED
    ) {
      return cleared;
    }

    const targetId = rule.unlockTargetId;
    if (!targetId) {
      throw new BadRequestException(
        `unlockTargetId is required for ${unlockType}`,
      );
    }

    const threshold = (
      value: number | null | undefined,
      field: string,
    ): number | null => {
      if (value === undefined || value === null) return null;
      if (!Number.isInteger(value) || value < 0 || value > 100) {
        throw new BadRequestException(
          `${field} must be an integer between 0 and 100`,
        );
      }
      return value;
    };

    const exam = await this.prisma.exam.findFirst({
      where: { id: targetId, tenantId },
      include: {
        lesson: { include: { section: { select: { courseId: true } } } },
      },
    });
    const examInCourse =
      exam && exam.lesson.section.courseId === courseId ? exam : null;

    const assignment = examInCourse
      ? null
      : await this.prisma.assignment.findFirst({
          where: { id: targetId, tenantId },
          include: {
            lesson: { include: { section: { select: { courseId: true } } } },
          },
        });
    const assignmentInCourse =
      assignment && assignment.lesson.section.courseId === courseId
        ? assignment
        : null;

    if (!examInCourse && !assignmentInCourse) {
      throw new BadRequestException(
        "unlockTargetId must be an assignment or exam in this course",
      );
    }

    const examRules: ContentUnlockType[] = [
      ContentUnlockType.ENTER_EXAM,
      ContentUnlockType.COMPLETE_EXAM,
      ContentUnlockType.PASS_EXAM,
    ];
    if (examRules.includes(unlockType)) {
      if (!examInCourse) {
        throw new BadRequestException(
          `${unlockType} must target an exam in this course`,
        );
      }
      return {
        unlockType,
        unlockTargetId: targetId,
        assignmentPassingScore: null,
        examPassingScore: null,
      };
    }

    if (unlockType === ContentUnlockType.SCORE_THRESHOLD) {
      if (examInCourse) {
        const examPassingScore = threshold(
          rule.examPassingScore,
          "examPassingScore",
        );
        if (examPassingScore === null) {
          throw new BadRequestException(
            "examPassingScore is required for a SCORE_THRESHOLD exam rule",
          );
        }
        return {
          unlockType,
          unlockTargetId: targetId,
          assignmentPassingScore: null,
          examPassingScore,
        };
      }

      const assignmentPassingScore = threshold(
        rule.assignmentPassingScore,
        "assignmentPassingScore",
      );
      if (assignmentPassingScore === null) {
        throw new BadRequestException(
          "assignmentPassingScore is required for a SCORE_THRESHOLD assignment rule",
        );
      }
      return {
        unlockType,
        unlockTargetId: targetId,
        assignmentPassingScore,
        examPassingScore: null,
      };
    }

    // ENTER_ASSIGNMENT / COMPLETE_ASSIGNMENT
    if (!assignmentInCourse) {
      throw new BadRequestException(
        `${unlockType} must target an assignment in this course`,
      );
    }
    return {
      unlockType,
      unlockTargetId: targetId,
      assignmentPassingScore: null,
      examPassingScore: null,
    };
  }

  async createLesson(
    tenantId: string,
    sectionId: string,
    dto: {
      title: string;
      type: LessonType;
      slug?: string;
      description?: string;
      videoId?: string;
      duration?: number;
      orderIndex?: number;
      isFree?: boolean;
      releaseAt?: Date;
      /** Authoring default is UNLOCKED — the teacher publishes freely;
       *  lock states are authored later (progression extension points). */
      lockStatus?: ContentLockStatus;
      unlockType?: ContentUnlockType;
      unlockTargetId?: string | null;
      assignmentPassingScore?: number | null;
      examPassingScore?: number | null;
    },
  ) {
    const section = await this.prisma.section.findFirst({
      where: { id: sectionId, tenantId },
    });
    if (!section) throw new NotFoundException("Section not found");

    let orderIndex = dto.orderIndex;
    if (orderIndex === undefined || orderIndex === null) {
      const max = await this.prisma.lesson.aggregate({
        where: { sectionId, tenantId },
        _max: { orderIndex: true },
      });
      orderIndex = (max._max.orderIndex ?? 0) + 1;
    }

    this.assertLockStatus(dto.lockStatus);
    const unlockRule = await this.resolveUnlockRule(
      tenantId,
      section.courseId,
      dto,
    );

    // A lesson that carries an unlock rule must be LOCKED, otherwise the rule
    // can never fire. Only apply that default when the caller did not choose
    // a lock status explicitly.
    const lockStatus =
      dto.lockStatus ??
      (unlockRule && unlockRule.unlockType !== ContentUnlockType.NONE
        ? ContentLockStatus.LOCKED
        : ContentLockStatus.UNLOCKED);

    return this.prisma.lesson.create({
      data: {
        tenantId,
        sectionId,
        title: dto.title,
        type: dto.type,
        slug: dto.slug ?? this.slugify(dto.title),
        description: dto.description,
        videoId: dto.videoId,
        duration: dto.duration,
        orderIndex,
        isFree: dto.isFree ?? false,
        releaseAt: dto.releaseAt,
        lockStatus,
        ...(unlockRule ?? {}),
      },
    });
  }

  async listLessons(tenantId: string, sectionId: string) {
    const section = await this.prisma.section.findFirst({
      where: { id: sectionId, tenantId },
    });
    if (!section) throw new NotFoundException("Section not found");

    return this.prisma.lesson.findMany({
      where: { sectionId, tenantId },
      orderBy: { orderIndex: "asc" },
    });
  }

  async getLesson(tenantId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, tenantId },
      include: {
        section: { select: { id: true, courseId: true } },
        assignment: true,
        exam: true,
      },
    });
    if (!lesson) throw new NotFoundException("Lesson not found");
    return lesson;
  }

  async updateLesson(
    tenantId: string,
    lessonId: string,
    dto: {
      title?: string;
      description?: string;
      videoId?: string;
      duration?: number;
      orderIndex?: number;
      isFree?: boolean;
      releaseAt?: Date;
      lockStatus?: ContentLockStatus;
      unlockType?: ContentUnlockType;
      unlockTargetId?: string | null;
      assignmentPassingScore?: number | null;
      examPassingScore?: number | null;
    },
  ) {
    const lesson = await this.getLesson(tenantId, lessonId);

    this.assertLockStatus(dto.lockStatus);
    const unlockRule = await this.resolveUnlockRule(
      tenantId,
      lesson.section.courseId,
      dto,
    );

    // Same rule as createLesson: authoring a condition implies the lesson is
    // gated, unless the caller explicitly says otherwise.
    const lockStatus =
      dto.lockStatus ??
      (unlockRule && unlockRule.unlockType !== ContentUnlockType.NONE
        ? ContentLockStatus.LOCKED
        : undefined);

    return this.prisma.lesson.update({
      where: { id: lessonId },
      data: {
        title: dto.title,
        description: dto.description,
        videoId: dto.videoId,
        duration: dto.duration,
        orderIndex: dto.orderIndex,
        isFree: dto.isFree,
        releaseAt: dto.releaseAt,
        lockStatus,
        ...(unlockRule ?? {}),
      },
    });
  }

  async deleteLesson(tenantId: string, lessonId: string) {
    await this.getLesson(tenantId, lessonId);
    await this.prisma.lesson.delete({ where: { id: lessonId } });
    return { success: true };
  }

  async publishLesson(tenantId: string, lessonId: string) {
    const lesson = await this.getLesson(tenantId, lessonId);
    if (lesson.status === "PUBLISHED") return lesson;
    const updated = await this.prisma.lesson.update({
      where: { id: lessonId },
      data: { status: "PUBLISHED", publishedAt: new Date() },
    });

    // Only real content lessons announce themselves. Assignment/exam lessons
    // are published together with their assessment and would double-notify.
    if (lesson.type === LessonType.VIDEO || lesson.type === LessonType.PDF) {
      const course = await this.prisma.course.findFirst({
        where: { id: lesson.section.courseId, tenantId },
        select: { title: true },
      });
      if (course) {
        void this.notifications?.lessonPublished({
          tenantId,
          lessonId,
          lessonTitle: lesson.title,
          courseId: lesson.section.courseId,
          courseTitle: course.title,
        });
      }
    }

    return updated;
  }

  async unpublishLesson(tenantId: string, lessonId: string) {
    await this.getLesson(tenantId, lessonId);
    return this.prisma.lesson.update({
      where: { id: lessonId },
      data: { status: "DRAFT" },
    });
  }

  async reorderLessons(
    tenantId: string,
    sectionId: string,
    items: { id: string; position: number }[],
  ) {
    const lessons = await this.prisma.lesson.findMany({
      where: { sectionId, tenantId },
    });
    const lessonIds = new Set(lessons.map((l) => l.id));

    for (const item of items) {
      if (!lessonIds.has(item.id)) {
        throw new BadRequestException(
          `Lesson ${item.id} does not belong to this section`,
        );
      }
    }

    // Atomic reorder in one transaction, with the tenant context set for
    // RLS (interactive tx clients are not auto-wrapped by PrismaService).
    await this.prisma.$transaction(async (tx) => {
      await applyTenantContext(tx, tenantId);
      for (const item of items) {
        await tx.lesson.update({
          where: { id: item.id },
          data: { orderIndex: item.position },
        });
      }
    });

    return this.listLessons(tenantId, sectionId);
  }

  /**
   * Student access check: enrollment required + lock status is server-calculated.
   */
  async getStudentLesson(tenantId: string, userId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, tenantId },
      include: {
        section: { select: { courseId: true } },
        assignment: {
          select: { id: true, title: true, timerMinutes: true, status: true },
        },
        exam: {
          select: { id: true, title: true, timerMinutes: true, status: true },
        },
        // Only watchable videos reach the student (no uploads/failures).
        videos: {
          where: { status: { in: [VideoStatus.READY, VideoStatus.PUBLISHED] } },
          select: {
            id: true,
            title: true,
            provider: true,
            providerVideoId: true,
            status: true,
            duration: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!lesson) throw new NotFoundException("Lesson not found");

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        userId,
        courseId: lesson.section.courseId,
        tenantId,
        status: "ACTIVE",
      },
    });

    if (!enrollment && !lesson.isFree) {
      throw new ForbiddenException("Not enrolled in this course");
    }

    // Per-student unlock overlay (audit 2026-10-16 §6.1): a grant created by
    // the ENTER flow overrides the authored lock state for THIS student.
    const grant = await this.prisma.studentLessonUnlock.findFirst({
      where: { tenantId, userId, lessonId },
      select: { id: true },
    });
    const effectiveLockStatus = grant ? "UNLOCKED" : lesson.lockStatus;
    const isLocked = effectiveLockStatus === "LOCKED";

    // The student's own watch position, so the player can resume exactly
    // where they stopped instead of making them hunt for the minute again.
    const progress = await this.prisma.lessonProgress.findUnique({
      where: { tenantId_userId_lessonId: { tenantId, userId, lessonId } },
      select: { watchedSeconds: true, lastPosition: true, completedAt: true },
    });

    // A locked lesson is metadata-only. Video provider ids and assessment
    // briefs are content, not navigation hints; returning them made the lock
    // advisory (audit 2026-10-16 §6.2). The title and description stay so the
    // curriculum can explain which prerequisite opens the lesson.
    const content = isLocked
      ? { assignment: null, exam: null, videos: [] }
      : {
          assignment: lesson.assignment ?? null,
          exam: lesson.exam ?? null,
          videos: lesson.videos ?? [],
        };

    return {
      // The course id lets a direct lesson link (e.g. shared on WhatsApp)
      // rebuild the full curriculum without the ?course= query string.
      courseId: lesson.section.courseId,
      lesson: {
        id: lesson.id,
        title: lesson.title,
        type: lesson.type,
        description: lesson.description,
        duration: lesson.duration,
        orderIndex: lesson.orderIndex,
        status: lesson.status,
      },
      access: {
        isLocked,
        unlockType: lesson.unlockType,
        lockStatus: effectiveLockStatus,
      },
      progress: progress
        ? {
            watchedSeconds: progress.watchedSeconds,
            lastPosition: progress.lastPosition,
            completed: progress.completedAt !== null,
          }
        : null,
      ...content,
    };
  }
}
