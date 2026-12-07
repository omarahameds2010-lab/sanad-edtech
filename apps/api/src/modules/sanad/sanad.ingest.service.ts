import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../tenants/prisma.service";
import { runWithTenantId } from "../../common/prisma/tenant-context";
import {
  SanadSourceKind,
  SanadSourceStatus,
  type SanadSource,
} from "@prisma/client";
import { SanadClient, SanadError } from "./sanad.client";

export interface IngestInput {
  tenantId: string;
  userId: string;
  kind: SanadSourceKind;
  title: string;
  text: string;
  branch?: string;
  courseId?: string;
  lessonId?: string;
  studentId?: string;
  submissionId?: string;
  /**
   * Deterministic SANAD source id. Course sync uses
   * `lms_<tenantId>_<kind>_<contentRowId>` so re-syncing a course overwrites
   * the same vector instead of creating a duplicate registry row. Manual
   * ingest omits it and keeps the registry-row-id format.
   */
  sourceId?: string;
}

/**
 * Writes content into the SANAD retrieval index and records it in the LMS
 * registry.
 *
 * SANAD is an independent service: it stores the vectors, the LMS stores the
 * directory. The source_id is deterministic per registry row
 * (`lms_<tenantId>_<kind>_<rowId>`) so re-ingesting the same work overwrites in
 * SANAD instead of duplicating it.
 */
@Injectable()
export class SanadIngestService {
  static readonly MAX_TEXT = 200_000;
  private readonly logger = new Logger(SanadIngestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: SanadClient,
  ) {}

  private buildSourceId(
    tenantId: string,
    kind: SanadSourceKind,
    id: string,
  ): string {
    return `lms_${tenantId}_${kind.toLowerCase()}_${id}`;
  }

  async ingest(input: IngestInput): Promise<SanadSource> {
    const title = input.title?.trim();
    const text = input.text?.trim();
    if (!title) throw new BadRequestException("title must not be empty");
    if (!text) throw new BadRequestException("text must not be empty");
    if (text.length > SanadIngestService.MAX_TEXT) {
      throw new BadRequestException(
        `text exceeds ${SanadIngestService.MAX_TEXT} characters`,
      );
    }
    if (input.kind === SanadSourceKind.STUDENT_WORK && !input.studentId) {
      throw new BadRequestException("studentId is required for STUDENT_WORK");
    }

    // A graded submission is re-ingested on every re-grade: reuse its row so
    // SANAD overwrites the same source_id rather than growing duplicates.
    // Course sync passes a deterministic sourceId for the same reason.
    const existing = input.submissionId
      ? await this.prisma.sanadSource.findFirst({
          where: { tenantId: input.tenantId, submissionId: input.submissionId },
        })
      : input.sourceId
        ? await this.prisma.sanadSource.findFirst({
            where: { tenantId: input.tenantId, sourceId: input.sourceId },
          })
        : null;

    const id = existing?.id ?? randomUUID();
    const sourceId =
      existing?.sourceId ??
      input.sourceId ??
      this.buildSourceId(input.tenantId, input.kind, id);

    const data = {
      title,
      branch: input.branch ?? null,
      courseId: input.courseId ?? null,
      lessonId: input.lessonId ?? null,
      studentId: input.studentId ?? null,
      submissionId: input.submissionId ?? null,
      status: SanadSourceStatus.PENDING,
      error: null,
    };

    const row = existing
      ? await this.prisma.sanadSource.update({ where: { id }, data })
      : await this.prisma.sanadSource.create({
          data: {
            id,
            tenantId: input.tenantId,
            sourceId,
            kind: input.kind,
            createdBy: input.userId,
            ...data,
          },
        });

    try {
      const result = await this.client.ingestMaterial(
        sourceId,
        text,
        {
          tenantId: input.tenantId,
          kind: input.kind.toLowerCase(),
          title,
          ...(input.branch ? { branch: input.branch } : {}),
          ...(input.studentId ? { studentId: input.studentId } : {}),
        },
        "hierarchical",
      );
      return await this.prisma.sanadSource.update({
        where: { id },
        data: { status: SanadSourceStatus.INGESTED, chunks: result.n_chunks },
      });
    } catch (e) {
      const detail =
        e instanceof SanadError
          ? `SANAD ${e.status}: ${e.detail}`
          : e instanceof Error
            ? e.message
            : "unknown error";
      await this.prisma.sanadSource
        .update({
          where: { id },
          data: {
            status: SanadSourceStatus.FAILED,
            error: detail.slice(0, 500),
          },
        })
        .catch(() => null);
      this.logger.warn(`SANAD ingest failed for ${sourceId}: ${detail}`);
      if (e instanceof SanadError && e.status === 422) {
        throw new BadRequestException("SANAD rejected the content");
      }
      throw new ServiceUnavailableException(
        "SANAD ingestion is temporarily unavailable",
      );
    }
  }

  /**
   * Best-effort background ingestion of graded student work.
   *
   * Grading must never wait on (or fail because of) the AI service, so the
   * caller does not await this. The tenant context is re-entered explicitly:
   * the request scope is gone by the time the promise continues, and Prisma's
   * RLS injection needs it for the registry writes.
   */
  ingestStudentWorkInBackground(input: IngestInput): void {
    void runWithTenantId(input.tenantId, async () => {
      try {
        await this.ingest({ ...input, kind: SanadSourceKind.STUDENT_WORK });
      } catch (e) {
        this.logger.warn(
          `Student work was not ingested into SANAD (submission ${input.submissionId ?? "?"}): ${
            e instanceof Error ? e.message : "unknown error"
          }`,
        );
      }
    });
  }
}
