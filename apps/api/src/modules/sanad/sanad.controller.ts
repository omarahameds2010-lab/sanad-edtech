import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RequirePermission } from "../authorization/authorization.decorators";
import { SanadService } from "./sanad.service";
import { SanadIngestService } from "./sanad.ingest.service";
import { SanadRegistryService } from "./sanad.registry.service";
import { SanadCourseSyncService } from "./sanad.course-sync.service";
import type { SanadSourceKind } from "@prisma/client";

/**
 * SANAD evidence console API.
 *
 * Both students and teachers may read the service status, the library
 * description, and the evidence explorer; teacher-only routes (content
 * ingestion, archiving) are guarded by the course permission policy.
 */
@Controller("v1/sanad")
@UseGuards(JwtAuthGuard)
export class SanadController {
  constructor(
    private readonly sanadService: SanadService,
    private readonly ingestService: SanadIngestService,
    private readonly registry: SanadRegistryService,
    private readonly courseSync: SanadCourseSyncService,
  ) {}

  @Get("status")
  @RequirePermission({ action: "read", resourceType: "assignment" })
  async status() {
    return { data: await this.sanadService.status() };
  }

  @Get("library")
  @RequirePermission({ action: "read", resourceType: "assignment" })
  library() {
    return { data: this.sanadService.library() };
  }

  @Post("ask")
  // Evidence search is cheap for us but not free for SANAD: cap it per IP
  // (the global ceiling is 120/min) while leaving normal classroom use room.
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @RequirePermission({ action: "evaluate", resourceType: "assignment" })
  async ask(
    @Request() req,
    @Body() dto: { question: string; branch?: string; topK?: number },
  ) {
    if (!dto || typeof dto.question !== "string") {
      return {
        data: {
          passages: [],
          citedChunkIds: [],
          retrievalMs: 0,
          branch: "all",
        },
      };
    }
    return {
      data: await this.sanadService.ask(
        req.tenantId,
        { userId: req.user.sub, role: req.user.role },
        dto.question,
        dto.branch,
        dto.topK,
      ),
    };
  }

  // ------------------------------------------------------------------ ingest

  @Post("ingest")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @RequirePermission({ action: "update", resourceType: "course" })
  async ingest(
    @Request() req,
    @Body()
    dto: {
      kind: SanadSourceKind;
      title: string;
      text: string;
      branch?: string;
      courseId?: string;
      lessonId?: string;
    },
  ) {
    return {
      data: await this.ingestService.ingest({
        tenantId: req.tenantId,
        userId: req.user.sub,
        kind: dto.kind,
        title: dto.title,
        text: dto.text,
        branch: dto.branch,
        courseId: dto.courseId,
        lessonId: dto.lessonId,
      }),
    };
  }

  @Get("materials")
  @RequirePermission({ action: "read", resourceType: "assignment" })
  async materials(@Request() req) {
    return {
      data: await this.registry.listFor(
        req.tenantId,
        req.user.sub,
        req.user.role,
      ),
    };
  }

  /**
   * Import a course's published study content (lessons, assignments, exam
   * questions) into the SANAD library without manual copy/paste.
   * Re-running is idempotent: deterministic source ids overwrite in place.
   */
  @Post("courses/:courseId/sync")
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @RequirePermission({
    action: "update",
    resourceType: "course",
    resourceIdParam: "courseId",
  })
  async syncCourse(@Request() req, @Param("courseId") courseId: string) {
    return {
      data: await this.courseSync.syncCourse(
        req.tenantId,
        req.user.sub,
        courseId,
      ),
    };
  }

  @Post("materials/:id/archive")
  @RequirePermission({ action: "update", resourceType: "course" })
  async archive(@Request() req, @Param("id") id: string) {
    return { data: await this.registry.archive(req.tenantId, id) };
  }
}
