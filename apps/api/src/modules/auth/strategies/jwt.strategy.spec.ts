import { UnauthorizedException } from "@nestjs/common";
import { JwtStrategy } from "./jwt.strategy";

describe("JwtStrategy", () => {
  const payload = { sub: "user-1", tenantId: "tenant-1", role: "STUDENT" };
  const req = (tenantId?: string) => ({ tenantId }) as any;

  function makeStrategy(rows: unknown[] = []) {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue(rows),
    };
    const strategy = new JwtStrategy(
      { get: () => "test-secret" } as any,
      prisma as any,
    );
    return { strategy, prisma };
  }

  it("exposes sub so controllers can use req.user.sub", async () => {
    const { strategy } = makeStrategy([
      {
        id: "tenant-1",
        slug: "sanad-demo",
        name: "Sanad",
        status: "ACTIVE",
      },
    ]);
    const user = await strategy.validate(req("tenant-1"), payload);

    expect(user.sub).toBe("user-1");
    expect(user.id).toBe("user-1");
    expect(user.tenantId).toBe("tenant-1");
  });

  it("uses the signed account tenant on a shared login domain", async () => {
    const { strategy } = makeStrategy([
      {
        id: "tenant-1",
        slug: "ahmed-gamal",
        name: "مساحة مستر أحمد جمال",
        status: "ACTIVE",
      },
    ]);
    const request = req("shared-host-tenant");
    const user = await strategy.validate(request, payload);

    expect(user.role).toBe("STUDENT");
    expect(request.tenantId).toBe("tenant-1");
    expect(request.tenant.slug).toBe("ahmed-gamal");
  });

  it("rejects payloads missing tenantId or sub", async () => {
    const { strategy } = makeStrategy([]);
    await expect(
      strategy.validate(req("tenant-1"), { sub: "user-1" } as any),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      strategy.validate(req("tenant-1"), { tenantId: "tenant-1" } as any),
    ).rejects.toThrow(UnauthorizedException);
  });

  it("rejects an inactive or unknown tenant", async () => {
    const { strategy } = makeStrategy([]);
    await expect(strategy.validate(req("tenant-2"), payload)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it("fails closed when the host tenant was not resolved", async () => {
    const { strategy } = makeStrategy([]);
    await expect(strategy.validate(req(undefined), payload)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
