import { Injectable, NotFoundException, ConflictException } from "@nestjs/common";
import { PrismaService } from "../tenants/prisma.service";
import { CertificateStatus } from "@prisma/client";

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
  constructor(private readonly prisma: PrismaService) {}

  async issue(input: IssueCertificateInput) {
    const course = await this.prisma.course.findFirst({
      where: { id: input.courseId, tenantId: input.tenantId },
    });
    if (!course) {
      throw new NotFoundException("Course not found");
    }

    const code = await this.generateUniqueCode();

    const certificate = await this.prisma.certificate.create({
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
        course: { select: { id: true, title: true } },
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
        course: { select: { id: true, title: true } },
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
