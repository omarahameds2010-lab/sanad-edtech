import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ConfigService } from "@nestjs/config";
import { ExtractJwt, Strategy } from "passport-jwt";
import { readAccessToken } from "../cookies";
import { PrismaService } from "../../tenants/prisma.service";
import { setTenantId } from "../../../common/prisma/tenant-context";

type VerifiedTenant = {
  id: string;
  slug: string;
  name: string;
  status: string;
};

/**
 * Well-known placeholder secrets that must never sign or verify a token, even
 * if an operator accidentally sets one. `main.ts` `validateSecrets()` rejects
 * unset/default `JWT_SECRET` in production; this list must match its checks
 * (and the historical fallback below) so a placeholder can never slip through.
 */
const KNOWN_JWT_SECRET_DEFAULTS = new Set([
  "your-secret-key-change-in-production",
  "your-super-secret-jwt-key-change-in-production",
]);

/**
 * Accepts the access token from EITHER source, cookie first:
 *
 *   1. `lp_access` cookie — sent automatically by the browser on every /api
 *      call. No JavaScript involvement, so it is immune to a scripted request
 *      from an injected XSS payload.
 *   2. `Authorization: Bearer <token>` — the in-memory token the SPA holds.
 *      Kept working so Next.js server components, Swagger UI and machine-to-
 *      machine clients keep functioning.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {
    // Fail closed: never fall back to a hardcoded, publicly-known secret.
    const jwtSecret = (configService.get<string>("JWT_SECRET") ?? "").trim();
    if (!jwtSecret || KNOWN_JWT_SECRET_DEFAULTS.has(jwtSecret)) {
      throw new Error(
        "JWT_SECRET is required and must not be a default placeholder value",
      );
    }
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req) => readAccessToken(req as never) ?? undefined,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: jwtSecret,
      passReqToCallback: true,
    });
  }

  /**
   * Account-tenant binding (deny by default).
   *
   * Passport has verified the JWT signature before calling us. `tenantId` in
   * the signed payload is therefore authoritative for the ACCOUNT; the host
   * may be a shared login domain such as `sanad-edtech.vercel.app`. We resolve
   * the tenant through a narrow SECURITY DEFINER helper, switch this request's
   * RLS scope to that tenant, and expose `/api/tenants/current` accurately.
   *
   * A token minted for another tenant cannot point at data unless it is also
   * signed for that tenant. Every subsequent model query remains isolated by
   * `app.tenant_id`, so `requestTenantId` no longer needs to equal the host's
   * tenant. A missing/inactive tenant or incomplete token is rejected.
   */
  async validate(req: any, payload: any) {
    if (!payload.tenantId || !payload.sub) {
      throw new UnauthorizedException("Invalid token");
    }

    // TenantResolverMiddleware has already required a known, active host
    // tenant and opened a tenant scope. Do not trust raw request headers to
    // choose a different RLS tenant; re-resolve the signed claim in the DB.
    if (!req?.tenantId) {
      throw new UnauthorizedException("Tenant context missing for request");
    }

    const rows = await this.prisma.$queryRaw<VerifiedTenant[]>`
      SELECT id, slug, name, status
      FROM app_resolve_tenant_by_id(${payload.tenantId})
    `;
    const tenant = rows[0];
    if (!tenant || tenant.id !== payload.tenantId) {
      throw new UnauthorizedException("Token tenant is not active");
    }

    req.tenantId = tenant.id;
    req.tenant = tenant;
    setTenantId(tenant.id);

    return {
      id: payload.sub,
      sub: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role,
    };
  }
}
