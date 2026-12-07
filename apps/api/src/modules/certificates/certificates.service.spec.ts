import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import {
  CertificatesService,
  IssueCertificateInput,
  deriveCertificateSubject,
  deriveCourseLevel,
  derivePerformanceLevel,
} from "./certificates.service";
import { CertificateStatus } from "@prisma/client";

function build(
  overrides: {
    courseFindFirst?: jest.Mock;
    userFindFirst?: jest.Mock;
    certificateFindFirst?: jest.Mock;
    certificateCreate?: jest.Mock;
    certificateFindMany?: jest.Mock;
    certificateUpdate?: jest.Mock;
  } = {},
) {
  const prisma = {
    course: {
      findFirst:
        overrides.courseFindFirst ??
        jest.fn().mockResolvedValue({ id: "course-1", tenantId: "tenant-1" }),
    },
    user: {
      findFirst:
        overrides.userFindFirst ??
        jest.fn().mockResolvedValue({ id: "user-1" }),
    },
    certificate: {
      findFirst:
        overrides.certificateFindFirst ?? jest.fn().mockResolvedValue(null),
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
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { id: "user-1", tenantId: "tenant-1" },
      select: { id: true },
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

  it("rejects a student that belongs to another tenant", async () => {
    const { service, prisma } = build();
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      service.issue({
        tenantId: "tenant-1",
        courseId: "course-1",
        studentUserId: "foreign-student",
        studentName: "Omar",
        subject: "arabic",
        performanceLevel: "gold",
        courseLevel: "1",
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.certificate.create).not.toHaveBeenCalled();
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
        course: {
          select: {
            id: true,
            title: true,
            teacher: { select: { name: true } },
          },
        },
        tenant: { select: { name: true } },
      },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });

    await service.list("tenant-1", "course-1");
    expect(prisma.certificate.findMany).toHaveBeenLastCalledWith({
      where: { tenantId: "tenant-1", courseId: "course-1" },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            teacher: { select: { name: true } },
          },
        },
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
        course: {
          select: {
            id: true,
            title: true,
            teacher: { select: { name: true } },
          },
        },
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

describe("CertificatesService completion helpers", () => {
  it("maps a course subject to a certificate subject", () => {
    expect(deriveCertificateSubject("arabic")).toBe("arabic");
    expect(deriveCertificateSubject(" MATH ")).toBe("math");
    expect(deriveCertificateSubject("history")).toBe("arabic");
    expect(deriveCertificateSubject(null)).toBe("arabic");
  });

  it("derives the course level from the level or the grade", () => {
    expect(deriveCourseLevel("2", null)).toBe("2");
    expect(deriveCourseLevel("x", null)).toBe("X");
    expect(deriveCourseLevel("secondary", "تانية بكالوريا")).toBe("2");
    expect(deriveCourseLevel(null, "الثالث الإعدادي")).toBe("3");
    expect(deriveCourseLevel(null, "أولى ثانوي")).toBe("1");
    expect(deriveCourseLevel(null, null)).toBe("1");
  });

  it("turns the average score into a performance level", () => {
    expect(derivePerformanceLevel(null)).toBe("gold");
    expect(derivePerformanceLevel(95)).toBe("diamond");
    expect(derivePerformanceLevel(84)).toBe("platinum");
    expect(derivePerformanceLevel(72)).toBe("gold");
    expect(derivePerformanceLevel(61)).toBe("silver");
    expect(derivePerformanceLevel(20)).toBe("bronze");
  });
});

describe("CertificatesService.maybeIssueCourseCompletion", () => {
  function buildCompletion(
    overrides: {
      course?: any;
      enrollment?: any;
      existing?: any;
      lessons?: any[];
      exams?: any[];
      assignments?: any[];
      progress?: any[];
      attempts?: any[];
      submissions?: any[];
      student?: any;
    } = {},
  ) {
    const courses = {
      findFirst: jest.fn().mockResolvedValue(
        overrides.course ?? {
          id: "course-1",
          title: "العربية",
          status: "PUBLISHED",
          subject: "arabic",
          level: "secondary",
          grade: "تانية بكالوريا",
        },
      ),
    };
    const prisma = {
      course: courses,
      enrollment: {
        findFirst: jest
          .fn()
          .mockResolvedValue(
            overrides.enrollment === undefined
              ? { id: "enr-1" }
              : overrides.enrollment,
          ),
      },
      certificate: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(overrides.existing ?? null)
          .mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => ({
          id: "cert-1",
          ...data,
        })),
      },
      lesson: {
        findMany: jest.fn().mockResolvedValue(
          overrides.lessons ?? [
            { id: "lesson-1", type: "VIDEO" },
            { id: "lesson-2", type: "VIDEO" },
          ],
        ),
      },
      exam: {
        findMany: jest
          .fn()
          .mockResolvedValue(overrides.exams ?? [{ id: "exam-1" }]),
      },
      assignment: {
        findMany: jest
          .fn()
          .mockResolvedValue(overrides.assignments ?? [{ id: "assignment-1" }]),
      },
      lessonProgress: {
        findMany: jest
          .fn()
          .mockResolvedValue(
            overrides.progress ?? [
              { lessonId: "lesson-1" },
              { lessonId: "lesson-2" },
            ],
          ),
      },
      examAttempt: {
        findMany: jest
          .fn()
          .mockResolvedValue(
            overrides.attempts ?? [
              { examId: "exam-1", score: 80, passed: true },
            ],
          ),
      },
      assignmentSubmission: {
        findMany: jest
          .fn()
          .mockResolvedValue(
            overrides.submissions ?? [
              { assignmentId: "assignment-1", score: 90, status: "GRADED" },
            ],
          ),
      },
      user: {
        findFirst: jest
          .fn()
          .mockResolvedValue(
            overrides.student === undefined
              ? { name: "طالب الديمو" }
              : overrides.student,
          ),
      },
    } as any;
    const notifications = { certificateIssued: jest.fn() };
    return {
      prisma,
      notifications,
      service: new CertificatesService(prisma, notifications as any),
    };
  }

  it("issues a completion certificate when every unit is finished", async () => {
    const { service, prisma, notifications } = buildCompletion();

    const certificate = await service.maybeIssueCourseCompletion({
      tenantId: "t1",
      userId: "s1",
      courseId: "course-1",
    });

    expect(certificate).not.toBeNull();
    expect(prisma.certificate.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: "t1",
        courseId: "course-1",
        studentUserId: "s1",
        studentName: "طالب الديمو",
        subject: "arabic",
        courseLevel: "2",
        // average of 80 and 90 = 85 → platinum
        performanceLevel: "platinum",
        status: CertificateStatus.ISSUED,
      }),
    });
    expect(notifications.certificateIssued).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "t1",
        studentId: "s1",
        courseTitle: "العربية",
      }),
    );
  });

  it("waits for the remaining video lesson", async () => {
    const { service, prisma } = buildCompletion({
      progress: [{ lessonId: "lesson-1" }],
    });

    const certificate = await service.maybeIssueCourseCompletion({
      tenantId: "t1",
      userId: "s1",
      courseId: "course-1",
    });

    expect(certificate).toBeNull();
    expect(prisma.certificate.create).not.toHaveBeenCalled();
  });

  it("waits for a passed exam", async () => {
    const { service, prisma } = buildCompletion({
      attempts: [{ examId: "exam-1", score: 40, passed: false }],
    });

    const certificate = await service.maybeIssueCourseCompletion({
      tenantId: "t1",
      userId: "s1",
      courseId: "course-1",
    });

    expect(certificate).toBeNull();
    expect(prisma.certificate.create).not.toHaveBeenCalled();
  });

  it("is idempotent: an existing issued certificate stops the work early", async () => {
    const { service, prisma } = buildCompletion({ existing: { id: "cert-1" } });

    const certificate = await service.maybeIssueCourseCompletion({
      tenantId: "t1",
      userId: "s1",
      courseId: "course-1",
    });

    expect(certificate).toBeNull();
    expect(prisma.lesson.findMany).not.toHaveBeenCalled();
    expect(prisma.certificate.create).not.toHaveBeenCalled();
  });

  it("does nothing for a student who is not enrolled", async () => {
    const { service, prisma } = buildCompletion({ enrollment: null });

    const certificate = await service.maybeIssueCourseCompletion({
      tenantId: "t1",
      userId: "s1",
      courseId: "course-1",
    });

    expect(certificate).toBeNull();
    expect(prisma.certificate.create).not.toHaveBeenCalled();
  });

  it("never throws: a database failure only logs", async () => {
    const { service, prisma } = buildCompletion();
    prisma.lesson.findMany.mockRejectedValue(new Error("db down"));

    await expect(
      service.maybeIssueCourseCompletion({
        tenantId: "t1",
        userId: "s1",
        courseId: "course-1",
      }),
    ).resolves.toBeNull();
  });

  it("resolves the course of an exam before checking completion", async () => {
    const { service, prisma } = buildCompletion();
    prisma.exam.findFirst = jest.fn().mockResolvedValue({
      lesson: { section: { courseId: "course-1" } },
    });

    await service.maybeIssueForExam("t1", "s1", "exam-1");

    expect(prisma.exam.findFirst).toHaveBeenCalledWith({
      where: { id: "exam-1", tenantId: "t1" },
      select: {
        lesson: { select: { section: { select: { courseId: true } } } },
      },
    });
    expect(prisma.certificate.create).toHaveBeenCalled();
  });
});
