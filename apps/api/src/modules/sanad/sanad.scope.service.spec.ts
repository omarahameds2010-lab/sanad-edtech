import { SanadSourceKind, SanadSourceStatus } from "@prisma/client";
import { PrismaService } from "../tenants/prisma.service";
import { ALL_ARABIC_SOURCES, ARABIC_BRANCH_SOURCES } from "./sanad.scope";
import { SanadScopeService } from "./sanad.scope.service";

const TEACHER = { userId: "t1", role: "TEACHER" };
const STUDENT = { userId: "s1", role: "STUDENT" };

function makePrisma(rows: Array<{ sourceId: string }>) {
  return {
    sanadSource: { findMany: jest.fn().mockResolvedValue(rows) },
  } as unknown as PrismaService;
}

describe("SanadScopeService", () => {
  it("resolves a named branch to the static Arabic library only", async () => {
    const prisma = makePrisma([]);
    const service = new SanadScopeService(prisma);

    const ids = await service.resolve("tenant-1", "nahw", TEACHER);

    expect(ids).toEqual(ARABIC_BRANCH_SOURCES.nahw);
    expect((prisma.sanadSource.findMany as jest.Mock).mock.calls.length).toBe(
      0,
    );
  });

  it("merges the tenant's LMS material into 'all' without duplicates", async () => {
    const prisma = makePrisma([{ sourceId: "lms_a" }, { sourceId: "lms_b" }]);
    const service = new SanadScopeService(prisma);

    const ids = await service.resolve("tenant-1", "all", TEACHER);

    expect(ids).toHaveLength(ALL_ARABIC_SOURCES.length + 2);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("lms_a");
  });

  it("returns only LMS material for the 'lms' branch", async () => {
    const prisma = makePrisma([{ sourceId: "lms_a" }]);
    const service = new SanadScopeService(prisma);

    expect(await service.resolve("tenant-1", "lms", TEACHER)).toEqual([
      "lms_a",
    ]);
  });

  it("returns nothing for an unknown branch (never searches everything)", async () => {
    const service = new SanadScopeService(makePrisma([{ sourceId: "lms_a" }]));

    expect(await service.resolve("tenant-1", "nope", TEACHER)).toEqual([]);
  });

  it("scopes staff to the whole tenant registry and excludes archived", async () => {
    const prisma = makePrisma([]);
    const service = new SanadScopeService(prisma);

    await service.resolveLmsSources("tenant-1", TEACHER);

    const where = (prisma.sanadSource.findMany as jest.Mock).mock.calls[0][0]
      .where;
    expect(where.tenantId).toBe("tenant-1");
    expect(where.status).toEqual({ not: SanadSourceStatus.ARCHIVED });
    expect(where.OR).toBeUndefined();
  });

  it("lets a student see shared content and only their own work", async () => {
    const prisma = makePrisma([]);
    const service = new SanadScopeService(prisma);

    await service.resolveLmsSources("tenant-1", STUDENT);

    const where = (prisma.sanadSource.findMany as jest.Mock).mock.calls[0][0]
      .where;
    expect(where.OR).toEqual([
      { kind: { not: SanadSourceKind.STUDENT_WORK } },
      { studentId: "s1" },
    ]);
  });
});
