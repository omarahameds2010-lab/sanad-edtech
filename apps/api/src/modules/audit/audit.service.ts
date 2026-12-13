import { Injectable, Logger } from "@nestjs/common";
import { createHmac, timingSafeEqual } from "crypto";
import { PrismaService } from "../tenants/prisma.service";
import { applyTenantContext } from "../../common/prisma/tenant-context";

/**
 * Tamper-evident audit log.
 *
 * Every entry is HMAC-chained to the previous entry of the same tenant:
 *   entryHash = HMAC(secret, prevHash + "\n" + canonical(entry))
 * Appends are serialized per tenant with a transaction-scoped advisory lock,
 * so two concurrent writes can never share a prevHash. Editing a grade, a
 * certificate or an audit row directly in the database breaks the chain and
 * `verifyChain` reports exactly where.
 *
 * The HMAC key is a server secret (`AUDIT_CHAIN_SECRET`): someone with only
 * database access cannot recompute a valid chain. It is tamper-evident, not
 * tamper-proof against an attacker who also controls the server.
 */

export const AUDIT_GENESIS_HASH = "0".repeat(64);

export interface AuditEntryInput {
  tenantId: string;
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: unknown;
  ip?: string | null;
  userAgent?: string | null;
  createdAt?: Date;
}

export interface AuditChainEntry extends AuditEntryInput {
  prevHash: string;
  createdAt: Date;
}

const HASHED_FIELDS = [
  "tenantId",
  "actorUserId",
  "action",
  "resourceType",
  "resourceId",
  "metadata",
  "ip",
  "userAgent",
] as const;

/** Deterministic JSON: object keys sorted, so a JSONB round trip cannot change it. */
export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "bigint") return JSON.stringify(value.toString());
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/** The exact bytes that are hashed for one entry. */
export function canonicalAuditPayload(entry: AuditChainEntry): string {
  const fields = HASHED_FIELDS.map((field) => stableStringify(entry[field]));
  return [entry.prevHash, entry.createdAt.toISOString(), ...fields].join("\n");
}

export function computeAuditHash(
  entry: AuditChainEntry,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(canonicalAuditPayload(entry))
    .digest("hex");
}

/** Constant-time hex comparison. */
export function hashesMatch(a: string | null, b: string): boolean {
  if (!a) return false;
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  private readonly chainSecret: string;

  constructor(private prisma: PrismaService) {
    this.chainSecret = process.env.AUDIT_CHAIN_SECRET ?? "";
    if (!this.chainSecret) {
      this.logger.warn(
        "AUDIT_CHAIN_SECRET is not set; the audit chain uses a development key. Set a real secret in production.",
      );
    }
  }

  private get secret(): string {
    return this.chainSecret || "sanad-audit-chain-dev-secret";
  }

  async log(data: AuditEntryInput) {
    const createdAt = data.createdAt ?? new Date();
    return this.prisma.$transaction(async (tx) => {
      await applyTenantContext(tx, data.tenantId);
      // One writer per tenant: the chain has a single head at any time.
      await tx.$executeRawUnsafe(
        "SELECT pg_advisory_xact_lock(hashtext($1), 0)",
        `audit:${data.tenantId}`,
      );
      const previous = await tx.auditLog.findFirst({
        where: { tenantId: data.tenantId, entryHash: { not: null } },
        orderBy: { seq: "desc" },
        select: { entryHash: true },
      });
      const prevHash = previous?.entryHash ?? AUDIT_GENESIS_HASH;
      const entryHash = computeAuditHash(
        { ...data, createdAt, prevHash },
        this.secret,
      );
      return tx.auditLog.create({
        data: {
          tenantId: data.tenantId,
          actorUserId: data.actorUserId ?? null,
          action: data.action,
          resourceType: data.resourceType,
          resourceId: data.resourceId ?? null,
          metadata: (data.metadata ?? null) as any,
          ip: data.ip ?? null,
          userAgent: data.userAgent ?? null,
          createdAt,
          prevHash,
          entryHash,
        },
      });
    });
  }

  async getTenantAuditLogs(tenantId: string, limit = 100) {
    return this.prisma.auditLog.findMany({
      where: { tenantId },
      orderBy: { seq: "desc" },
      take: limit,
      include: {
        actorUser: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });
  }

  /**
   * Walks one tenant's chain in insert order. A row whose stored prevHash or
   * entryHash does not match the recomputation is the tamper point.
   */
  async verifyChain(tenantId: string): Promise<{
    ok: boolean;
    checked: number;
    brokenAt?: { id: string; seq: string; reason: string };
  }> {
    const rows = await this.prisma.auditLog.findMany({
      where: { tenantId, entryHash: { not: null } },
      orderBy: { seq: "asc" },
      select: {
        id: true,
        seq: true,
        tenantId: true,
        actorUserId: true,
        action: true,
        resourceType: true,
        resourceId: true,
        metadata: true,
        ip: true,
        userAgent: true,
        createdAt: true,
        prevHash: true,
        entryHash: true,
      },
    });

    let expectedPrev = AUDIT_GENESIS_HASH;
    for (const [index, row] of rows.entries()) {
      const entry: AuditChainEntry = {
        tenantId: row.tenantId,
        actorUserId: row.actorUserId,
        action: row.action,
        resourceType: row.resourceType,
        resourceId: row.resourceId,
        metadata: row.metadata,
        ip: row.ip,
        userAgent: row.userAgent,
        createdAt: row.createdAt,
        prevHash: expectedPrev,
      };
      const expectedHash = computeAuditHash(entry, this.secret);
      if (row.prevHash !== expectedPrev) {
        return {
          ok: false,
          checked: index,
          brokenAt: {
            id: row.id,
            seq: row.seq.toString(),
            reason: "prevHash does not match the previous entry (a row was edited, deleted or reordered)",
          },
        };
      }
      if (!hashesMatch(row.entryHash, expectedHash)) {
        return {
          ok: false,
          checked: index,
          brokenAt: {
            id: row.id,
            seq: row.seq.toString(),
            reason: "entryHash mismatch (this entry was modified)",
          },
        };
      }
      expectedPrev = row.entryHash as string;
    }

    return { ok: true, checked: rows.length };
  }
}
