import {
  AUDIT_GENESIS_HASH,
  AuditService,
  canonicalAuditPayload,
  computeAuditHash,
  hashesMatch,
  stableStringify,
} from "./audit.service";

/** In-memory stand-in for the audit table + the transaction client. */
function build() {
  const rows: any[] = [];
  let seq = 0;

  const auditLog = {
    findFirst: jest.fn(async ({ where }: any) => {
      const filtered = rows
        .filter(
          (row) =>
            row.tenantId === where.tenantId &&
            (where.entryHash?.not === null ? row.entryHash !== null : true),
        )
        .sort((a, b) => (a.seq > b.seq ? -1 : 1));
      return filtered[0] ? { entryHash: filtered[0].entryHash } : null;
    }),
    create: jest.fn(async ({ data }: any) => {
      seq += 1;
      const row = { id: `entry-${seq}`, seq: BigInt(seq), ...data };
      rows.push(row);
      return row;
    }),
    findMany: jest.fn(async ({ where }: any) =>
      rows
        .filter(
          (row) =>
            row.tenantId === where.tenantId && row.entryHash !== null,
        )
        .sort((a, b) => (a.seq < b.seq ? -1 : 1))
        .map((row) => ({ ...row })),
    ),
  };

  const tx = {
    $executeRawUnsafe: jest.fn().mockResolvedValue(0),
    auditLog,
  };
  const prisma: any = {
    auditLog,
    $transaction: jest.fn(async (cb: any) => cb(tx)),
  };

  return { rows, tx, prisma, service: new AuditService(prisma) };
}

const baseEntry = {
  tenantId: "tenant-1",
  actorUserId: "teacher-1",
  action: "UPDATE",
  resourceType: "examAttempt",
  resourceId: "attempt-1",
  metadata: { before: { score: 40 }, after: { score: 80 } },
  ip: "127.0.0.1",
  userAgent: "jest",
};

describe("AuditService hash chain", () => {
  it("starts the chain at genesis and links every entry to the previous hash", async () => {
    const { rows, service } = build();

    const first = await service.log(baseEntry);
    const second = await service.log({ ...baseEntry, resourceId: "attempt-2" });

    expect(first.prevHash).toBe(AUDIT_GENESIS_HASH);
    expect(second.prevHash).toBe(first.entryHash);
    expect(rows).toHaveLength(2);
  });

  it("takes a per-tenant advisory lock around each append", async () => {
    const { tx, service } = build();

    await service.log(baseEntry);

    expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
      "SELECT pg_advisory_xact_lock(hashtext($1), 0)",
      "audit:tenant-1",
    );
  });

  it("verifies an untouched chain", async () => {
    const { service } = build();
    await service.log(baseEntry);
    await service.log(baseEntry);
    await service.log(baseEntry);

    await expect(service.verifyChain("tenant-1")).resolves.toEqual({
      ok: true,
      checked: 3,
    });
  });

  it("detects an edited entry", async () => {
    const { rows, service } = build();
    await service.log(baseEntry);
    await service.log(baseEntry);
    await service.log(baseEntry);

    rows[1].action = "DELETE"; // direct database tampering

    const result = await service.verifyChain("tenant-1");
    expect(result.ok).toBe(false);
    expect(result.brokenAt?.id).toBe(rows[1].id);
    expect(result.brokenAt?.reason).toMatch(/entryHash/);
  });

  it("detects a deleted entry", async () => {
    const { rows, service } = build();
    await service.log(baseEntry);
    const middle = await service.log(baseEntry);
    await service.log(baseEntry);

    rows.splice(
      rows.findIndex((row) => row.id === middle.id),
      1,
    );

    const result = await service.verifyChain("tenant-1");
    expect(result.ok).toBe(false);
    expect(result.brokenAt?.reason).toMatch(/prevHash/);
  });

  it("keeps tenants on independent chains", async () => {
    const { service } = build();
    await service.log(baseEntry);
    await service.log(baseEntry);
    const other = await service.log({ ...baseEntry, tenantId: "tenant-2" });

    expect(other.prevHash).toBe(AUDIT_GENESIS_HASH);
    await expect(service.verifyChain("tenant-1")).resolves.toMatchObject({
      ok: true,
      checked: 2,
    });
    await expect(service.verifyChain("tenant-2")).resolves.toMatchObject({
      ok: true,
      checked: 1,
    });
  });
});

describe("audit hash helpers", () => {
  const entry = {
    ...baseEntry,
    prevHash: AUDIT_GENESIS_HASH,
    createdAt: new Date("2026-12-12T20:00:00.000Z"),
  };

  it("is deterministic and independent of object key order", () => {
    const a = stableStringify({ x: 1, y: { b: 2, a: [3, { d: 4, c: 5 }] } });
    const b = stableStringify({ y: { a: [3, { c: 5, d: 4 }], b: 2 }, x: 1 });
    expect(a).toBe(b);
  });

  it("changes when any hashed field changes", () => {
    const original = computeAuditHash(entry, "secret");
    expect(computeAuditHash({ ...entry, action: "DELETE" }, "secret")).not.toBe(
      original,
    );
    expect(computeAuditHash(entry, "another-secret")).not.toBe(original);
    expect(original).toBe(computeAuditHash(entry, "secret"));
  });

  it("includes the previous hash in the payload", () => {
    expect(canonicalAuditPayload(entry)).toContain(AUDIT_GENESIS_HASH);
  });

  it("compares hashes in constant time and rejects empty values", () => {
    const hash = computeAuditHash(entry, "secret");
    expect(hashesMatch(hash, hash)).toBe(true);
    expect(hashesMatch(hash, computeAuditHash(entry, "other"))).toBe(false);
    expect(hashesMatch(null, hash)).toBe(false);
  });
});
