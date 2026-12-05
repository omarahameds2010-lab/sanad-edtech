import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";

/**
 * CSRF defence by origin verification.
 *
 * The session is carried in `SameSite=Strict` cookies, which already refuses to
 * travel on a cross-site request. That protection is one env var away from
 * being relaxed — the off-site Paymob/Fawry payment redirect is exactly the
 * flow that needs it relaxed — so this guard is the layer that keeps CSRF
 * closed regardless of how SameSite is configured.
 *
 * Verification order:
 *
 *   1. `Origin`  — present on every cross-origin request and on same-origin
 *                  POST/PUT/PATCH/DELETE from a browser.
 *   2. `Referer` — the fallback for older browsers that omit Origin.
 *
 * Both are compared against the closed allow-list in ALLOWED_ORIGINS. A request
 * carrying NEITHER header is not a browser request at all (curl, a provider
 * webhook, a server-to-server call) and therefore cannot mount a browser-based
 * CSRF attack; it authenticates with a bearer token instead. Those are allowed
 * through and exempted per-path below.
 */
@Injectable()
export class CsrfOriginGuard implements CanActivate {
  /** Methods that change state. GET/HEAD/OPTIONS are exempted for speed. */
  private static readonly UNSAFE_METHODS = new Set([
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
  ]);

  /**
   * Paths reached without a browser.
   *
   * Provider webhooks are sent by Paymob/Fawry servers. There is no Origin to
   * verify, and they are authenticated by HMAC signature — a strictly stronger
   * guarantee than an Origin check would ever be.
   */
  private static readonly EXEMPT_PATH_PREFIXES = [
    "/api/payments/webhooks",
    "/api/video/webhooks",
    "/api/health",
    "/api/ready",
  ];

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      method: string;
      path: string;
      headers: Record<string, string | string[] | undefined>;
    }>();

    // Rule 5: safe methods are exempted outright. A GET must never mutate, and
    // witholding the check here keeps the cost off every read-heavy route.
    if (!CsrfOriginGuard.UNSAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    const path = request.path ?? "";

    if (
      CsrfOriginGuard.EXEMPT_PATH_PREFIXES.some((prefix) =>
        path.startsWith(prefix),
      )
    ) {
      return true;
    }

    const origin = this.readHeader(request, "origin");
    const referer = this.readHeader(request, "referer");

    // Neither header present: not a browser request (see class doc).
    if (!origin && !referer) {
      return true;
    }

    // When Origin is present it is authoritative; Referer is only consulted
    // when Origin is missing, because Origin is always trustworthy when sent.
    const candidate = origin ?? referer;
    const source: "Origin" | "Referer" = origin ? "Origin" : "Referer";

    if (candidate && !this.isAllowed(candidate)) {
      throw new ForbiddenException({
        statusCode: 403,
        message: `Request ${source} is not in the allowed list.`,
        code: "ORIGIN_REJECTED",
      });
    }

    return true;
  }

  private readHeader(
    request: { headers: Record<string, string | string[] | undefined> },
    name: string,
  ): string | undefined {
    const key = name.toLowerCase();
    let value =
      request.headers[name] ??
      request.headers[key] ??
      request.headers[name.toUpperCase()];
    if (value === undefined) {
      for (const [k, v] of Object.entries(request.headers)) {
        if (k.toLowerCase() === key) {
          value = v;
          break;
        }
      }
    }
    if (Array.isArray(value)) return value.find((v) => v.length > 0);
    return typeof value === "string" && value.length > 0 ? value : undefined;
  }

  /**
   * Match a candidate against the closed allow-list.
   *
   * `Referer` is a full URL (including path and query), so it is reduced to its
   * origin before comparison; `Origin` is already an origin.
   */
  private isAllowed(candidate: string): boolean {
    const normalised = CsrfOriginGuard.toOrigin(candidate);
    if (!normalised) return false;
    return this.allowedOrigins().includes(normalised);
  }

  /** Normalize an origin/full URL to `scheme://host[:port]`, stripping invisible Unicode. */
  static toOrigin(value: string): string | null {
    try {
      const cleaned = value
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, "")
        .replace(/^["']+|["']+$/g, "")
        .trim();
      if (!cleaned) return null;
      return new URL(cleaned).origin;
    } catch {
      return null;
    }
  }

  /**
   * The closed allow-list. One env var, shared with the CORS configuration in
   * main.ts — two separate lists for the same concept is how they drift.
   *
   * `ALLOWED_ORIGINS` adds origins; the real production web domain is always
   * allowed so a missing hosted env value cannot lock Arabic users out.
   * Defaults to real local front-end ports in non-production.
   */
  static allowedOrigins(): string[] {
    const configured = (process.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((v) => CsrfOriginGuard.toOrigin(v))
      .filter((v): v is string => Boolean(v));

    const productionOrigins = ["https://sanad-edtech.vercel.app"];
    const localOrigins = ["http://localhost:3001", "http://localhost:3000"];
    const isProduction = process.env.NODE_ENV === "production";

    if (configured.length > 0) {
      return Array.from(
        new Set([...configured, ...(isProduction ? productionOrigins : [])]),
      );
    }

    return isProduction ? productionOrigins : localOrigins;
  }

  private allowedOrigins(): string[] {
    return CsrfOriginGuard.allowedOrigins();
  }
}
