import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import * as cookieParserNs from "cookie-parser";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { Logger } from "nestjs-pino";
import { CsrfOriginGuard } from "./common/guards/csrf-origin.guard";
import { COOKIE_NAMES } from "./modules/auth/cookies";
import { patchBigIntSerialization } from "./common/serialization/json";

/** esModuleInterop is on, so the default import is the callable middleware. */
const cookieParser = (cookieParserNs as any).default ?? cookieParserNs;

function validateSecrets(): void {
  const isProduction = process.env.NODE_ENV === "production";
  const defaults = {
    JWT_SECRET: "your-super-secret-jwt-key-change-in-production",
    VIDEO_TOKEN_SECRET: "change-in-production",
    VIDEO_WATERMARK_HMAC_SECRET: "change-in-production",
  };

  for (const [key, defaultValue] of Object.entries(defaults)) {
    const value = process.env[key];
    if (!value || value === defaultValue) {
      const msg = `❌ SECURITY ERROR: ${key} is not set or uses default value. Refusing to start.`;
      if (isProduction) {
        console.error(msg);
        process.exit(1);
      } else {
        console.warn(`⚠️  ${msg} (allowed in development)`);
      }
    }
  }
}

/**
 * CORS origin resolution.
 *
 * `origin: "*"` combined with `credentials: true` is not a configuration — it
 * is a silently broken one. Browsers refuse to expose a credentialed response
 * whose ACAO is `*`, so every authenticated cross-origin call from the SPA
 * fails. Worse, a well-meaning "fix" of echoing the Origin header turns the
 * API into a credential-accepting proxy for any site.
 *
 * So: an explicit allow-list, one env var, shared with the CSRF guard.
 */
function resolveCorsOrigin():
  | string[]
  | ((
      origin: string | undefined,
      cb: (err: Error | null, allow?: boolean | string) => void,
    ) => void) {
  const allow = CsrfOriginGuard.allowedOrigins();

  // Nothing configured (production): refuse every cross-origin credentialed
  // request. Fail closed — a missing allow-list must not become a wildcard.
  if (allow.length === 0) {
    return (_origin, cb) => cb(null, false);
  }

  return (origin, cb) => {
    if (!origin) return cb(null, false);
    return cb(null, allow.includes(origin));
  };
}

/**
 * How many reverse proxies sit in front of the API.
 *
 * Hosting platforms terminate TLS and forward the client address in
 * X-Forwarded-For. Without this, req.ip is the proxy's address and every
 * client shares one rate-limit bucket. Default: one hop (the platform proxy).
 * Set TRUST_PROXY=false only when the API is directly exposed, which also
 * disables X-Forwarded-For trust.
 */
function resolveTrustProxy(): boolean | number | string {
  const raw = process.env.TRUST_PROXY?.trim();
  if (!raw) return 1;
  if (raw === "false" || raw === "0") return false;
  if (raw === "true") return true;
  const hops = Number(raw);
  return Number.isFinite(hops) ? hops : raw;
}

async function bootstrap() {
  validateSecrets();

  // Every `*Minor` column is a JS BigInt; without this any response carrying
  // one makes the serializer throw → 500 (audit 2026-10-17 review, bundle A).
  patchBigIntSerialization();

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    // Provider webhooks are HMAC-verified against the exact bytes the provider
    // sent. Without `rawBody: true` Nest never populates `req.rawBody`, so
    // every Paymob/Fawry webhook died at the first hash (audit 2026-10-16 §5.1).
    rawBody: true,
  });

  app.useLogger(app.get(Logger));

  // Must be registered BEFORE anything reads req.cookies — the entire session
  // model reads the refresh token out of the cookie jar.
  app.use(cookieParser());

  // CSRF defence, applied globally. GET/HEAD/OPTIONS are exempted inside the
  // guard itself so read-heavy routes pay nothing.
  app.useGlobalGuards(new CsrfOriginGuard());

  app.enableCors({
    origin: resolveCorsOrigin(),
    // Required for cookies to be sent at all. This is exactly why `*` cannot
    // be used above.
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "idempotency-key",
      "X-Requested-With",
    ],
    exposedHeaders: [
      "set-cookie",
      "Retry-After",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
    ],
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Health endpoints
  app.setGlobalPrefix("api");

  const expressApp = app.getHttpAdapter().getInstance();
  // Behind a platform proxy, req.ip and secure-cookie decisions depend on this.
  expressApp.set("trust proxy", resolveTrustProxy());

  // Lightweight liveness probe for the hosting platform. It deliberately does
  // NOT touch the database — /api/health stays the readiness probe (DB ping),
  // so a slow database cannot make the platform kill a healthy process.
  expressApp.get("/health", (_req: any, res: any) => {
    res.status(200).json({
      status: "ok",
      uptime: Math.round(process.uptime()),
    });
  });

  if (process.env.NODE_ENV === "production" && process.env.MIGRATION_DATABASE_URL) {
    console.warn(
      "⚠️ MIGRATION_DATABASE_URL is set on the runtime host. It is for migrations/seeds only — remove it; the API never reads it.",
    );
  }

  // OpenAPI / Swagger
  const config = new DocumentBuilder()
    .setTitle("Learning Platform API")
    .setDescription("Multi-tenant white-label LMS for Egyptian teachers")
    .setVersion("1.0.0")
    .addBearerAuth()
    .addCookieAuth(COOKIE_NAMES.access, {
      type: "apiKey",
      in: "cookie",
    })
    .addCookieAuth(COOKIE_NAMES.refresh, {
      type: "apiKey",
      in: "cookie",
    })
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api/docs", app, document);

  // Canonical ports lock (governance): API :3002, Web :3001.
  // Never rely on defaults or auto-bump — mismatch breaks login/CORS silently.
  // Hosted platforms inject PORT and require binding on 0.0.0.0.
  const port = Number(process.env.PORT || 3002);
  const host = process.env.HOST?.trim() || "0.0.0.0";
  await app.listen(port, host);

  console.log(`🚀 API is running on http://${host}:${port}`);
  console.log(`❤️  Liveness: http://${host}:${port}/health`);
  console.log(`📊 Health: http://${host}:${port}/api/health`);
  console.log(`🔌 Ready: http://${host}:${port}/api/ready`);
  console.log(`📚 Swagger: http://${host}:${port}/api/docs`);
  console.log(
    `🍪 Session cookies: ${COOKIE_NAMES.access} / ${COOKIE_NAMES.refresh} ` +
      `(HttpOnly, SameSite=${process.env.COOKIE_SAMESITE ?? "strict"})`,
  );
}

bootstrap();
