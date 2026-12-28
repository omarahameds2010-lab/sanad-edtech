import * as crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { VoucherProvider } from "./voucher.provider";

describe("VoucherProvider.redeemVoucher — crash-resume ordering (bundle C)", () => {
  let prisma: any;
  let entitlementsService: any;
  let outboxService: any;
  let service: VoucherProvider;

  const tenantId = "t1";
  const userId = "u1";
  const courseId = "c1";
  const code = "V-1";
  const codeHash = crypto.createHash("sha256").update(code).digest("hex");

  function voucherRow(overrides: any = {}) {
    return {
      id: "v1",
      tenantId,
      codeHash,
      usedCount: 0,
      maxUses: 1,
      disabledAt: null,
      expiresAt: new Date("2027-01-01T00:00:00Z"),
      courseId,
      discountType: "FIXED_AMOUNT",
      discountValue: 0,
      ...overrides,
    };
  }

  let tx: any;

  beforeEach(() => {
    tx = {
      $executeRawUnsafe: jest.fn().mockResolvedValue(1),
      voucher: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn(),
      },
      voucherRedemption: {
        create: jest.fn().mockImplementation(async ({ data }: any) => ({
          id: "red1",
          ...data,
        })),
      },
      enrollment: { upsert: jest.fn().mockResolvedValue({}) },
    };

    prisma = {
      voucher: { findUnique: jest.fn().mockResolvedValue(voucherRow()) },
      voucherRedemption: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (cb: any) => cb(tx)),
    };

    entitlementsService = {
      grantCourseEntitlement: jest
        .fn()
        .mockResolvedValue([{ id: "e1", resourceType: "course" }]),
    };
    outboxService = { publish: jest.fn().mockResolvedValue(undefined) };

    service = new VoucherProvider(prisma, entitlementsService, outboxService);
  });

  it("resumes the SAME checkout before the exhaustion check — usedCount is never touched", async () => {
    // The crashed attempt already consumed the only use.
    prisma.voucher.findUnique.mockResolvedValue(
      voucherRow({ usedCount: 1, maxUses: 1 }),
    );
    prisma.voucherRedemption.findUnique.mockResolvedValue({
      id: "red1",
      voucherId: "v1",
      userId,
      metadata: { intentId: "i1", orderId: "o1" },
    });

    const result = await service.redeemVoucher(
      tenantId,
      userId,
      code,
      courseId,
      {
        intentId: "i1",
        orderId: "o1",
      },
    );

    expect(result.success).toBe(true);
    expect(tx.voucher.updateMany).not.toHaveBeenCalled();
    expect(tx.voucherRedemption.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(entitlementsService.grantCourseEntitlement).not.toHaveBeenCalled();
    expect(outboxService.publish).not.toHaveBeenCalled();
  });

  it("still rejects a DIFFERENT intent on an exhausted voucher (no resume for strangers)", async () => {
    prisma.voucher.findUnique.mockResolvedValue(
      voucherRow({ usedCount: 1, maxUses: 1 }),
    );
    prisma.voucherRedemption.findUnique.mockResolvedValue({
      id: "red1",
      voucherId: "v1",
      userId,
      metadata: { intentId: "i1" },
    });

    const result = await service.redeemVoucher(
      tenantId,
      userId,
      code,
      courseId,
      {
        intentId: "i2",
      },
    );

    expect(result.success).toBe(false);
    expect(result.errorCode).toBe("VOUCHER_EXHAUSTED");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns ALREADY_REDEEMED for a prior redemption while capacity remains", async () => {
    prisma.voucher.findUnique.mockResolvedValue(voucherRow({ maxUses: 5 }));
    prisma.voucherRedemption.findUnique.mockResolvedValue({
      id: "red1",
      voucherId: "v1",
      userId,
      metadata: { intentId: "i1" },
    });

    const result = await service.redeemVoucher(
      tenantId,
      userId,
      code,
      courseId,
      {
        intentId: "i2",
      },
    );

    expect(result.success).toBe(false);
    expect(result.errorCode).toBe("ALREADY_REDEEMED");
  });

  it("redeems fresh vouchers normally (increment + redemption + grants in one transaction)", async () => {
    const result = await service.redeemVoucher(
      tenantId,
      userId,
      code,
      courseId,
      {
        intentId: "i9",
        orderId: "o9",
      },
    );

    expect(result.success).toBe(true);
    expect(tx.voucher.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: "v1",
        tenantId,
        disabledAt: null,
        usedCount: { lt: 1 },
        OR: [{ expiresAt: null }, { expiresAt: { gt: expect.any(Date) } }],
      }),
      data: { usedCount: { increment: 1 } },
    });
    expect(tx.voucher.update).not.toHaveBeenCalled();
    expect(tx.voucherRedemption.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId,
          voucherId: "v1",
          userId,
          metadata: { intentId: "i9", orderId: "o9" },
        }),
      }),
    );
    expect(tx.enrollment.upsert).toHaveBeenCalledWith({
      where: { userId_courseId: { userId, courseId } },
      create: expect.objectContaining({
        tenantId,
        userId,
        courseId,
        status: "ACTIVE",
        source: "voucher",
      }),
      update: { status: "ACTIVE" },
    });
    expect(entitlementsService.grantCourseEntitlement).toHaveBeenCalledWith(
      tenantId,
      userId,
      courseId,
      "voucher",
      expect.objectContaining({ voucherId: "v1", redemptionId: "red1" }),
      tx,
    );
    expect(outboxService.publish).toHaveBeenCalledWith(
      tenantId,
      expect.objectContaining({ eventType: "voucher.redeemed" }),
    );
  });

  it("rejects when the atomic usage claim finds the cap already reached", async () => {
    tx.voucher.updateMany.mockResolvedValue({ count: 0 });

    const result = await service.redeemVoucher(
      tenantId,
      userId,
      code,
      courseId,
      { intentId: "i9", orderId: "o9" },
    );

    expect(result).toMatchObject({
      success: false,
      errorCode: "VOUCHER_EXHAUSTED",
    });
    expect(tx.voucherRedemption.create).not.toHaveBeenCalled();
    expect(tx.enrollment.upsert).not.toHaveBeenCalled();
    expect(entitlementsService.grantCourseEntitlement).not.toHaveBeenCalled();
    expect(outboxService.publish).not.toHaveBeenCalled();
  });

  it("redeems a lowercase, padded code using its normalized hash", async () => {
    prisma.voucher.findUnique.mockImplementation(async ({ where }: any) =>
      where.tenantId_codeHash.codeHash === codeHash ? voucherRow() : null,
    );

    const result = await service.redeemVoucher(
      tenantId,
      userId,
      "  v-1  ",
      courseId,
      { intentId: "i9", orderId: "o9" },
    );

    expect(result.success).toBe(true);
    expect(prisma.voucher.findUnique).toHaveBeenCalledWith({
      where: { tenantId_codeHash: { tenantId, codeHash } },
    });
  });
});

describe("VoucherProvider.createVoucher / createVoucherBatch", () => {
  let prisma: any;
  let service: VoucherProvider;
  const tenantId = "t1";
  const courseId = "c1";
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  let sequence = 0;

  function sha256(value: string) {
    return crypto.createHash("sha256").update(value).digest("hex");
  }

  beforeEach(() => {
    sequence = 0;
    prisma = {
      course: {
        findFirst: jest.fn().mockResolvedValue({ id: courseId }),
      },
      voucher: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => ({
          id: `v${(sequence += 1)}`,
          usedCount: 0,
          disabledAt: null,
          createdAt: new Date(),
          ...data,
        })),
      },
    };
    service = new VoucherProvider(
      prisma,
      { grantCourseEntitlement: jest.fn() } as any,
      { publish: jest.fn() } as any,
    );
  });

  it("creates a full-course voucher with a generated code and stores only its hash", async () => {
    const issued = await service.createVoucher(tenantId, {
      courseId,
      maxUses: 3,
      expiresAt: future,
    });

    expect(issued.code).toMatch(/^SANAD-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(prisma.course.findFirst).toHaveBeenCalledWith({
      where: { id: courseId, tenantId },
      select: { id: true },
    });
    const createArgs = prisma.voucher.create.mock.calls[0][0].data;
    expect(createArgs).toEqual(
      expect.objectContaining({
        tenantId,
        courseId,
        discountType: "PERCENTAGE",
        discountValue: 100,
        maxUses: 3,
        expiresAt: future,
        metadata: expect.objectContaining({ purpose: "course-access" }),
      }),
    );
    expect(createArgs.codeHash).toBe(sha256(issued.code));
    expect(createArgs.codeHash).not.toBe(issued.code);
  });

  it("normalizes a custom code and rejects a duplicate", async () => {
    const issued = await service.createVoucher(tenantId, {
      courseId,
      code: "  class-code-7  ",
    });
    expect(issued.code).toBe("CLASS-CODE-7");
    expect(prisma.voucher.findUnique).toHaveBeenCalledWith({
      where: {
        tenantId_codeHash: {
          tenantId,
          codeHash: sha256("CLASS-CODE-7"),
        },
      },
    });
    expect(prisma.voucher.create.mock.calls[0][0].data.maxUses).toBe(1);

    prisma.voucher.findUnique.mockResolvedValueOnce({ id: "existing" });
    await expect(
      service.createVoucher(tenantId, { courseId, code: "CLASS-CODE-7" }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("validates the course, maxUses, expiry and code format", async () => {
    await expect(
      service.createVoucher(tenantId, { courseId: "" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createVoucher(tenantId, { courseId, maxUses: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createVoucher(tenantId, { courseId, maxUses: 1.5 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createVoucher(tenantId, { courseId, code: "a" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createVoucher(tenantId, {
        courseId,
        expiresAt: new Date(Date.now() - 60_000),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    prisma.course.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.createVoucher(tenantId, { courseId: "other-tenant-course" }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("creates a batch of independent full-course codes linked by batchId", async () => {
    const result = await service.createVoucherBatch(tenantId, {
      courseId,
      count: 3,
      maxUses: 1,
      expiresAt: future,
    });

    expect(result.vouchers).toHaveLength(3);
    const codes = result.vouchers.map((item) => item.code);
    expect(new Set(codes).size).toBe(3);
    expect(result.batchId).toEqual(expect.any(String));
    const createArgs = prisma.voucher.create.mock.calls.map(
      (call: any[]) => call[0].data,
    );
    expect(createArgs).toHaveLength(3);
    for (const [index, data] of createArgs.entries()) {
      expect(data).toEqual(
        expect.objectContaining({
          tenantId,
          courseId,
          discountType: "PERCENTAGE",
          discountValue: 100,
          maxUses: 1,
          expiresAt: future,
          metadata: expect.objectContaining({
            purpose: "course-access",
            batchId: result.batchId,
            batchIndex: index + 1,
          }),
        }),
      );
      expect(data.codeHash).toBe(sha256(codes[index]));
    }
  });

  it("rejects batch counts outside 1..100", async () => {
    await expect(
      service.createVoucherBatch(tenantId, { courseId, count: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createVoucherBatch(tenantId, { courseId, count: 101 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createVoucherBatch(tenantId, { courseId, count: 2.5 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
