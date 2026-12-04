import { ConflictException, NotFoundException } from "@nestjs/common";
import {
  CertificatesService,
  IssueCertificateInput,
} from "./certificates.service";
import { CertificateStatus } from "@prisma/client";

function build(overrides: {
  courseFindFirst?: jest.Mock;
  certificateFindFirst?: jest.Mock;
  certificateCreate?: jest.Mock;
  certificateFindMany?: jest.Mock;
  certificateUpdate?: jest.Mock;
} = {}) {
  const prisma = {
    course: {
      findFirst:
        overrides.courseFindFirst ??
        jest.fn().mockResolvedValue({ id: "course-1", tenantId: "tenant-1" }),
    },
    certificate: {
      findFirst:
        overrides.certificateFindFirst ??
        jest.fn().mockResolvedValue(null),
      create:
        overrides.certificateCreate ??
        jest.fn().mockImplementation(({ data }) => ({
          id: "cert-1",
          ...data,
        })),
      findMany:
        overrides.certificateFindMany ?? jest.fn().mockResolvedValue([]),
      update:
        overrides.certificateUpdate ??
        jest.fn().mockImplementation(({ where, data }) => ({
          id: where.id,
          ...data,
        })),
    },
  } as any;

  return { prisma, service: new CertificatesService(prisma) };
}

describe("CertificatesService", () => {
  it("issues a certificate with a SANAD- prefixed unique code in the tenant scope", async () => {
    const { service, prisma } = build();
    prisma.certificate.findFirst.mockResolvedValueOnce(null);

    const input: IssueCertificateInput = {
      tenantId: "tenant-1",
      courseId: "course-1",
      studentUserId: "user-1",
      studentName: "Omar",
      subject: "arabic",
      performanceLevel: "gold",
      courseLevel: "2",
      createdById: "teacher-1",
    };

    const certificate = await service.issue(input);

    expect(prisma.course.findFirst).toHaveBeenCalledWith({
      where: { id: "course-1", tenantId: "tenant-1" },
    });
    expect(prisma.certificate.findFirst).toHaveBeenCalledWith({
      where: { code: expect.stringMatching(/^SANAD-[A-Z0-9]{6}$/) },
    });
    expect(prisma.certificate.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: "tenant-1",
        code: expect.any(String),
        courseId: "course-1",
        studentUserId: "user-1",
        studentName: "Omar",
        subject: "arabic",
        performanceLevel: "gold",
        courseLevel: "2",
        status: CertificateStatus.ISSUED,
      }),
    });
    expect(certificate).toBeDefined();
  });

  it("throws NotFound when the course is missing in the tenant scope", async () => {
    const { service, prisma } = build();
    prisma.course.findFirst.mockResolvedValue(null);

    await expect(
      service.issue({
        tenantId: "tenant-1",
        courseId: "missing-course",
        studentName: "Omar",
        subject: "arabic",
        performanceLevel: "gold",
        courseLevel: "1",
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it("returns not found for an unknown code", async () => {
    const { service, prisma } = build();
    prisma.certificate.findFirst.mockResolvedValue(null);

    const result = await service.verify("tenant-1", "SANAD-UNKNOWN");

    expect(prisma.certificate.findFirst).toHaveBeenCalledWith({
      where: { code: "SANAD-UNKNOWN", tenantId: "tenant-1" },
    });
    expect(result.found).toBe(false);
  });

  it("verifies an issued certificate as valid", async () => {
    const { service, prisma } = build();
    prisma.certificate.findFirst.mockResolvedValue({
      id: "cert-1",
      tenantId: "tenant-1",
      code: "SANAD-ABC123",
      courseId: "course-1",
      studentUserId: "user-1",
      studentName: "Omar",
      subject: "arabic",
      performanceLevel: "gold",
      courseLevel: "2",
      status: CertificateStatus.ISSUED,
      issuedAt: new Date("2026-12-03T10:00:00.000Z"),
      revokedAt: null,
    });

    const result = await service.verify("tenant-1", "SANAD-ABC123");

    expect(result).toEqual(
      expect.objectContaining({
        found: true,
        status: "ISSUED",
        valid: true,
      }),
    );
  });

  it("marks a revoked certificate as not valid", async () => {
    const { service, prisma } = build();
    prisma.certificate.findFirst.mockResolvedValue({
      id: "cert-1",
      tenantId: "tenant-1",
      code: "SANAD-ABC123",
      courseId: "course-1",
      studentUserId: "user-1",
      studentName: "Omar",
      subject: "arabic",
      performanceLevel: "gold",
      courseLevel: "2",
      status: CertificateStatus.REVOKED,
      issuedAt: new Date("2026-12-03T10:00:00.000Z"),
      revokedAt: new Date("2026-12-04T10:00:00.000Z"),
    });

    const result = await service.verify("tenant-1", "SANAD-ABC123");

    expect(result).toEqual(
      expect.objectContaining({
        found: true,
        status: "REVOKED",
        valid: false,
      }),
    );
  });

  it("lists tenant certificates newest-first and optionally filters by course", async () => {
    const rows = [
      { id: "cert-2", tenantId: "tenant-1", courseId: "course-2" },
      { id: "cert-1", tenantId: "tenant-1", courseId: "course-1" },
    ];
    const { service, prisma } = build({
      certificateFindMany: jest.fn().mockResolvedValue(rows),
    });

    const all = await service.list("tenant-1");
    expect(all).toEqual(rows);
    expect(prisma.certificate.findMany).toHaveBeenCalledWith({
      where: { tenantId: "tenant-1" },
      include: {
        course: { select: { id: true, title: true } },
        tenant: { select: { name: true } },
      },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });

    await service.list("tenant-1", "course-1");
    expect(prisma.certificate.findMany).toHaveBeenLastCalledWith({
      where: { tenantId: "tenant-1", courseId: "course-1" },
      include: {
        course: { select: { id: true, title: true } },
        tenant: { select: { name: true } },
      },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });
  });

  it("lists only the signed-in student's linked certificates", async () => {
    const { service, prisma } = build();

    await service.listForStudent("tenant-1", "user-1");

    expect(prisma.certificate.findMany).toHaveBeenCalledWith({
      where: { tenantId: "tenant-1", studentUserId: "user-1" },
      include: {
        course: { select: { id: true, title: true } },
        tenant: { select: { name: true } },
      },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });
  });

  it("revokes an issued certificate and stamps revokedAt", async () => {
    const { service, prisma } = build();
    prisma.certificate.findFirst.mockResolvedValue({
      id: "cert-1",
      tenantId: "tenant-1",
      status: CertificateStatus.ISSUED,
    });

    const revoked = await service.revoke("tenant-1", "cert-1");

    expect(prisma.certificate.update).toHaveBeenCalledWith({
      where: { id: "cert-1" },
      data: {
        status: CertificateStatus.REVOKED,
        revokedAt: expect.any(Date),
      },
    });
    expect(revoked.status).toBe(CertificateStatus.REVOKED);
  });

  it("treats revoking an already-revoked certificate as idempotent", async () => {
    const existing = {
      id: "cert-1",
      tenantId: "tenant-1",
      status: CertificateStatus.REVOKED,
      revokedAt: new Date("2026-12-04T10:00:00.000Z"),
    };
    const { service, prisma } = build({
      certificateFindFirst: jest.fn().mockResolvedValue(existing),
    });

    const result = await service.revoke("tenant-1", "cert-1");

    expect(result).toBe(existing);
    expect(prisma.certificate.update).not.toHaveBeenCalled();
  });

  it("throws NotFound when revoking a certificate outside the tenant scope", async () => {
    const { service, prisma } = build();
    prisma.certificate.findFirst.mockResolvedValue(null);

    await expect(service.revoke("tenant-1", "missing")).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.certificate.update).not.toHaveBeenCalled();
  });
});
