import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  AssignmentStatus,
  CourseStatus,
  ExamStatus,
  LessonStatus,
  SanadSourceKind,
  SanadSourceStatus,
} from "@prisma/client";
import { PrismaService } from "../tenants/prisma.service";
import { SanadIngestService } from "./sanad.ingest.service";

export interface CourseSyncMaterialView {
  title: string;
  kind: SanadSourceKind;
  status: SanadSourceStatus;
  chunks: number;
}

export interface CourseSyncResult {
  courseId: string;
  courseTitle: string;
  ingested: number;
  failed: number;
  skipped: number;
  chunks: number;
  materials: CourseSyncMaterialView[];
}

interface SyncCandidate {
  kind: SanadSourceKind;
  title: string;
  text: string;
  lessonId: string;
  sourceId: string;
}

/**
 * Course-material sync: reads what is already saved in the LMS and indexes the
 * published study content into SANAD, so a teacher does not have to paste
 * every lesson by hand.
 *
 * Honest scope:
 * - only a PUBLISHED course, and only PUBLISHED lessons/assignments/exams;
 * - text that exists in the database (titles, descriptions, instructions,
 *   exam questions and their options), never a fake PDF/OCR extraction;
 * - exam answer keys and explanations are never sent to the shared library;
 * - the course's resources (PDF links) carry no text, so they are not claimed
 *   as searchable content.
 *
 * Source ids are deterministic per content row
 * (`lms_<tenantId>_<kind>_<rowId>`), so re-running the sync overwrites the
 * same SANAD source instead of creating duplicates.
 */
@Injectable()
export class SanadCourseSyncService {
  private readonly logger = new Logger(SanadCourseSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ingest: SanadIngestService,
  ) {}

  private sourceId(tenantId: string, kind: SanadSourceKind, rowId: string) {
    return `lms_${tenantId}_${kind.toLowerCase()}_${rowId}`;
  }

  private optionLines(options: unknown): string[] {
    if (!Array.isArray(options)) return [];
    return options.flatMap((option) => {
      if (!option || typeof option !== "object") return [];
      const text = (option as { text?: unknown }).text;
      return typeof text === "string" && text.trim()
        ? [`- ${text.trim()}`]
        : [];
    });
  }

  private lessonText(
    courseTitle: string,
    sectionTitle: string,
    lesson: {
      title: string;
      description: string | null;
      videos: Array<{ title: string; description: string | null }>;
    },
  ): string {
    return [
      `الكورس: ${courseTitle}`,
      `القسم: ${sectionTitle}`,
      `الدرس: ${lesson.title}`,
      lesson.description?.trim() ?? "",
      ...lesson.videos.map((video) => {
        const parts = [video.title.trim(), video.description?.trim() ?? ""]
          .filter(Boolean)
          .join(" — ");
        return parts ? `فيديو: ${parts}` : "";
      }),
    ]
      .filter(Boolean)
      .join("\n");
  }

  private assignmentText(
    courseTitle: string,
    sectionTitle: string,
    lessonTitle: string,
    assignment: {
      title: string;
      description: string | null;
      instructions: string | null;
    },
  ): string {
    return [
      `الكورس: ${courseTitle}`,
      `القسم: ${sectionTitle}`,
      `الدرس: ${lessonTitle}`,
      `الواجب: ${assignment.title}`,
      assignment.description?.trim() ?? "",
      assignment.instructions?.trim() ?? "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  private examText(
    courseTitle: string,
    sectionTitle: string,
    lessonTitle: string,
    exam: {
      title: string;
      description: string | null;
      instructions: string | null;
      questions: Array<{ text: string; options: unknown }>;
    },
  ): string {
    const lines = [
      `الكورس: ${courseTitle}`,
      `القسم: ${sectionTitle}`,
      `الدرس: ${lessonTitle}`,
      `الاختبار: ${exam.title}`,
      exam.description?.trim() ?? "",
      exam.instructions?.trim() ?? "",
    ].filter(Boolean);

    if (exam.questions.length) {
      lines.push("الأسئلة:");
      exam.questions.forEach((question, index) => {
        const options = this.optionLines(question.options);
        lines.push(
          [`${index + 1}. ${question.text.trim()}`, ...options].join("\n"),
        );
      });
    }
    return lines.join("\n\n");
  }

  private async ingestCandidate(
    tenantId: string,
    userId: string,
    courseId: string,
    candidate: SyncCandidate,
    result: CourseSyncResult,
  ): Promise<void> {
    try {
      const row = await this.ingest.ingest({
        tenantId,
        userId,
        kind: candidate.kind,
        title: candidate.title,
        text: candidate.text,
        courseId,
        lessonId: candidate.lessonId,
        sourceId: candidate.sourceId,
      });
      result.ingested += 1;
      result.chunks += row.chunks;
      result.materials.push({
        title: row.title,
        kind: row.kind,
        status: row.status,
        chunks: row.chunks,
      });
    } catch (e) {
      // One oversized/failed material must not abort the rest of the course.
      // `ingest()` already recorded the row as FAILED with its own reason.
      result.failed += 1;
      this.logger.warn(
        `Course sync skipped ${candidate.sourceId}: ${
          e instanceof Error ? e.message : "unknown error"
        }`,
      );
    }
  }

  async syncCourse(
    tenantId: string,
    userId: string,
    courseId: string,
  ): Promise<CourseSyncResult> {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
      include: {
        sections: {
          orderBy: { orderIndex: "asc" },
          include: {
            lessons: {
              where: { status: LessonStatus.PUBLISHED },
              orderBy: { orderIndex: "asc" },
              include: {
                videos: { select: { title: true, description: true } },
                assignment: true,
                exam: {
                  include: { questions: { orderBy: { position: "asc" } } },
                },
              },
            },
          },
        },
      },
    });

    if (!course) throw new NotFoundException("Course not found");
    if (course.status !== CourseStatus.PUBLISHED) {
      throw new BadRequestException(
        "Publish the course before importing its material into SANAD",
      );
    }

    const result: CourseSyncResult = {
      courseId: course.id,
      courseTitle: course.title,
      ingested: 0,
      failed: 0,
      skipped: 0,
      chunks: 0,
      materials: [],
    };

    for (const section of course.sections) {
      for (const lesson of section.lessons) {
        await this.ingestCandidate(
          tenantId,
          userId,
          course.id,
          {
            kind: SanadSourceKind.LESSON,
            title: lesson.title,
            text: this.lessonText(course.title, section.title, lesson),
            lessonId: lesson.id,
            sourceId: this.sourceId(
              tenantId,
              SanadSourceKind.LESSON,
              lesson.id,
            ),
          },
          result,
        );

        if (lesson.assignment) {
          if (lesson.assignment.status !== AssignmentStatus.PUBLISHED) {
            result.skipped += 1;
          } else {
            await this.ingestCandidate(
              tenantId,
              userId,
              course.id,
              {
                kind: SanadSourceKind.ASSIGNMENT,
                title: lesson.assignment.title,
                text: this.assignmentText(
                  course.title,
                  section.title,
                  lesson.title,
                  lesson.assignment,
                ),
                lessonId: lesson.id,
                sourceId: this.sourceId(
                  tenantId,
                  SanadSourceKind.ASSIGNMENT,
                  lesson.assignment.id,
                ),
              },
              result,
            );
          }
        }

        if (lesson.exam) {
          if (lesson.exam.status !== ExamStatus.PUBLISHED) {
            result.skipped += 1;
          } else {
            await this.ingestCandidate(
              tenantId,
              userId,
              course.id,
              {
                kind: SanadSourceKind.EXAM,
                title: lesson.exam.title,
                text: this.examText(
                  course.title,
                  section.title,
                  lesson.title,
                  lesson.exam,
                ),
                lessonId: lesson.id,
                sourceId: this.sourceId(
                  tenantId,
                  SanadSourceKind.EXAM,
                  lesson.exam.id,
                ),
              },
              result,
            );
          }
        }
      }
    }

    return result;
  }
}
