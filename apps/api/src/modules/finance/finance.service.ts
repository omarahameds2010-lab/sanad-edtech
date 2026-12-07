import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { LedgerEntryType, Prisma } from "@prisma/client";
import { PrismaService } from "../tenants/prisma.service";
import {
  FinancePeriod,
  currentPeriod,
  listPeriodKeys,
  resolvePeriod,
  shiftPeriod,
} from "./finance-period";

/**
 * Read-only teacher finance statement.
 *
 * Source of truth is the ledger (`ledger_entries`), never a counter: the
 * clearing account carries one CREDIT per captured payment and one DEBIT per
 * settled refund. Commission, pending/available balances, payouts and sealed
 * statements are NOT recorded anywhere yet, so this service reports them as
 * not tracked instead of inventing numbers.
 */

const CLEARING_ACCOUNT = "CUSTOMER_CLEARING";
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
// Upper bound for the per-course attribution scan of one month.
const BREAKDOWN_SCAN_CAP = 5000;
// A payment that exists but has not been confirmed by the gateway yet.
const GATEWAY_PENDING_STATUSES = ["CREATED", "PENDING", "PROCESSING"] as const;

/** Compare digit-string minor amounts without losing precision. */
function toMinorComparison(a: string, b: string): number {
  const left = BigInt(a);
  const right = BigInt(b);
  return left === right ? 0 : left > right ? 1 : -1;
}

export interface FinanceTotals {
  collectedMinor: string;
  refundedMinor: string;
  netAfterRefundsMinor: string;
  captureCount: number;
  refundCount: number;
}

export interface FinanceOverview {
  period: { key: string; start: string; end: string };
  currency: string;
  asOf: string;
  totals: FinanceTotals;
  /** Distinct students with at least one capture in the period. */
  payingStudents: number;
  /** Commission is a product decision but is not recorded in the ledger yet. */
  commission: { recorded: false };
  /** Pending / available / paid-out states need availability + payout records. */
  balances: { tracked: false };
  nextPayout: null;
  pendingGatewayConfirmation: number;
  availablePeriods: string[];
  hasActivity: boolean;
}

export interface FinanceTransactionRow {
  id: string;
  occurredAt: string;
  kind: "CAPTURE" | "REFUND";
  direction: "IN" | "OUT";
  amountMinor: string;
  currency: string;
  description: string;
  courseNames: string[];
  orderNumber: string | null;
  paymentId: string | null;
  provider: string | null;
  providerTransactionId: string | null;
  paymentStatus: string | null;
  refundReason: string | null;
}

export interface FinanceTransactionsPage {
  period: { key: string; start: string; end: string };
  currency: string;
  asOf: string;
  rows: FinanceTransactionRow[];
  nextCursor: string | null;
  totals: FinanceTotals;
}

export interface FinanceTransactionsQuery {
  period?: string;
  state?: string;
  courseId?: string;
  q?: string;
  /** Amount range in minor units (piastres), inclusive. */
  minMinor?: string;
  maxMinor?: string;
  cursor?: string;
  limit?: string | number;
}

export interface FinanceTrendMonth {
  key: string;
  collectedMinor: string;
  refundedMinor: string;
  netMinor: string;
}

export interface FinanceTrend {
  currency: string;
  asOf: string;
  months: FinanceTrendMonth[];
}

export interface FinanceCourseBreakdownRow {
  courseId: string | null;
  courseName: string;
  collectedMinor: string;
  refundedMinor: string;
  netMinor: string;
  movements: number;
}

export interface FinanceCourseBreakdown {
  period: { key: string; start: string; end: string };
  currency: string;
  asOf: string;
  rows: FinanceCourseBreakdownRow[];
  /** Entries whose order has no course item to attribute them to. */
  unattributed: { collectedMinor: string; refundedMinor: string };
  /** Entries examined; `truncated` means the scan cap was hit. */
  lineCount: number;
  truncated: boolean;
  method: "proportional-order-items";
}

export interface FinanceEntryLine {
  id: string;
  accountCode: string;
  entryType: "DEBIT" | "CREDIT";
  amountMinor: string;
  currency: string;
  reference: string | null;
}

export interface FinanceTransactionDetail {
  row: FinanceTransactionRow;
  /** Every ledger line in the same capture/refund group (the derivation). */
  entries: FinanceEntryLine[];
  order: {
    number: string;
    items: Array<{ name: string; totalMinor: string }>;
  } | null;
  payment: {
    provider: string;
    providerTransactionId: string | null;
    status: string;
    createdAt: string;
  } | null;
  refund: {
    status: string;
    reason: string | null;
    createdAt: string;
  } | null;
  /** Commission is not recorded in the ledger yet. */
  commission: { recorded: false };
}

type EntryTypeGroup = {
  entryType: LedgerEntryType;
  _sum: { amountMinor: bigint | null };
  _count: { _all: number };
};

type EntryTypeSum = {
  entryType: LedgerEntryType;
  _sum: { amountMinor: bigint | null };
};

function encodeCursor(entry: { createdAt: Date; id: string }): string {
  return Buffer.from(
    `${entry.createdAt.toISOString()}|${entry.id}`,
    "utf8",
  ).toString("base64url");
}

function decodeCursor(raw: string): { createdAt: Date; id: string } {
  let decoded = "";
  try {
    decoded = Buffer.from(raw, "base64url").toString("utf8");
  } catch {
    decoded = "";
  }
  const [iso, id] = decoded.split("|");
  const createdAt = new Date(iso ?? "");
  if (!id || Number.isNaN(createdAt.getTime())) {
    throw new BadRequestException("cursor غير صالح");
  }
  return { createdAt, id };
}

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(
    tenantId: string,
    periodInput?: string,
  ): Promise<FinanceOverview> {
    const period = this.requirePeriod(periodInput);
    const periodWhere: Prisma.LedgerEntryWhereInput = {
      tenantId,
      accountCode: CLEARING_ACCOUNT,
      createdAt: { gte: period.start, lt: period.end },
    };

    const [groups, pendingGatewayConfirmation, range, captures] =
      await Promise.all([
        this.prisma.ledgerEntry.groupBy({
          by: ["entryType"],
          where: periodWhere,
          _sum: { amountMinor: true },
          _count: { _all: true },
        }),
        this.prisma.payment.count({
          where: {
            tenantId,
            status: { in: [...GATEWAY_PENDING_STATUSES] },
            createdAt: { gte: period.start, lt: period.end },
          },
        }),
        this.prisma.ledgerEntry.aggregate({
          where: { tenantId, accountCode: CLEARING_ACCOUNT },
          _min: { createdAt: true },
          _max: { createdAt: true },
        }),
        this.prisma.ledgerEntry.findMany({
          where: { ...periodWhere, entryType: "CREDIT" },
          select: { payment: { select: { userId: true } } },
          distinct: ["paymentId"],
        }),
      ]);

    const payingStudents = new Set(
      captures
        .map((entry) => entry.payment?.userId)
        .filter((userId): userId is string => Boolean(userId)),
    ).size;

    const totals = this.totalsFromGroups(groups as EntryTypeGroup[]);
    const periods = new Set<string>(
      range._min.createdAt && range._max.createdAt
        ? listPeriodKeys(range._min.createdAt, range._max.createdAt)
        : [],
    );
    periods.add(period.key);
    const availablePeriods = [...periods].sort().reverse();

    return {
      period: this.periodPayload(period),
      currency: "EGP",
      asOf: new Date().toISOString(),
      totals,
      payingStudents,
      commission: { recorded: false },
      balances: { tracked: false },
      nextPayout: null,
      pendingGatewayConfirmation,
      availablePeriods,
      hasActivity: groups.length > 0,
    };
  }

  async getTransactions(
    tenantId: string,
    query: FinanceTransactionsQuery,
  ): Promise<FinanceTransactionsPage> {
    const period = this.requirePeriod(query.period);
    const limit = this.normalizeLimit(query.limit);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;

    const filterWhere: Prisma.LedgerEntryWhereInput = {
      tenantId,
      accountCode: CLEARING_ACCOUNT,
      createdAt: { gte: period.start, lt: period.end },
    };

    const state = query.state?.trim();
    if (state === "received") filterWhere.entryType = "CREDIT";
    else if (state === "refunded") filterWhere.entryType = "DEBIT";
    else if (state && state !== "all") {
      throw new BadRequestException("state غير مدعوم");
    }

    const minMinor = this.parseMinorQuery(query.minMinor, "minMinor");
    const maxMinor = this.parseMinorQuery(query.maxMinor, "maxMinor");
    if (minMinor !== null && maxMinor !== null && minMinor > maxMinor) {
      throw new BadRequestException("minMinor أكبر من maxMinor");
    }
    if (minMinor !== null || maxMinor !== null) {
      filterWhere.amountMinor = {
        ...(minMinor !== null ? { gte: minMinor } : {}),
        ...(maxMinor !== null ? { lte: maxMinor } : {}),
      };
    }

    const orderFilters: Prisma.OrderWhereInput[] = [];
    if (query.courseId) {
      orderFilters.push({
        items: { some: { resourceType: "course", resourceId: query.courseId } },
      });
    }
    const search = query.q?.trim();
    if (search) {
      orderFilters.push({
        OR: [
          { number: { contains: search, mode: "insensitive" } },
          {
            items: {
              some: { name: { contains: search, mode: "insensitive" } },
            },
          },
        ],
      });
    }
    if (orderFilters.length > 0) {
      const orders = await this.prisma.order.findMany({
        where: { tenantId, AND: orderFilters },
        select: { id: true },
        take: 500,
      });
      filterWhere.orderId = { in: orders.map((order) => order.id) };
    }

    const pageWhere: Prisma.LedgerEntryWhereInput = cursor
      ? {
          AND: [
            filterWhere,
            {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            },
          ],
        }
      : filterWhere;

    const [groups, entries] = await Promise.all([
      this.prisma.ledgerEntry.groupBy({
        by: ["entryType"],
        where: filterWhere,
        _sum: { amountMinor: true },
        _count: { _all: true },
      }),
      this.prisma.ledgerEntry.findMany({
        where: pageWhere,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1,
        include: {
          payment: {
            select: {
              id: true,
              provider: true,
              providerTransactionId: true,
              status: true,
              order: {
                select: {
                  id: true,
                  number: true,
                  items: {
                    select: {
                      name: true,
                      resourceType: true,
                      resourceId: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    const page = entries.slice(0, limit);
    const refundIds = page
      .map((entry) => entry.refundId)
      .filter((id): id is string => Boolean(id));
    const refunds =
      refundIds.length > 0
        ? await this.prisma.refund.findMany({
            where: { tenantId, id: { in: refundIds } },
            select: { id: true, reason: true },
          })
        : [];
    const refundReasonById = new Map(
      refunds.map((refund) => [refund.id, refund.reason]),
    );

    const rows = page.map((entry) =>
      this.mapRow(entry, refundReasonById.get(entry.refundId ?? "") ?? null),
    );

    return {
      period: this.periodPayload(period),
      currency: "EGP",
      asOf: new Date().toISOString(),
      rows,
      nextCursor:
        entries.length > limit ? encodeCursor(page[page.length - 1]) : null,
      totals: this.totalsFromGroups(groups as EntryTypeGroup[]),
    };
  }

  /**
   * Where the period's money came from, per course.
   *
   * Every clearing entry belongs to an order; the order's items carry course
   * names and their own totals. An entry is split across course items in
   * proportion to those totals (integer math, the remainder goes to the
   * largest item so the parts always sum back to the entry amount). This is
   * an attribution of real ledger amounts, not a new money figure.
   */
  async getCourseBreakdown(
    tenantId: string,
    periodInput?: string,
  ): Promise<FinanceCourseBreakdown> {
    const period = this.requirePeriod(periodInput);
    const entries = await this.prisma.ledgerEntry.findMany({
      where: {
        tenantId,
        accountCode: CLEARING_ACCOUNT,
        createdAt: { gte: period.start, lt: period.end },
      },
      orderBy: { createdAt: "asc" },
      take: BREAKDOWN_SCAN_CAP,
      select: {
        id: true,
        entryType: true,
        amountMinor: true,
        orderId: true,
      },
    });
    const truncated = entries.length === BREAKDOWN_SCAN_CAP;

    const orderIds = [
      ...new Set(
        entries
          .map((entry) => entry.orderId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const orders =
      orderIds.length > 0
        ? await this.prisma.order.findMany({
            where: { tenantId, id: { in: orderIds } },
            select: {
              id: true,
              items: {
                select: {
                  name: true,
                  resourceType: true,
                  resourceId: true,
                  totalMinor: true,
                },
              },
            },
          })
        : [];
    const itemsByOrder = new Map(
      orders.map((order) => [order.id, order.items]),
    );

    type Bucket = {
      courseId: string | null;
      courseName: string;
      collected: bigint;
      refunded: bigint;
      movements: number;
    };
    const buckets = new Map<string, Bucket>();
    const unattributed = { collected: 0n, refunded: 0n };

    const bucketFor = (courseId: string | null, courseName: string) => {
      const key = courseId ?? "unattributed";
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          courseId,
          courseName,
          collected: 0n,
          refunded: 0n,
          movements: 0,
        };
        buckets.set(key, bucket);
      }
      return bucket;
    };

    for (const entry of entries) {
      const items = entry.orderId
        ? (itemsByOrder.get(entry.orderId) ?? [])
        : [];
      const courseItems = items.filter(
        (item) => item.resourceType === "course",
      );
      const weightsTotal = courseItems.reduce(
        (sum, item) => sum + item.totalMinor,
        0n,
      );

      if (courseItems.length === 0 || weightsTotal <= 0n) {
        if (entry.entryType === "CREDIT")
          unattributed.collected += entry.amountMinor;
        else unattributed.refunded += entry.amountMinor;
        continue;
      }

      // Largest item first absorbs the rounding remainder.
      const sorted = [...courseItems].sort((a, b) =>
        a.totalMinor === b.totalMinor
          ? a.resourceId.localeCompare(b.resourceId)
          : a.totalMinor > b.totalMinor
            ? -1
            : 1,
      );
      let allocated = 0n;
      sorted.forEach((item, index) => {
        const share =
          index === sorted.length - 1
            ? entry.amountMinor - allocated
            : (entry.amountMinor * item.totalMinor) / weightsTotal;
        allocated += share;
        const bucket = bucketFor(item.resourceId, item.name);
        if (entry.entryType === "CREDIT") bucket.collected += share;
        else bucket.refunded += share;
        bucket.movements += 1;
      });
    }

    const rows = [...buckets.values()]
      .map((bucket): FinanceCourseBreakdownRow => ({
        courseId: bucket.courseId,
        courseName: bucket.courseName,
        collectedMinor: bucket.collected.toString(),
        refundedMinor: bucket.refunded.toString(),
        netMinor: (bucket.collected - bucket.refunded).toString(),
        movements: bucket.movements,
      }))
      .sort(
        (a, b) =>
          toMinorComparison(b.netMinor, a.netMinor) ||
          a.courseName.localeCompare(b.courseName, "ar"),
      );

    return {
      period: this.periodPayload(period),
      currency: "EGP",
      asOf: new Date().toISOString(),
      rows,
      unattributed: {
        collectedMinor: unattributed.collected.toString(),
        refundedMinor: unattributed.refunded.toString(),
      },
      lineCount: entries.length,
      truncated,
      method: "proportional-order-items",
    };
  }

  /**
   * Month-by-month movement for the last N Cairo months (oldest first).
   * One bounded aggregate per month keeps the row count flat.
   */
  async getTrend(
    tenantId: string,
    monthsInput?: string | number,
  ): Promise<FinanceTrend> {
    const parsed = Number(monthsInput);
    const months = Number.isFinite(parsed)
      ? Math.min(Math.max(Math.floor(parsed), 1), 12)
      : 6;
    const current = currentPeriod();
    const periods: FinancePeriod[] = [];
    for (let offset = months - 1; offset >= 0; offset -= 1) {
      periods.push(shiftPeriod(current, -offset));
    }

    const rows = await Promise.all(
      periods.map(async (period) => {
        const groups = await this.prisma.ledgerEntry.groupBy({
          by: ["entryType"],
          where: {
            tenantId,
            accountCode: CLEARING_ACCOUNT,
            createdAt: { gte: period.start, lt: period.end },
          },
          _sum: { amountMinor: true },
        });
        const { collected, refunded } = this.sumsFromGroups(
          groups as EntryTypeSum[],
        );
        return {
          key: period.key,
          collectedMinor: collected.toString(),
          refundedMinor: refunded.toString(),
          netMinor: (collected - refunded).toString(),
        };
      }),
    );

    return {
      currency: "EGP",
      asOf: new Date().toISOString(),
      months: rows,
    };
  }

  /**
   * Everything behind one statement line: the ledger entries that make the
   * number, the order items, the gateway reference and the refund record.
   */
  async getTransaction(
    tenantId: string,
    entryId: string,
  ): Promise<FinanceTransactionDetail> {
    const entry = await this.prisma.ledgerEntry.findFirst({
      where: { id: entryId, tenantId },
      include: {
        payment: {
          select: {
            id: true,
            provider: true,
            providerTransactionId: true,
            status: true,
            createdAt: true,
            order: {
              select: {
                id: true,
                number: true,
                items: {
                  select: {
                    name: true,
                    totalMinor: true,
                    resourceType: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!entry) {
      throw new NotFoundException("الحركة غير موجودة");
    }

    const [siblings, refund] = await Promise.all([
      entry.paymentId
        ? this.prisma.ledgerEntry.findMany({
            where: entry.refundId
              ? { tenantId, refundId: entry.refundId }
              : { tenantId, paymentId: entry.paymentId, refundId: null },
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              accountCode: true,
              entryType: true,
              amountMinor: true,
              currency: true,
              reference: true,
            },
          })
        : Promise.resolve([]),
      entry.refundId
        ? this.prisma.refund.findFirst({
            where: { id: entry.refundId, tenantId },
            select: { status: true, reason: true, createdAt: true },
          })
        : Promise.resolve(null),
    ]);

    const items = entry.payment?.order?.items ?? [];
    return {
      row: this.mapRow(entry, refund?.reason ?? null),
      entries: siblings.map((line) => ({
        id: line.id,
        accountCode: line.accountCode,
        entryType: line.entryType,
        amountMinor: line.amountMinor.toString(),
        currency: line.currency,
        reference: line.reference,
      })),
      order: entry.payment?.order
        ? {
            number: entry.payment.order.number,
            items: items.map((item) => ({
              name: item.name,
              totalMinor: item.totalMinor.toString(),
            })),
          }
        : null,
      payment: entry.payment
        ? {
            provider: entry.payment.provider,
            providerTransactionId: entry.payment.providerTransactionId,
            status: entry.payment.status,
            createdAt: entry.payment.createdAt.toISOString(),
          }
        : null,
      refund: refund
        ? {
            status: refund.status,
            reason: refund.reason,
            createdAt: refund.createdAt.toISOString(),
          }
        : null,
      commission: { recorded: false },
    };
  }

  private mapRow(
    entry: {
      id: string;
      createdAt: Date;
      entryType: LedgerEntryType;
      amountMinor: bigint;
      currency: string;
      paymentId: string | null;
      refundId: string | null;
      payment?: {
        provider: string;
        providerTransactionId: string | null;
        status: string;
        order?: {
          number: string;
          items: Array<{ name: string; resourceType: string }>;
        } | null;
      } | null;
    },
    refundReason: string | null,
  ): FinanceTransactionRow {
    const kind = entry.entryType === "CREDIT" ? "CAPTURE" : "REFUND";
    const items = entry.payment?.order?.items ?? [];
    const names = items.map((item) => item.name);
    const courseNames = [
      ...new Set(
        items
          .filter((item) => item.resourceType === "course")
          .map((item) => item.name),
      ),
    ];
    return {
      id: entry.id,
      occurredAt: entry.createdAt.toISOString(),
      kind,
      direction: kind === "CAPTURE" ? "IN" : "OUT",
      amountMinor: entry.amountMinor.toString(),
      currency: entry.currency,
      description:
        names.length > 0
          ? names.join(" · ")
          : kind === "CAPTURE"
            ? "دفعة من طالب"
            : "استرداد لطالب",
      courseNames,
      orderNumber: entry.payment?.order?.number ?? null,
      paymentId: entry.paymentId,
      provider: entry.payment?.provider ?? null,
      providerTransactionId: entry.payment?.providerTransactionId ?? null,
      paymentStatus: entry.payment?.status ?? null,
      refundReason,
    };
  }

  private requirePeriod(value?: string): FinancePeriod {
    const period = resolvePeriod(value);
    if (!period) {
      throw new BadRequestException("period يجب أن يكون بالصيغة YYYY-MM");
    }
    return period;
  }

  private normalizeLimit(value?: string | number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_PAGE_SIZE;
    return Math.min(Math.floor(parsed), MAX_PAGE_SIZE);
  }

  /** Optional non-negative minor-unit query value. */
  private parseMinorQuery(
    value: string | undefined,
    name: string,
  ): bigint | null {
    const trimmed = value?.trim();
    if (!trimmed) return null;
    if (!/^\d+$/.test(trimmed)) {
      throw new BadRequestException(`${name} لازم يكون رقم صحيح بالقرش`);
    }
    return BigInt(trimmed);
  }

  private periodPayload(period: FinancePeriod) {
    return {
      key: period.key,
      start: period.start.toISOString(),
      end: period.end.toISOString(),
    };
  }

  private sumsFromGroups(groups: EntryTypeSum[]): {
    collected: bigint;
    refunded: bigint;
  } {
    let collected = 0n;
    let refunded = 0n;
    for (const group of groups) {
      const sum = group._sum.amountMinor ?? 0n;
      if (group.entryType === "CREDIT") collected += sum;
      else refunded += sum;
    }
    return { collected, refunded };
  }

  private totalsFromGroups(groups: EntryTypeGroup[]): FinanceTotals {
    const { collected, refunded } = this.sumsFromGroups(groups);
    let captureCount = 0;
    let refundCount = 0;
    for (const group of groups) {
      if (group.entryType === "CREDIT") captureCount += group._count._all;
      else refundCount += group._count._all;
    }
    return {
      collectedMinor: collected.toString(),
      refundedMinor: refunded.toString(),
      netAfterRefundsMinor: (collected - refunded).toString(),
      captureCount,
      refundCount,
    };
  }
}
