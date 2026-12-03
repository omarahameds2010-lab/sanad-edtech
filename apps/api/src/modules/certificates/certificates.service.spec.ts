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
});
