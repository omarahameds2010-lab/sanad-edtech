import { KNOWN_DEFAULT_JWT_SECRETS } from "./jwt-secret-defaults";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { validateSecrets } from "../../common/security/validate-secrets";

describe("KNOWN_DEFAULT_JWT_SECRETS", () => {
  it("contains both historical placeholder strings", () => {
    expect(KNOWN_DEFAULT_JWT_SECRETS).toContain("your-secret-key-change-in-production");
    expect(KNOWN_DEFAULT_JWT_SECRETS).toContain("your-super-secret-jwt-key-change-in-production");
  });

  it("JwtStrategy rejects every known default + empty", () => {
    const prisma = { $queryRaw: jest.fn() };
    for (const value of [...KNOWN_DEFAULT_JWT_SECRETS, "", "   "]) {
      expect(
        () => new JwtStrategy({ get: () => value } as any, prisma as any),
      ).toThrow();
    }
  });

  it("JwtStrategy rejects a missing JWT_SECRET", () => {
    const prisma = { $queryRaw: jest.fn() };
    expect(
      () => new JwtStrategy({ get: () => undefined } as any, prisma as any),
    ).toThrow();
  });

  it("validateSecrets rejects every known default in production", () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevJwt = process.env.JWT_SECRET;
    const prevVideo = process.env.VIDEO_TOKEN_SECRET;
    const prevWm = process.env.VIDEO_WATERMARK_HMAC_SECRET;
    process.env.NODE_ENV = "production";
    process.env.VIDEO_TOKEN_SECRET = "x".repeat(16);
    process.env.VIDEO_WATERMARK_HMAC_SECRET = "x".repeat(16);
    const exitSpy = jest.spyOn(process, "exit").mockImplementation(((code?: number) => { throw new Error("exit:" + code); }) as never);

    for (const value of KNOWN_DEFAULT_JWT_SECRETS) {
      process.env.JWT_SECRET = value;
      exitSpy.mockClear();
      try { validateSecrets(); } catch { /* exit thrown */ }
      expect(exitSpy).toHaveBeenCalledWith(1);
    }

    process.env.NODE_ENV = prevNodeEnv;
    process.env.JWT_SECRET = prevJwt;
    process.env.VIDEO_TOKEN_SECRET = prevVideo;
    process.env.VIDEO_WATERMARK_HMAC_SECRET = prevWm;
    exitSpy.mockRestore();
  });
});
