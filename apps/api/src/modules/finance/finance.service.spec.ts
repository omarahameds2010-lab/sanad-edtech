import { BadRequestException, NotFoundException } from "@nestjs/common";
import { FinanceService } from "./finance.service";

function buildPrisma() {
  return {
    ledgerEntry: {
      groupBy: jest.fn(),
      aggregate: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    payment: { count: jest.fn() },
    order: { findMany: jest.fn() },
    refund: { findMany: jest.fn(), findFirst: jest.fn() },
  };
}

function ledgerRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "entry-1",
    tenantId: "tenant-1",
    paymentId: "payment-1",
    orderId: "order-1",
    refundId: null,
    accountCode: "CUSTOMER_CLEARING",
    entryType: "CREDIT",
    amountMinor: 80000n,
    currency: "EGP",
    reference: "payment:payment-1",
    metadata: null,
    createdAt: new Date("2026-12-02T10:00:00.000Z"),
    payment: {
      id: "payment-1",
      provider: "paymob",
      providerTransactionId: "txn-1",
      status: "PAID",
      order: {
        id: "order-1",
        number: "ORD-1",
        items: [
          {
            name: "كورس العربية",
            resourceType: "course",
            resourceId: "course-1",
          },
        ],
      },
    },
    ...overrides,
  };
}

describe("FinanceService", () => {
  let prisma: ReturnType<typeof buildPrisma>;
  let service: FinanceService;

  beforeEach(() => {
    prisma = buildPrisma();
    service = new FinanceService(prisma as any);
  });

  describe("getOverview", () => {
    beforeEach(() => {
      prisma.ledgerEntry.findMany.mockResolvedValue([]);
    });

    it("derives the totals from the clearing ledger entries", async () => {
      prisma.ledgerEntry.groupBy.mockResolvedValue([
        {
          entryType: "CREDIT",
          _sum: { amountMinor: 80000n },
          _count: { _all: 2 },
        },
        {
          entryType: "DEBIT",
          _sum: { amountMinor: 5000n },
          _count: { _all: 1 },
        },
      ]);
      prisma.payment.count.mockResolvedValue(2);
      prisma.ledgerEntry.aggregate.mockResolvedValue({
        _min: { createdAt: new Date("2026-06-05T00:00:00.000Z") },
        _max: { createdAt: new Date("2026-12-10T00:00:00.000Z") },
      });

      const overview = await service.getOverview("tenant-1", "2026-12");

      expect(overview.period.key).toBe("2026-12");
      expect(overview.totals).toEqual({
        collectedMinor: "80000",
        refundedMinor: "5000",
        netAfterRefundsMinor: "75000",
        captureCount: 2,
        refundCount: 1,
      });
      expect(overview.pendingGatewayConfirmation).toBe(2);
      expect(overview.hasActivity).toBe(true);
      expect(overview.availablePeriods[0]).toBe("2026-12");
      expect(overview.availablePeriods).toContain("2026-06");
    });

    it("counts distinct paying students from the captures", async () => {
      prisma.ledgerEntry.groupBy.mockResolvedValue([]);
      prisma.payment.count.mockResolvedValue(0);
      prisma.ledgerEntry.aggregate.mockResolvedValue({
        _min: { createdAt: null },
        _max: { createdAt: null },
      });
      prisma.ledgerEntry.findMany.mockResolvedValue([
        { payment: { userId: "student-1" } },
        { payment: { userId: "student-1" } },
        { payment: { userId: "student-2" } },
        { payment: null },
      ]);

      const overview = await service.getOverview("tenant-1", "2026-12");

      expect(overview.payingStudents).toBe(2);
      expect(prisma.ledgerEntry.findMany.mock.calls[0][0].where).toMatchObject({
        tenantId: "tenant-1",
        accountCode: "CUSTOMER_CLEARING",
        entryType: "CREDIT",
      });
    });

    it("never invents commission, balances or payouts", async () => {
      prisma.ledgerEntry.groupBy.mockResolvedValue([]);
      prisma.payment.count.mockResolvedValue(0);
      prisma.ledgerEntry.aggregate.mockResolvedValue({
        _min: { createdAt: null },
        _max: { createdAt: null },
      });

      const overview = await service.getOverview("tenant-1", "2026-12");

      expect(overview.commission).toEqual({ recorded: false });
      expect(overview.balances).toEqual({ tracked: false });
      expect(overview.nextPayout).toBeNull();
      expect(overview.hasActivity).toBe(false);
      expect(overview.availablePeriods).toEqual(["2026-12"]);
      expect(overview.totals.netAfterRefundsMinor).toBe("0");
    });

    it("counts only the tenant's own rows", async () => {
      prisma.ledgerEntry.groupBy.mockResolvedValue([]);
      prisma.payment.count.mockResolvedValue(0);
      prisma.ledgerEntry.aggregate.mockResolvedValue({
        _min: { createdAt: null },
        _max: { createdAt: null },
      });

      await service.getOverview("tenant-1", "2026-12");

      expect(prisma.ledgerEntry.groupBy.mock.calls[0][0].where).toMatchObject({
        tenantId: "tenant-1",
        accountCode: "CUSTOMER_CLEARING",
      });
      expect(prisma.payment.count.mock.calls[0][0].where).toMatchObject({
        tenantId: "tenant-1",
      });
    });

    it("rejects a malformed period", async () => {
      await expect(
        service.getOverview("tenant-1", "2026-13"),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("getTransactions", () => {
    beforeEach(() => {
      prisma.ledgerEntry.groupBy.mockResolvedValue([
        {
          entryType: "CREDIT",
          _sum: { amountMinor: 160000n },
          _count: { _all: 2 },
        },
      ]);
      prisma.refund.findMany.mockResolvedValue([]);
    });

    it("maps ledger entries to statement rows and paginates with a cursor", async () => {
      prisma.ledgerEntry.findMany.mockResolvedValue([
        ledgerRow(),
        ledgerRow({
          id: "entry-2",
          entryType: "DEBIT",
          amountMinor: 5000n,
          refundId: "refund-1",
          createdAt: new Date("2026-12-01T09:00:00.000Z"),
        }),
        ledgerRow({
          id: "entry-3",
          createdAt: new Date("2026-11-30T09:00:00.000Z"),
        }),
      ]);

      const page = await service.getTransactions("tenant-1", {
        period: "2026-12",
        limit: "2",
      });

      expect(page.rows).toHaveLength(2);
      expect(page.rows[0]).toMatchObject({
        id: "entry-1",
        kind: "CAPTURE",
        direction: "IN",
        amountMinor: "80000",
        orderNumber: "ORD-1",
        provider: "paymob",
        courseNames: ["كورس العربية"],
      });
      expect(page.rows[1]).toMatchObject({
        id: "entry-2",
        kind: "REFUND",
        direction: "OUT",
      });
      expect(page.nextCursor).not.toBeNull();

      // The next page continues strictly after the last returned row.
      prisma.ledgerEntry.findMany.mockResolvedValue([]);
      await service.getTransactions("tenant-1", {
        period: "2026-12",
        limit: "2",
        cursor: page.nextCursor!,
      });
      const where = prisma.ledgerEntry.findMany.mock.calls[1][0].where;
      expect(JSON.stringify(where)).toContain("2026-12-01T09:00:00.000Z");
    });

    it("filters by state without losing the tenant scope", async () => {
      prisma.ledgerEntry.findMany.mockResolvedValue([]);

      await service.getTransactions("tenant-1", {
        period: "2026-12",
        state: "refunded",
      });

      const where = prisma.ledgerEntry.groupBy.mock.calls[0][0].where;
      expect(where).toMatchObject({
        tenantId: "tenant-1",
        entryType: "DEBIT",
        accountCode: "CUSTOMER_CLEARING",
      });
    });

    it("searches order numbers and item names through the order table", async () => {
      prisma.order.findMany.mockResolvedValue([{ id: "order-1" }]);
      prisma.ledgerEntry.findMany.mockResolvedValue([]);

      await service.getTransactions("tenant-1", {
        period: "2026-12",
        q: "ORD",
      });

      expect(prisma.order.findMany.mock.calls[0][0].where).toMatchObject({
        tenantId: "tenant-1",
      });
      expect(
        prisma.ledgerEntry.findMany.mock.calls[0][0].where.orderId,
      ).toEqual({
        in: ["order-1"],
      });
    });

    it("filters by amount range in minor units", async () => {
      prisma.ledgerEntry.findMany.mockResolvedValue([]);

      await service.getTransactions("tenant-1", {
        period: "2026-12",
        minMinor: "10000",
        maxMinor: "90000",
      });

      const where = prisma.ledgerEntry.groupBy.mock.calls[0][0].where;
      expect(where.amountMinor).toEqual({ gte: 10000n, lte: 90000n });
    });

    it("rejects malformed or inverted amount ranges", async () => {
      await expect(
        service.getTransactions("tenant-1", {
          period: "2026-12",
          minMinor: "12.5",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.getTransactions("tenant-1", {
          period: "2026-12",
          minMinor: "900",
          maxMinor: "100",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("rejects an unknown state and a malformed cursor", async () => {
      await expect(
        service.getTransactions("tenant-1", { period: "2026-12", state: "x" }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.getTransactions("tenant-1", {
          period: "2026-12",
          cursor: "not-a-cursor",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("getCourseBreakdown", () => {
    it("attributes each entry to course items in proportion to their totals", async () => {
      prisma.ledgerEntry.findMany.mockResolvedValue([
        {
          id: "e1",
          entryType: "CREDIT",
          amountMinor: 10000n,
          orderId: "order-1",
        },
        {
          id: "e2",
          entryType: "CREDIT",
          amountMinor: 5000n,
          orderId: "order-2",
        },
        {
          id: "e3",
          entryType: "DEBIT",
          amountMinor: 3000n,
          orderId: "order-1",
        },
        {
          id: "e4",
          entryType: "CREDIT",
          amountMinor: 700n,
          orderId: null,
        },
      ]);
      prisma.order.findMany.mockResolvedValue([
        {
          id: "order-1",
          items: [
            {
              name: "كورس أ",
              resourceType: "course",
              resourceId: "course-a",
              totalMinor: 6000n,
            },
            {
              name: "كورس ب",
              resourceType: "course",
              resourceId: "course-b",
              totalMinor: 2000n,
            },
            {
              name: "كتاب",
              resourceType: "book",
              resourceId: "book-1",
              totalMinor: 2000n,
            },
          ],
        },
        {
          id: "order-2",
          items: [
            {
              name: "كورس أ",
              resourceType: "course",
              resourceId: "course-a",
              totalMinor: 5000n,
            },
          ],
        },
      ]);

      const result = await service.getCourseBreakdown("tenant-1", "2026-12");

      // order-1 weights are 6000 + 2000 = 8000 over course items only.
      // 10000 capture: a = 7500, b = 2500 (exact).
      // 3000 refund:    a = 2250, b = 750.
      const courseA = result.rows.find((row) => row.courseId === "course-a")!;
      const courseB = result.rows.find((row) => row.courseId === "course-b")!;
      expect(courseA).toMatchObject({
        collectedMinor: "12500",
        refundedMinor: "2250",
        netMinor: "10250",
      });
      expect(courseB).toMatchObject({
        collectedMinor: "2500",
        refundedMinor: "750",
        netMinor: "1750",
      });
      expect(result.unattributed).toEqual({
        collectedMinor: "700",
        refundedMinor: "0",
      });
      // Rows are sorted by net, and the parts always sum to the ledger.
      expect(result.rows[0].courseId).toBe("course-a");
      expect(result.lineCount).toBe(4);
      expect(result.truncated).toBe(false);
      expect(result.method).toBe("proportional-order-items");
      expect(prisma.order.findMany.mock.calls[0][0].where).toMatchObject({
        tenantId: "tenant-1",
      });
    });

    it("keeps the sum exact when a split does not divide evenly", async () => {
      prisma.ledgerEntry.findMany.mockResolvedValue([
        {
          id: "e1",
          entryType: "CREDIT",
          amountMinor: 100n,
          orderId: "order-1",
        },
      ]);
      prisma.order.findMany.mockResolvedValue([
        {
          id: "order-1",
          items: [
            {
              name: "كورس ب",
              resourceType: "course",
              resourceId: "course-b",
              totalMinor: 1n,
            },
            {
              name: "كورس أ",
              resourceType: "course",
              resourceId: "course-a",
              totalMinor: 2n,
            },
          ],
        },
      ]);

      const result = await service.getCourseBreakdown("tenant-1", "2026-12");

      const total = result.rows.reduce(
        (sum, row) => sum + BigInt(row.collectedMinor),
        0n,
      );
      expect(total).toBe(100n);
      // The largest item absorbs the remainder: 100*2/3 = 66, then 34.
      const courseA = result.rows.find((row) => row.courseId === "course-a")!;
      const courseB = result.rows.find((row) => row.courseId === "course-b")!;
      expect(courseA.collectedMinor).toBe("66");
      expect(courseB.collectedMinor).toBe("34");
    });

    it("reports every entry as unattributed when orders carry no course", async () => {
      prisma.ledgerEntry.findMany.mockResolvedValue([
        {
          id: "e1",
          entryType: "CREDIT",
          amountMinor: 900n,
          orderId: "order-1",
        },
      ]);
      prisma.order.findMany.mockResolvedValue([
        {
          id: "order-1",
          items: [
            {
              name: "اشتراك شهري",
              resourceType: "subscription",
              resourceId: "sub-1",
              totalMinor: 900n,
            },
          ],
        },
      ]);

      const result = await service.getCourseBreakdown("tenant-1", "2026-12");

      expect(result.rows).toEqual([]);
      expect(result.unattributed).toEqual({
        collectedMinor: "900",
        refundedMinor: "0",
      });
    });
  });

  describe("getTrend", () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it("returns one real month per bucket, oldest first", async () => {
      jest.useFakeTimers().setSystemTime(new Date("2026-12-06T12:00:00.000Z"));
      prisma.ledgerEntry.groupBy.mockResolvedValue([
        { entryType: "CREDIT", _sum: { amountMinor: 10000n } },
        { entryType: "DEBIT", _sum: { amountMinor: 2500n } },
      ]);

      const trend = await service.getTrend("tenant-1", "3");

      expect(trend.months.map((month) => month.key)).toEqual([
        "2026-10",
        "2026-11",
        "2026-12",
      ]);
      expect(trend.months[2]).toEqual({
        key: "2026-12",
        collectedMinor: "10000",
        refundedMinor: "2500",
        netMinor: "7500",
      });
      expect(prisma.ledgerEntry.groupBy).toHaveBeenCalledTimes(3);
      expect(prisma.ledgerEntry.groupBy.mock.calls[0][0].where).toMatchObject({
        tenantId: "tenant-1",
        accountCode: "CUSTOMER_CLEARING",
      });
    });

    it("clamps the requested window", async () => {
      prisma.ledgerEntry.groupBy.mockResolvedValue([]);
      const trend = await service.getTrend("tenant-1", "99");
      expect(trend.months).toHaveLength(12);
    });
  });

  describe("getTransaction", () => {
    it("returns the ledger derivation behind one line", async () => {
      prisma.ledgerEntry.findFirst.mockResolvedValue(
        ledgerRow({
          payment: {
            id: "payment-1",
            provider: "paymob",
            providerTransactionId: "txn-1",
            status: "PAID",
            createdAt: new Date("2026-12-02T09:59:00.000Z"),
            order: {
              id: "order-1",
              number: "ORD-1",
              items: [
                {
                  name: "كورس العربية",
                  totalMinor: 80000n,
                  resourceType: "course",
                },
              ],
            },
          },
        }),
      );
      prisma.ledgerEntry.findMany.mockResolvedValue([
        {
          id: "entry-1",
          accountCode: "PLATFORM_RECEIVABLE",
          entryType: "DEBIT",
          amountMinor: 80000n,
          currency: "EGP",
          reference: "payment:payment-1",
        },
        {
          id: "entry-2",
          accountCode: "CUSTOMER_CLEARING",
          entryType: "CREDIT",
          amountMinor: 80000n,
          currency: "EGP",
          reference: "payment:payment-1",
        },
      ]);
      prisma.refund.findFirst.mockResolvedValue(null);

      const detail = await service.getTransaction("tenant-1", "entry-1");

      expect(detail.row).toMatchObject({ id: "entry-1", kind: "CAPTURE" });
      expect(detail.entries).toHaveLength(2);
      expect(detail.entries[0]).toMatchObject({
        accountCode: "PLATFORM_RECEIVABLE",
        entryType: "DEBIT",
        amountMinor: "80000",
      });
      expect(detail.order?.number).toBe("ORD-1");
      expect(detail.payment?.providerTransactionId).toBe("txn-1");
      expect(detail.refund).toBeNull();
      expect(detail.commission).toEqual({ recorded: false });
      expect(prisma.ledgerEntry.findMany.mock.calls[0][0].where).toMatchObject({
        tenantId: "tenant-1",
        paymentId: "payment-1",
        refundId: null,
      });
    });

    it("never returns another tenant's line", async () => {
      prisma.ledgerEntry.findFirst.mockResolvedValue(null);

      await expect(
        service.getTransaction("tenant-1", "entry-other"),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.ledgerEntry.findFirst.mock.calls[0][0].where).toEqual({
        id: "entry-other",
        tenantId: "tenant-1",
      });
    });
  });
});
