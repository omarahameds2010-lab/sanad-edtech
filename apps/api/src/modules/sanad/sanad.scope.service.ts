import { Injectable } from "@nestjs/common";
import { PrismaService } from "../tenants/prisma.service";
import { SanadSourceKind, SanadSourceStatus } from "@prisma/client";
import { resolveBranchSources } from "./sanad.scope";

export interface SanadRequester {
  userId: string;
  role: string;
}

/**
 * Server-side SANAD scope resolution.
 *
 * Two layers, never merged on the client:
 * 1. The static Arabic library (`sanad.scope.ts`) for the public knowledge banks.
 * 2. The LMS registry (`sanad_sources`), which lists only what THIS deployment
 *    ingested. Rows are tenant-scoped by PostgreSQL RLS and additionally
 *    filtered here: a student may only search shared teacher content and their
 *    OWN graded work, never another student's.
 */
@Injectable()
export class SanadScopeService {
  /** Pseudo-branch selecting only material ingested through the LMS. */
  static readonly LMS_BRANCH = "lms";

  constructor(private readonly prisma: PrismaService) {}

  private isStaff(role: string): boolean {
    return role === "TEACHER" || role === "ADMIN" || role === "SUPER_ADMIN";
  }

  /** Source ids of the tenant's ingested material visible to this caller. */
  async resolveLmsSources(
    tenantId: string,
    requester: SanadRequester,
  ): Promise<string[]> {
    const rows = await this.prisma.sanadSource.findMany({
      where: {
        tenantId,
        status: { not: SanadSourceStatus.ARCHIVED },
        ...(this.isStaff(requester.role)
          ? {}
          : {
              OR: [
                { kind: { not: SanadSourceKind.STUDENT_WORK } },
                { studentId: requester.userId },
              ],
            }),
      },
      select: { sourceId: true },
    });
    return rows.map((row) => row.sourceId);
  }

  /**
   * Resolve a UI branch to explicit SANAD source ids.
   * - "all"  → the static library plus the LMS material the caller may read.
   * - "lms"  → only the LMS material the caller may read.
   * - named  → the static library branch (LMS material is not mixed in, so a
   *            branch button always means exactly what it says).
   * - unknown/empty content → [] (never "search everything by accident").
   */
  async resolve(
    tenantId: string,
    branch: string | undefined,
    requester: SanadRequester,
  ): Promise<string[]> {
    const id = branch?.trim() || "all";

    if (id === SanadScopeService.LMS_BRANCH) {
      return this.resolveLmsSources(tenantId, requester);
    }

    const staticSources = resolveBranchSources(id);
    if (!staticSources.length) return [];
    if (id !== "all") return staticSources;

    const lmsSources = await this.resolveLmsSources(tenantId, requester);
    return [...new Set([...staticSources, ...lmsSources])];
  }
}
