import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { CoursesService } from "./courses.service";

describe("CoursesService.getCourseStructure", () => {
  let service: CoursesService;
  let prisma: any;

  const sections = [
    {
      id: "sec1",
      title: "S1",
      orderIndex: 0,
      lessons: [
        {
          id: "l1",
          title: "L1",
          type: "VIDEO",
          orderIndex: 0,
          duration: 600,
          lockStatus: "UNLOCKED",
          unlockType: "NONE",
        },
      ],
    },
  ];

  beforeEach(() => {
    prisma = {
      course: { findFirst: jest.fn() },
      section: { findMany: jest.fn().mockResolvedValue(sections) },
      enrollment: { findFirst: jest.fn() },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    service = new CoursesService(prisma);
  });

  it("returns full structure for an enrolled student", async () => {
    prisma.course.findFirst.mockResolvedValue({ id: "c1", title: "C1" });
    prisma.enrollment.findFirst.mockResolvedValue({ id: "e1" });

    const result = await service.getCourseStructureForStudent("t1", "c1", "u1");

    expect(result.course.id).toBe("c1");
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0].lessons[0].lockStatus).toBe("UNLOCKED");
  });

  it("rejects structure for non-enrolled students", async () => {
    prisma.course.findFirst.mockResolvedValue({ id: "c1" });
    prisma.enrollment.findFirst.mockResolvedValue(null);

    await expect(
      service.getCourseStructureForStudent("t1", "c1", "u1"),
    ).rejects.toThrow(ForbiddenException);
  });

  it("public structure 404s on unknown slug", async () => {
    prisma.course.findFirst.mockResolvedValue(null);

    await expect(
      service.getCourseStructureBySlug("t1", "nope"),
    ).rejects.toThrow(NotFoundException);
  });
});

describe("CoursesService.getPublicCatalog", () => {
  let service: CoursesService;
  let prisma: any;

  const lesson = { id: "l1", title: "L", type: "VIDEO", duration: 600, orderIndex: 0, lockStatus: "UNLOCKED", unlockType: "NONE", isFree: true };
  const section = (courseId: string) => [{ id: `s-${courseId}`, title: "S", orderIndex: 0, lessons: [lesson] }];

  beforeEach(() => {
    prisma = {
      course: { findMany: jest.fn() },
      $queryRaw: jest.fn(),
      $queryRawUnsafe: jest.fn(),
      $executeRawUnsafe: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    service = new CoursesService(prisma);
  });

  it("aggregates public courses across active tenants and computes real counts/facets", async () => {
    prisma.$queryRaw.mockResolvedValue([{ tenant_id: "t1" }, { tenant_id: "t2" }]);
    prisma.$queryRawUnsafe.mockImplementation((_sql: string, tenantId: string) => {
      const base = {
        title: "Course", slug: "course", shortDescription: null, thumbnailUrl: null,
        level: null, language: "ar", grade: "prep-1", subject: "arabic", term: null,
        price: 0, currency: "EGP", createdAt: new Date("2026-12-01T00:00:00Z"),
        teacher: { id: "teacher-" + tenantId, name: "Teacher" }, sections: section(tenantId),
      };
      return Promise.resolve(tenantId === "t1" ? [{ ...base, id: "c1" }] : [{ ...base, id: "c2", price: 100, createdAt: new Date("2026-12-02T00:00:00Z") }]);
    });

    const result = await service.getPublicCatalog();

    expect(result.total).toBe(2);
    expect(result.courses[0].id).toBe("c2"); // newest first
    expect(result.courses[0].lessonsCount).toBe(1);
    expect(result.courses[0].durationMin).toBe(10);
    expect(result.facets.subjects).toEqual([{ value: "arabic", count: 2 }]);
    expect(result.facets.prices).toEqual({ free: 1, paid: 1 });
    expect(result.facets.teachers).toHaveLength(2);
    // RLS scope is set per tenant before the raw catalog query
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(prisma.$executeRawUnsafe.mock.calls[0][1]).toBe("t1");
    expect(prisma.$executeRawUnsafe.mock.calls[1][1]).toBe("t2");
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledTimes(2);
    expect(prisma.$queryRawUnsafe.mock.calls[0][1]).toBe("t1");
    expect(prisma.$queryRawUnsafe.mock.calls[1][1]).toBe("t2");
  });

  it("returns an empty catalog when no active tenants exist", async () => {
    prisma.$queryRaw.mockResolvedValue([]);
    const result = await service.getPublicCatalog();
    expect(result.total).toBe(0);
    expect(result.courses).toEqual([]);
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });
});

describe("CoursesService.updateCourse", () => {
  let service: CoursesService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      course: {
        findFirst: jest.fn().mockResolvedValue({ id: "c1", slug: "c1", tenantId: "t1" }),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new CoursesService(prisma);
  });

  it("persists the teacher-chosen excellence threshold", async () => {
    prisma.course.update.mockResolvedValue({ id: "c1", excellenceThreshold: 90 });

    const result = await service.updateCourse("t1", "c1", {
      excellenceThreshold: 90,
    });

    expect(prisma.course.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: expect.objectContaining({ excellenceThreshold: 90 }),
    });
    expect(result.excellenceThreshold).toBe(90);
  });

  it("leaves the threshold untouched when the update omits it", async () => {
    prisma.course.update.mockResolvedValue({ id: "c1", excellenceThreshold: 85 });

    await service.updateCourse("t1", "c1", { title: "Renamed" });

    const data = prisma.course.update.mock.calls[0][0].data;
    expect(data.title).toBe("Renamed");
    // Prisma ignores undefined, so an omitted field leaves the stored value.
    expect(data.excellenceThreshold).toBeUndefined();
  });
});

describe("CoursesService.getPublicCourses search", () => {
  function build() {
    const prisma = {
      course: { findMany: jest.fn().mockResolvedValue([]) },
    } as any;
    return { prisma, service: new CoursesService(prisma) };
  }

  it("binds a hostile search string as a literal value, never as SQL", async () => {
    const { prisma, service } = build();
    const payload = "' OR 1=1; DROP TABLE courses; --";

    await service.getPublicCourses("t1", undefined, 20, payload);

    const where = prisma.course.findMany.mock.calls[0][0].where;
    expect(where.OR).toEqual([
      { title: { contains: payload, mode: "insensitive" } },
      { shortDescription: { contains: payload, mode: "insensitive" } },
    ]);
    // The search path never reaches raw SQL.
    expect(prisma.$queryRawUnsafe).toBeUndefined();
    expect(prisma.$executeRawUnsafe).toBeUndefined();
  });

  it("caps the search and drops control characters", async () => {
    const { prisma, service } = build();

    await service.getPublicCourses(
      "t1",
      undefined,
      20,
      "a".repeat(300) + "\u0000b",
    );

    const where = prisma.course.findMany.mock.calls[0][0].where;
    expect(where.OR[0].title.contains).toHaveLength(100);
    expect(where.OR[0].title.contains).not.toContain("\u0000");
  });

  it("ignores a blank search", async () => {
    const { prisma, service } = build();

    await service.getPublicCourses("t1", undefined, 20, "   ");

    const where = prisma.course.findMany.mock.calls[0][0].where;
    expect(where.OR).toBeUndefined();
  });
});
