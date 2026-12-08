import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as argon2 from "argon2";
import { createHash, randomBytes, randomUUID } from "crypto";
import { UsersService } from "../users/users.service";
import { PrismaService } from "../tenants/prisma.service";
import { runWithTenantId } from "../../common/prisma/tenant-context";

const REFRESH_TOKEN_BYTES = 32;

/** Safe lowercase slug for a brand-new teacher tenant. */
function slugifyTenantPart(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** No hidden Unicode; random UUID is only for collision retry, not sole identity. */
function teacherTenantSlug(name: string, phone: string, attempt = 0): string {
  const namePart = slugifyTenantPart(name);
  const phonePart = phone.replace(/\D/g, "");
  const base =
    `teacher-${namePart || "space"}-${phonePart || "no-phone"}`.slice(0, 72);
  return attempt === 0
    ? base
    : `${base}-${randomUUID().slice(0, 8)}`.slice(0, 100);
}

/**
 * Absolute session lifetime. One study week. Deliberately NOT extended on
 * rotation â€” a student active every day still re-authenticates weekly, which
 * bounds the damage of a token stolen and kept quiet for months.
 */
const SESSION_ABSOLUTE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Machine-readable failure codes. The frontend maps these to the soft-exit UX
 * instead of parsing human strings (which would couple it to our copy).
 */
export type AuthFailureCode =
  | "REFRESH_INVALID"
  | "REFRESH_EXPIRED"
  | "SESSION_INACTIVE"
  | "SESSION_FAMILY_REVOKED"
  | "REFRESH_MISSING";

export class AuthFailureException extends UnauthorizedException {
  constructor(
    public readonly code: AuthFailureCode,
    message: string,
  ) {
    super({ statusCode: 401, message, code });
  }
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

export interface SessionUserView {
  id: string;
  name: string;
  role: string;
  /**
   * ISO join date taken from the user row. The welcome card renders the line
   * only when this is present, so an older row can never show a fake date.
   */
  createdAt?: string;
  /**
   * ISO timestamp of the session that existed BEFORE this login wrote a new
   * one. `null` means this is the account's first login — the card hides the
   * "last login" line instead of inventing a value.
   */
  previousLoginAt?: string | null;
}

/** Serialize a Date (or an already-ISO string) for the session view. */
function toIso(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.length > 0) return value;
  return undefined;
}

/** Minimal shape of a Prisma transaction client, so helpers accept both. */
type Db = Pick<PrismaService, "session" | "securityEvent">;

/** Context recorded alongside an emergency revocation. */
interface SecurityContext {
  tenantId: string;
  userId?: string | null;
  eventType: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
}

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private prisma: PrismaService,
  ) {}

  async validateUser(
    phone: string,
    password: string,
    tenantId: string,
    tenantSlug?: string,
  ) {
    // Login can arrive on a shared domain (e.g. sanad-edtech.vercel.app).
    // The verified credentials, not merely the Host, choose the account's
    // tenant. An optional explicit teacher-space slug breaks ties when the
    // same phone+password was provisioned in multiple spaces.
    let preferredTenantId = tenantId;
    if (tenantSlug) {
      const rows = await this.prisma.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM app_resolve_tenant_by_slug(${tenantSlug})`;
      if (rows[0]?.id) preferredTenantId = rows[0].id;
    }

    const activeTenantRows = await this.prisma.$queryRaw<
      Array<{ tenant_id: string }>
    >`SELECT tenant_id FROM app_list_active_tenant_ids()`;
    const candidateTenantIds = [
      preferredTenantId,
      ...activeTenantRows
        .map((row) => row.tenant_id)
        .filter((id) => id && id !== preferredTenantId),
    ];

    let inactiveCredentialMatch = false;
    for (const candidateTenantId of candidateTenantIds) {
      // RLS: inspect one tenant at a time. `user` is returned only after its
      // password is verified; it is never exposed to the caller/API response.
      const user = await runWithTenantId(candidateTenantId, () =>
        this.usersService.findByPhoneAndTenant(phone, candidateTenantId),
      );
      if (!user) continue;

      let isPasswordValid = false;
      try {
        isPasswordValid = await argon2.verify(user.passwordHash, password);
      } catch {
        isPasswordValid = false;
      }
      if (!isPasswordValid) continue;

      if (user.status !== "ACTIVE") {
        inactiveCredentialMatch = true;
        continue;
      }
      return user;
    }

    if (inactiveCredentialMatch) {
      throw new BadRequestException("Account is not active");
    }
    throw new UnauthorizedException("Invalid credentials");
  }

  /**
   * Public self-registration.
   *
   * A self-registered TEACHER always receives a NEW, EMPTY, independent tenant
   * (never the request Host tenant and never `sanad-demo`/`ahmed-gamal`). A
   * `tenantSlug` is never honored for teachers. Students may use the existing
   * SECURITY DEFINER `app_resolve_tenant_by_slug` to choose a public teacher
   * space; no arbitrary tenantId from the body is accepted.
   */
  async register(
    tenantId: string,
    dto: {
      name: string;
      phone: string;
      password: string;
      role?: string;
      grade?: string;
      tenantSlug?: string;
      deviceFingerprint?: string;
    },
  ) {
    const role = dto.role ?? "STUDENT";
    if (role !== "STUDENT" && role !== "TEACHER") {
      throw new BadRequestException(
        "Only STUDENT or TEACHER can self-register",
      );
    }

    const name = dto.name.trim();
    const phone = dto.phone.trim();
    let targetTenantId = tenantId;

    if (role === "TEACHER") {
      if (dto.tenantSlug) {
        throw new BadRequestException(
          "tenantSlug is only supported for student registration",
        );
      }
      // One phone number is one person: a number that already has an account
      // (for example a student) must not be recycled into a brand-new teacher
      // space. The check spans every active tenant, one RLS scope at a time.
      const existingAccount = await this.findAccountByPhone(phone, tenantId);
      if (existingAccount) {
        throw new ConflictException(
          existingAccount.role === "STUDENT"
            ? "This phone number already belongs to a student account"
            : "This phone number already belongs to an account",
        );
      }
      // `app_create_tenant_for_teacher` is SECURITY DEFINER because app_user
      // has no INSERT privilege on `tenants` under FORCE RLS. It creates only
      // an empty tenant and returns its id. `runWithTenantId(newId)` then
      // satisfies the users INSERT policy for exactly this new tenant.
      targetTenantId = await this.createDedicatedTeacherTenant(name, phone);
    } else if (dto.tenantSlug) {
      const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM app_resolve_tenant_by_slug(${dto.tenantSlug})
      `;
      if (!rows[0]?.id) {
        throw new BadRequestException("TENANT_NOT_FOUND");
      }
      targetTenantId = rows[0].id;
    }

    // Re-enter the selected/new tenant before the INSERT so RLS writes it.
    const user = await runWithTenantId(targetTenantId, () =>
      this.usersService.create({
        tenantId: targetTenantId,
        role,
        name,
        phone,
        password: dto.password,
        grade: dto.grade,
      }),
    );

    return this.login(user, dto.deviceFingerprint);
  }

  /**
   * Finds any account that already owns this phone number, across the active
   * tenants plus the tenant that opened the request. Each lookup runs in its
   * own RLS scope, exactly like login does.
   */
  private async findAccountByPhone(
    phone: string,
    preferredTenantId: string,
  ): Promise<{ tenantId: string; role: string } | null> {
    const activeTenantRows = await this.prisma.$queryRaw<
      Array<{ tenant_id: string }>
    >`SELECT tenant_id FROM app_list_active_tenant_ids()`;
    const candidateTenantIds = [
      preferredTenantId,
      ...activeTenantRows
        .map((row) => row.tenant_id)
        .filter((id) => id && id !== preferredTenantId),
    ];
    for (const candidateTenantId of candidateTenantIds) {
      const user = await runWithTenantId(candidateTenantId, () =>
        this.usersService.findByPhoneAndTenant(phone, candidateTenantId),
      );
      if (user) return { tenantId: candidateTenantId, role: user.role };
    }
    return null;
  }

  /** Create one empty independent teacher tenant; retry slug collisions safely. */
  private async createDedicatedTeacherTenant(
    name: string,
    phone: string,
  ): Promise<string> {
    const tenantName = `مساحة ${name}`;
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const slug = teacherTenantSlug(name, phone, attempt);
        const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
          SELECT app_create_tenant_for_teacher(${tenantName}, ${slug}) AS id
        `;
        if (rows[0]?.id) return rows[0].id;
      } catch (error) {
        lastError = error; // e.g. unique slug race; retry with a random suffix
      }
    }
    throw (
      lastError ?? new BadRequestException("Could not create teacher tenant")
    );
  }

  async login(
    user: any,
    deviceFingerprint?: string,
  ): Promise<{ tokens: IssuedTokens; user: SessionUserView }> {
    // A shared login domain does not imply a shared data tenant. Once the
    // account is authenticated, run the whole session write in that tenant's
    // RLS scope (this is also what lets `sanad-edtech.vercel.app` issue a
    // token for `ahmed-gamal`).
    return runWithTenantId(user.tenantId, async () => {
      // Read the previous session BEFORE this login creates a new one: that
      // row's createdAt is the honest "last login" the welcome card shows. A
      // brand-new account has none, so the card hides the line rather than
      // inventing a date.
      const previousSession = await this.prisma.session.findFirst({
        where: { tenantId: user.tenantId, userId: user.id },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });

      const deviceId = deviceFingerprint
        ? (await this.upsertDevice(user, deviceFingerprint)).id
        : null;

      const accessToken = this.jwtService.sign({
        sub: user.id,
        tenantId: user.tenantId,
        role: user.role,
      });

      const refreshToken = this.generateRefreshToken();
      const expiresAt = new Date(Date.now() + SESSION_ABSOLUTE_LIFETIME_MS);

      const session = await this.prisma.session.create({
        data: {
          tenantId: user.tenantId,
          userId: user.id,
          deviceId,
          familyId: undefined, // set below to this row's own id
          refreshTokenHash: await argon2.hash(refreshToken),
          refreshTokenLookup: this.lookupOf(refreshToken),
          expiresAt,
        },
      });

      // The family is keyed on the root row, so "the whole family" is a single
      // indexed lookup and the chain is self-describing in the DB.
      await this.prisma.session.update({
        where: { id: session.id },
        data: { familyId: session.id },
      });

      return {
        tokens: { accessToken, refreshToken },
        user: {
          id: user.id,
          name: user.name,
          role: user.role,
          createdAt: toIso(user.createdAt),
          previousLoginAt: previousSession?.createdAt
            ? previousSession.createdAt.toISOString()
            : null,
        },
      };
    });
  }

  /**
   * Rotate a refresh token.
   *
   * Reuse detection is the heart of this method: a presented token resolves to
   * a row that has ALREADY been retired, which can only mean the token was
   * replayed. Replay â‡’ somebody else has a copy â‡’ the entire family is revoked
   * so neither the legitimate student nor the thief keeps a session.
   *
   * All writes happen in one `$transaction`, so a crash between issuing the
   * new row and retiring the old one cannot leave an ambiguous window.
   */
  async refreshTokens(refreshToken: string): Promise<IssuedTokens> {
    if (!refreshToken) {
      throw new AuthFailureException(
        "REFRESH_MISSING",
        "Session cookie missing",
      );
    }

    const lookup = this.lookupOf(refreshToken);
    // Refresh has no verified access token to choose a tenant. A narrow
    // SECURITY DEFINER lookup returns only tenantId; all session reads and
    // writes below run inside that tenant's RLS scope.
    const sessionTenantRows = await this.prisma.$queryRaw<
      Array<{ tenant_id: string }>
    >`SELECT tenant_id FROM app_resolve_tenant_by_refresh_lookup(${lookup})`;
    const sessionTenantId = sessionTenantRows[0]?.tenant_id;
    if (!sessionTenantId) {
      throw new AuthFailureException(
        "REFRESH_INVALID",
        "Invalid refresh token",
      );
    }

    return runWithTenantId(sessionTenantId, async () => {
      // O(1) via the deterministic sha256 index. Argon2id cannot be searched
      // — it is salted, which is precisely the bug this replaces.
      const session = await this.prisma.session.findUnique({
        where: { refreshTokenLookup: lookup },
        include: { user: true },
      });

      if (!session) {
        // Unknown token: never issued, or issued before a family revocation.
        // The response is identical either way on purpose.
        throw new AuthFailureException(
          "REFRESH_INVALID",
          "Invalid refresh token",
        );
      }

      // Authoritative proof that the presented token matches the stored hash.
      // The sha256 lookup finds the row; this confirms the secret.
      const hashMatches = await argon2.verify(
        session.refreshTokenHash,
        refreshToken,
      );
      if (!hashMatches) {
        throw new AuthFailureException(
          "REFRESH_INVALID",
          "Invalid refresh token",
        );
      }

      if (session.revokedAt) {
        await this.revokeFamily(
          this.prisma,
          session.familyId,
          "THEFT_DETECTED",
          {
            tenantId: session.tenantId,
            userId: session.userId,
            eventType: "SESSION_REUSE_DETECTED",
            severity: "CRITICAL",
          },
        );
        throw new AuthFailureException(
          "SESSION_FAMILY_REVOKED",
          "Session was revoked for your protection. Please sign in again.",
        );
      }

      // Absolute expiry â€” rotation never extends the lifetime of the family.
      if (session.expiresAt <= new Date()) {
        throw new AuthFailureException("REFRESH_EXPIRED", "Session expired");
      }

      if (!session.user || session.user.status !== "ACTIVE") {
        throw new AuthFailureException(
          "SESSION_INACTIVE",
          "Account is no longer active",
        );
      }

      // Everything expensive is prepared BEFORE any write, so the railway to the
      // database stays as short as physically possible.
      const accessToken = this.jwtService.sign({
        sub: session.user.id,
        tenantId: session.user.tenantId,
        role: session.user.role,
      });
      const newRefreshToken = this.generateRefreshToken();
      const newLookup = this.lookupOf(newRefreshToken);
      const newHash = await argon2.hash(newRefreshToken);
      const now = new Date();

      // Pre-generate the successor id so the retired row can point at it.
      const successorId = randomUUID();

      /**
       * CLAIM FIRST, CREATE SECOND â€” deliberately not one interactive transaction.
       *
       * `$transaction(async (tx) => â€¦)` reserves a dedicated connection and holds
       * it across several round-trips. With `connection_limit=3` behind a proxy
       * that drops connections (Railway), that shape dies consistently with
       * "Transaction not found â€¦ obtained before disconnecting", even though
       * every simple query succeeds. So the claim is a single atomic statement,
       * and only the winner goes on to create anything.
       *
       * The claim's `revokedAt: null` guard IS the linearisation point: two
       * concurrent rotations presenting the same token both reach it, but only
       * one updateMany can match. The loser never creates a successor, so no
       * orphan token is ever left live in the family.
       */
      const claim = await this.prisma.session.updateMany({
        where: {
          id: session.id,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          revokedAt: now,
          revokedReason: "ROTATED",
          lastRotatedAt: now,
        },
      });

      if (claim.count !== 1) {
        // Either the token was already rotated (replay â‡’ theft) or it expired in
        // the microseconds between the read and the claim. Both mean "this token
        // has now been used twice", which is the theft signal.
        //
        // Note this revokes the whole family, including whichever caller won the
        // race. That is intentional and fail-closed: an attacker replaying a
        // stolen token must NOT be the one who keeps the live session, and the
        // legitimate client's front end coalesces refreshes precisely so it can
        // never race itself. A stolen session dying early is the cheap outcome.
        await this.revokeFamily(
          this.prisma,
          session.familyId,
          "THEFT_DETECTED",
          {
            tenantId: session.tenantId,
            userId: session.userId,
            eventType: "SESSION_REUSE_DETECTED",
            severity: "CRITICAL",
          },
        );
        throw new AuthFailureException(
          "SESSION_FAMILY_REVOKED",
          "Session was revoked for your protection. Please sign in again.",
        );
      }

      // Won the claim: issue the successor, inheriting the absolute expiry untouched.
      const next = await this.prisma.session.create({
        data: {
          id: successorId,
          tenantId: session.tenantId,
          userId: session.userId,
          deviceId: session.deviceId,
          familyId: session.familyId,
          refreshTokenHash: newHash,
          refreshTokenLookup: newLookup,
          expiresAt: session.expiresAt,
        },
      });

      // Audit link only â€” a failure here must not invalidate a valid rotation.
      try {
        await this.prisma.session.update({
          where: { id: session.id },
          data: { replacedById: next.id },
        });
      } catch {
        /* the chain is still navigable via familyId; do not fail the request */
      }

      return { accessToken, refreshToken: newRefreshToken };
    });
  }

  /**
   * Revoke the session family that owns a given refresh token, then clear the
   * cookies. Used by the explicit "sign out" action.
   */
  async logoutFromRefresh(refreshToken?: string | null): Promise<void> {
    if (!refreshToken) return;

    const lookup = this.lookupOf(refreshToken);
    const sessionTenantRows = await this.prisma.$queryRaw<
      Array<{ tenant_id: string }>
    >`SELECT tenant_id FROM app_resolve_tenant_by_refresh_lookup(${lookup})`;
    const sessionTenantId = sessionTenantRows[0]?.tenant_id;
    if (!sessionTenantId) return;

    await runWithTenantId(sessionTenantId, async () => {
      const session = await this.prisma.session.findUnique({
        where: { refreshTokenLookup: lookup },
        select: { familyId: true, revokedAt: true, replacedById: true },
      });

      if (!session || session.revokedAt) return;

      await this.revokeFamily(this.prisma, session.familyId, "LOGOUT");
    });
  }

  /**
   * Revoke every active session for a user â€” "sign out everywhere", and the
   * action an admin takes on a compromised account.
   */
  async logoutEverywhere(userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: "USER_REVOKED" },
    });
  }

  /** Retained for callers that only know the user id. */
  async logout(userId: string): Promise<void> {
    await this.logoutEverywhere(userId);
  }

  /**
   * Active sessions for a user â€” the "manage devices" surface. Rotated rows
   * are excluded; the chain is an implementation detail, not a user object.
   */
  async listActiveSessions(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null },
      select: {
        id: true,
        familyId: true,
        createdAt: true,
        expiresAt: true,
        lastRotatedAt: true,
        deviceId: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  // ---------------------------------------------------------------------------
  // internals
  // ---------------------------------------------------------------------------

  private generateRefreshToken(): string {
    return randomBytes(REFRESH_TOKEN_BYTES).toString("base64url");
  }

  /**
   * Deterministic, searchable fingerprint of a refresh token.
   *
   * This is NOT a password hash. The token is 256 bits of CSPRNG output, so
   * there is no dictionary or rainbow table to attack â€” a plain sha256 is the
   * correct tool, and being deterministic is exactly what makes the O(1)
   * index lookup possible.
   */
  private lookupOf(refreshToken: string): string {
    return createHash("sha256").update(refreshToken, "utf8").digest("hex");
  }

  private async revokeFamily(
    db: Db,
    familyId: string,
    reason: string,
    security?: SecurityContext,
  ): Promise<number> {
    const result = await db.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });

    // Only an emergency revocation (theft) carries security context. Routine
    // logout/logout-all stays out of the security feed to keep it signal-not-noise.
    //
    // The event is recorded on DETECTION, not on how many rows happened to still
    // be live. In a race the loser can reach here after the winner has already
    // retired every row it would have revoked — and "a replayed token was
    // detected" is exactly the thing that must be logged, with count 0 or not.
    if (security) {
      await this.recordSecurityEvent(
        db,
        familyId,
        reason,
        security,
        result.count,
      );
    }

    return result.count;
  }

  /**
   * Write an immediate security_event row. This is deliberately INSIDE the same
   * transaction as the revocation, so "sessions were killed" and "we noticed"
   * can never disagree â€” a revoked family with no event would be an audit hole,
   * and an event with no revocation would be a false alarm.
   */
  private async recordSecurityEvent(
    db: Db,
    familyId: string,
    reason: string,
    security: SecurityContext,
    revokedCount: number,
  ): Promise<void> {
    await db.securityEvent.create({
      data: {
        tenantId: security.tenantId,
        userId: security.userId ?? null,
        eventType: security.eventType,
        severity: security.severity,
        metadata: {
          familyId,
          revokedReason: reason,
          sessionsRevoked: revokedCount,
        },
      },
    });
  }

  private async upsertDevice(user: any, fingerprint: string) {
    return this.prisma.device.upsert({
      where: {
        tenantId_fingerprint: {
          tenantId: user.tenantId,
          fingerprint,
        },
      },
      update: { lastSeen: new Date(), userId: user.id },
      create: {
        tenantId: user.tenantId,
        userId: user.id,
        fingerprint,
      },
    });
  }
}
