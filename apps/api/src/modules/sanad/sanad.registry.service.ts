import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../tenants/prisma.service";
import {
  SanadSourceKind,
  SanadSourceStatus,
  type SanadSource,
} from "@prisma/client";

export interface SanadMaterialView {
  id: string;
  sourceId: string;
  kind: SanadSourceKind;
  status: SanadSourceStatus;
  title: string;
  branch: string | null;
  studentId: string | null;
  submissionId: string | null;
  chunks: number;
  error: string | null;
  createdAt: Date;
}

/**
 * Read/administrative side of the SANAD registry.
 *
 * Listing follows the same visibility rule as search scope: staff see the
 * tenant's material, a student sees shared content plus their own work.
 */
@Injectable()
export class SanadRegistryService {
  constructor(private readonly prisma: PrismaService) {}

  private toView(row: SanadSource): SanadMaterialView {
    return {
      id: row.id,
      sourceId: row.sourceId,
      kind: row.kind,
      status: row.status,
      title: row.title,
      branch: row.branch,
      studentId: row.studentId,
      submissionId: row.submissionId,
      chunks: row.chunks,
      error: row.error,
      createdAt: row.createdAt,
    };
  }

  async listFor(
    tenantId: string,
    userId: string,
    role: string,
  ): Promise<{
    materials: SanadMaterialView[];
    total: number;
    totalChunks: number;
  }> {
    const staff =
      role === "TEACHER" || role === "ADMIN" || role === "SUPER_ADMIN";
    const rows = await this.prisma.sanadSource.findMany({
      where: {
        tenantId,
        status: { not: SanadSourceStatus.ARCHIVED },
        ...(staff
          ? {}
          : {
              OR: [
                { kind: { not: SanadSourceKind.STUDENT_WORK } },
                { studentId: userId },
              ],
            }),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return {
      materials: rows.map((row) => this.toView(row)),
      total: rows.length,
      totalChunks: rows.reduce((sum, row) => sum + row.chunks, 0),
    };
  }

  /**
   * Archive a material. SANAD's public API cannot delete indexed vectors, so
   * archiving removes it from every LMS search scope; the note stays honest
   * in the UI rather than claiming the text is gone from SANAD.
   */
  async archive(tenantId: string, id: string): Promise<SanadMaterialView> {
    const row = await this.prisma.sanadSource.findFirst({
      where: { id, tenantId },
    });
    if (!row) throw new NotFoundException("Material not found");
    const updated = await this.prisma.sanadSource.update({
      where: { id },
      data: { status: SanadSourceStatus.ARCHIVED },
    });
    return this.toView(updated);
  }
}
