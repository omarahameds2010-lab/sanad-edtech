import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../../../tenants/prisma.service";
import { applyTenantContext } from "../../../../common/prisma/tenant-context";
import { ensureCourseEnrollment } from "../../../../common/enrollments/ensure-course-enrollment";
import { EntitlementsService } from "../../../entitlements/entitlements.service";
import { OutboxService } from "../../../outbox/outbox.service";
import {
  PaymentProvider,
  ProviderCapabilities,
  CreateProviderPaymentInput,
  CreateProviderPaymentResult,
  GetProviderPaymentStatusInput,
  ProviderPaymentStatus,
  VerifyProviderPaymentInput,
  VerifyWebhookInput,
  VerifiedWebhookResult,
} from "../payment-provider.interface";
import { Voucher } from "@prisma/client";
import * as crypto from "crypto";
import {
  VOUCHER_BATCH_LIMIT,
  VOUCHER_MAX_USES_LIMIT,
  generateVoucherCode,
  isValidCustomVoucherCode,
  normalizeVoucherCode,
} from "./voucher-code";

export interface IssuedVoucher {
  voucher: Voucher;
  code: string;
}

export interface CreateVoucherInput {
  courseId: string;
  code?: string;
  maxUses?: number;
  expiresAt?: Date;
  metadata?: Record<string, any>;
}

export interface CreateVoucherBatchInput {
  courseId: string;
  count: number;
  maxUses?: number;
  expiresAt?: Date;
  metadata?: Record<string, any>;
}

export interface CreateVoucherBatchResult {
  batchId: string;
  vouchers: IssuedVoucher[];
}

@Injectable()
export class VoucherProvider implements PaymentProvider {
  readonly name = "voucher";
  readonly capabilities: ProviderCapabilities = {
    cards: false,
    wallets: false,
    bankTransfer: false,
    instantPayment: false,
    refunds: false,
    partialRefunds: false,
    webhooks: false,
    hostedCheckout: false,
  };

  constructor(
    private prisma: PrismaService,
    private entitlementsService: EntitlementsService,
    private outboxService: OutboxService,
  ) {}

  async createPayment(
    input: CreateProviderPaymentInput,
  ): Promise<CreateProviderPaymentResult> {
    return {
      success: false,
      errorCode: "INVALID_OPERATION",
      errorMessage: "Use redeemVoucher method for voucher payments",
    };
  }

  async redeemVoucher(
    tenantId: string,
    userId: string,
    code: string,
    courseId?: string,
    metadata?: Record<string, any>,
  ): Promise<{
    success: boolean;
    voucher?: Voucher;
    entitlements?: any[];
    errorCode?: string;
    errorMessage?: string;
  }> {
    const voucher = await this.findVoucherByCode(tenantId, code);

    if (!voucher) {
      return {
        success: false,
        errorCode: "VOUCHER_NOT_FOUND",
        errorMessage: "Invalid voucher code",
      };
    }

    const existingRedemption = await this.prisma.voucherRedemption.findUnique({
      where: { voucherId_userId: { voucherId: voucher.id, userId } },
    });

    // Checkout crash-resume (bundle C): the same checkout attempt already
    // redeemed this voucher and then died before its payment completed. The
    // redemption (and its grants) are committed — return success without
    // touching usedCount so the retry can finish the payment instead of
    // losing the voucher to ALREADY_REDEEMED.
    //
    // This check MUST run before validateVoucher: the crashed attempt already
    // consumed a use, so `usedCount >= maxUses` would reject the very retry
    // that is supposed to finish that checkout with VOUCHER_EXHAUSTED (the
    // first live smoke of this bundle caught the wrong ordering).
    if (existingRedemption) {
      const existingIntentId = (existingRedemption.metadata as any)?.intentId;
      const incomingIntentId = metadata?.intentId;
      if (
        existingIntentId &&
        incomingIntentId &&
        String(existingIntentId) === String(incomingIntentId)
      ) {
        return { success: true, voucher, entitlements: [] };
      }
    }

    const validationError = this.validateVoucher(voucher, courseId, userId);
    if (validationError) {
      return { success: false, ...validationError };
    }

    if (existingRedemption) {
      return {
        success: false,
        errorCode: "ALREADY_REDEEMED",
        errorMessage: "Voucher already redeemed by this user",
      };
    }

    let claimRejected: { errorCode: string; errorMessage: string } | null =
      null;
    let result: { voucher: Voucher; entitlements: any[] } | null = null;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        // Interactive tx clients are not auto-wrapped: set the RLS tenant
        // context for the whole transaction first.
        await applyTenantContext(tx, tenantId);

        // Claim one use atomically: the cap check lives in the UPDATE itself,
        // so two concurrent checkouts can never consume more than maxUses.
        const claimed = await tx.voucher.updateMany({
          where: {
            id: voucher.id,
            tenantId,
            disabledAt: null,
            usedCount: { lt: voucher.maxUses },
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
          data: { usedCount: { increment: 1 } },
        });
        if (claimed.count === 0) {
          claimRejected = {
            errorCode: "VOUCHER_EXHAUSTED",
            errorMessage: "Voucher usage limit reached",
          };
          return null;
        }

        const updatedVoucher: Voucher = {
          ...voucher,
          usedCount: voucher.usedCount + 1,
        };

        const redemption = await tx.voucherRedemption.create({
          data: {
            tenantId,
            voucherId: voucher.id,
            userId,
            metadata,
          },
        });

        let entitlements: any[] = [];
        if (voucher.courseId) {
          // A redeemed course voucher is a purchase-equivalent: write the
          // enrollment in the same transaction as the entitlement so the
          // student dashboard never misses a course they can already open.
          await ensureCourseEnrollment(tx, {
            tenantId,
            userId,
            courseId: voucher.courseId,
            source: "voucher",
          });

          entitlements = await this.entitlementsService.grantCourseEntitlement(
            tenantId,
            userId,
            voucher.courseId,
            "voucher",
            { voucherId: voucher.id, redemptionId: redemption.id },
            tx,
          );
        }

        return { voucher: updatedVoucher, entitlements };
      });
    } catch (error: any) {
      // Concurrent redemption by the same student hits the unique
      // (voucherId, userId) constraint; surface the same friendly rejection.
      const target = error?.meta?.target;
      const targetText = Array.isArray(target)
        ? target.join(",")
        : String(target ?? "");
      if (
        error?.code === "P2002" &&
        targetText.includes("voucherId") &&
        targetText.includes("userId")
      ) {
        return {
          success: false,
          errorCode: "ALREADY_REDEEMED",
          errorMessage: "Voucher already redeemed by this user",
        };
      }
      throw error;
    }

    if (!result) {
      return {
        success: false,
        ...(claimRejected ?? {
          errorCode: "VOUCHER_EXHAUSTED",
          errorMessage: "Voucher usage limit reached",
        }),
      };
    }

    await this.outboxService.publish(tenantId, {
      eventType: "voucher.redeemed",
      aggregateType: "voucher",
      aggregateId: voucher.id,
      payload: {
        voucherId: voucher.id,
        userId,
        courseId: voucher.courseId,
        discountType: voucher.discountType,
        discountValue: voucher.discountValue,
      },
    });

    return {
      success: true,
      voucher: result.voucher,
      entitlements: result.entitlements,
    };
  }

  private validateVoucher(
    voucher: Voucher,
    courseId?: string,
    userId?: string,
  ): { errorCode: string; errorMessage: string } | null {
    if (voucher.disabledAt) {
      return {
        errorCode: "VOUCHER_DISABLED",
        errorMessage: "Voucher has been disabled",
      };
    }

    if (voucher.expiresAt && voucher.expiresAt < new Date()) {
      return {
        errorCode: "VOUCHER_EXPIRED",
        errorMessage: "Voucher has expired",
      };
    }

    if (voucher.usedCount >= voucher.maxUses) {
      return {
        errorCode: "VOUCHER_EXHAUSTED",
        errorMessage: "Voucher usage limit reached",
      };
    }

    if (courseId && voucher.courseId && voucher.courseId !== courseId) {
      return {
        errorCode: "VOUCHER_COURSE_MISMATCH",
        errorMessage: "Voucher not valid for this course",
      };
    }

    return null;
  }

  /**
   * New codes are stored under the hash of their normalized (trimmed,
   * uppercased) value. The fallback keeps any legacy code that was created
   * from a lowercase string redeemable without a data migration.
   */
  private async findVoucherByCode(
    tenantId: string,
    code: string,
  ): Promise<Voucher | null> {
    const trimmed = (code ?? "").trim();
    if (!trimmed) return null;
    const normalized = normalizeVoucherCode(trimmed);
    const primary = await this.prisma.voucher.findUnique({
      where: {
        tenantId_codeHash: {
          tenantId,
          codeHash: this.hashCode(normalized),
        },
      },
    });
    if (primary) return primary;
    if (trimmed === normalized) return null;
    return this.prisma.voucher.findUnique({
      where: {
        tenantId_codeHash: {
          tenantId,
          codeHash: this.hashCode(trimmed),
        },
      },
    });
  }

  private hashCode(code: string): string {
    return crypto.createHash("sha256").update(code).digest("hex");
  }

  async getPaymentStatus(
    input: GetProviderPaymentStatusInput,
  ): Promise<ProviderPaymentStatus> {
    return { status: "CREATED" };
  }

  async verifyPayment(
    input: VerifyProviderPaymentInput,
  ): Promise<ProviderPaymentStatus> {
    return this.getPaymentStatus({
      providerTransactionId: input.providerTransactionId,
      providerPaymentId: input.providerTransactionId,
      orderId: input.orderId,
    });
  }

  async verifyWebhook(
    input: VerifyWebhookInput,
  ): Promise<VerifiedWebhookResult> {
    return { valid: false, errorCode: "NOT_SUPPORTED" };
  }

  /**
   * Create one full-course voucher. The code is optional (generated securely
   * when omitted) and the value is always the full course: PERCENTAGE 100.
   * The plaintext code is returned once and never persisted.
   */
  async createVoucher(
    tenantId: string,
    data: CreateVoucherInput,
  ): Promise<IssuedVoucher> {
    await this.assertCourseExists(tenantId, data.courseId);
    const maxUses = this.normalizeMaxUses(data.maxUses);
    const expiresAt = this.normalizeExpiresAt(data.expiresAt);

    let code: string;
    let retryGeneratedCode = false;
    if (data.code !== undefined) {
      code = normalizeVoucherCode(data.code);
      if (!isValidCustomVoucherCode(code)) {
        throw new BadRequestException(
          "Invalid voucher code format — use 4-48 Latin letters, digits or hyphens",
        );
      }
    } else {
      code = generateVoucherCode();
      retryGeneratedCode = true;
    }

    return this.createVoucherRow(tenantId, {
      code,
      courseId: data.courseId,
      maxUses,
      expiresAt,
      metadata: { ...(data.metadata ?? {}), purpose: "course-access" },
      retryGeneratedCode,
    });
  }

  /**
   * Generate several independent full-course codes in one request (for a
   * classroom or center batch). Every voucher is its own row; each may have
   * maxUses=1 so every student gets a private code.
   */
  async createVoucherBatch(
    tenantId: string,
    data: CreateVoucherBatchInput,
  ): Promise<CreateVoucherBatchResult> {
    await this.assertCourseExists(tenantId, data.courseId);
    if (
      !Number.isInteger(data.count) ||
      data.count < 1 ||
      data.count > VOUCHER_BATCH_LIMIT
    ) {
      throw new BadRequestException(
        `count must be an integer between 1 and ${VOUCHER_BATCH_LIMIT}`,
      );
    }
    const maxUses = this.normalizeMaxUses(data.maxUses);
    const expiresAt = this.normalizeExpiresAt(data.expiresAt);
    const batchId = crypto.randomUUID();
    const vouchers: IssuedVoucher[] = [];

    for (let index = 0; index < data.count; index += 1) {
      const issued = await this.createVoucherRow(tenantId, {
        code: generateVoucherCode(),
        courseId: data.courseId,
        maxUses,
        expiresAt,
        metadata: {
          ...(data.metadata ?? {}),
          purpose: "course-access",
          batchId,
          batchIndex: index + 1,
        },
        retryGeneratedCode: true,
      });
      vouchers.push(issued);
    }

    return { batchId, vouchers };
  }

  private async assertCourseExists(tenantId: string, courseId: string) {
    if (!courseId || typeof courseId !== "string") {
      throw new BadRequestException("courseId is required");
    }
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
      select: { id: true },
    });
    if (!course) throw new NotFoundException("Course not found");
    return course;
  }

  private normalizeMaxUses(maxUses?: number): number {
    if (maxUses === undefined || maxUses === null) return 1;
    if (
      !Number.isInteger(maxUses) ||
      maxUses < 1 ||
      maxUses > VOUCHER_MAX_USES_LIMIT
    ) {
      throw new BadRequestException(
        `maxUses must be an integer between 1 and ${VOUCHER_MAX_USES_LIMIT}`,
      );
    }
    return maxUses;
  }

  private normalizeExpiresAt(expiresAt?: Date): Date | undefined {
    if (!expiresAt) return undefined;
    if (Number.isNaN(expiresAt.getTime())) {
      throw new BadRequestException("expiresAt must be a valid date");
    }
    if (expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException("expiresAt must be in the future");
    }
    return expiresAt;
  }

  private async createVoucherRow(
    tenantId: string,
    input: {
      code: string;
      courseId: string;
      maxUses: number;
      expiresAt?: Date;
      metadata: Record<string, any>;
      retryGeneratedCode: boolean;
    },
  ): Promise<IssuedVoucher> {
    let code = input.code;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const codeHash = this.hashCode(code);
      const existing = await this.prisma.voucher.findUnique({
        where: { tenantId_codeHash: { tenantId, codeHash } },
      });

      if (existing) {
        if (input.retryGeneratedCode) {
          code = generateVoucherCode();
          continue;
        }
        throw new ConflictException("Voucher code already exists");
      }

      try {
        const voucher = await this.prisma.voucher.create({
          data: {
            tenantId,
            codeHash,
            discountType: "PERCENTAGE",
            discountValue: 100,
            maxUses: input.maxUses,
            courseId: input.courseId,
            expiresAt: input.expiresAt,
            metadata: input.metadata,
          },
        });
        return { voucher, code };
      } catch (error: any) {
        if (error?.code === "P2002") {
          if (input.retryGeneratedCode) {
            code = generateVoucherCode();
            continue;
          }
          throw new ConflictException("Voucher code already exists");
        }
        throw error;
      }
    }
    throw new ConflictException("Could not generate a unique voucher code");
  }

  async getVoucher(tenantId: string, code: string): Promise<Voucher | null> {
    return this.findVoucherByCode(tenantId, code);
  }

  async listVouchers(
    tenantId: string,
    filters?: { courseId?: string; active?: boolean },
  ) {
    return this.prisma.voucher.findMany({
      where: {
        tenantId,
        ...(filters?.courseId && { courseId: filters.courseId }),
        ...(filters?.active !== undefined && {
          disabledAt: filters.active ? null : { not: null },
          expiresAt: filters.active ? { gte: new Date() } : undefined,
        }),
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async disableVoucher(tenantId: string, voucherId: string): Promise<Voucher> {
    return this.prisma.voucher.update({
      where: { id: voucherId, tenantId },
      data: { disabledAt: new Date() },
    });
  }
}
