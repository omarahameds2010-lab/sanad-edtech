import {
  ApiError,
  SERVICE_ERROR_MESSAGE,
  type IssuedVoucher,
  type VoucherRecord,
} from "@/app/lib/api";

export type VoucherStatus = "active" | "exhausted" | "expired" | "disabled";
export type VoucherStatusFilter = "all" | "active" | "finished" | "disabled";

export const VOUCHER_BATCH_LIMIT = 100;
export const VOUCHER_MAX_USES_LIMIT = 10_000;

const STATUS_LABELS: Record<VoucherStatus, string> = {
  active: "نشط",
  exhausted: "مستخدم بالكامل",
  expired: "منتهي",
  disabled: "موقوف",
};

export function voucherStatus(
  voucher: Pick<
    VoucherRecord,
    "disabledAt" | "expiresAt" | "usedCount" | "maxUses"
  >,
  now: Date = new Date(),
): VoucherStatus {
  if (voucher.disabledAt) return "disabled";
  if (
    voucher.expiresAt &&
    new Date(voucher.expiresAt).getTime() <= now.getTime()
  ) {
    return "expired";
  }
  if (voucher.usedCount >= voucher.maxUses) return "exhausted";
  return "active";
}

export function voucherStatusLabel(status: VoucherStatus): string {
  return STATUS_LABELS[status];
}

export function voucherStatusFilter(
  status: VoucherStatus,
): Exclude<VoucherStatusFilter, "all"> {
  if (status === "disabled") return "disabled";
  if (status === "active") return "active";
  return "finished";
}

export function matchesVoucherStatusFilter(
  voucher: Pick<
    VoucherRecord,
    "disabledAt" | "expiresAt" | "usedCount" | "maxUses"
  >,
  filter: VoucherStatusFilter,
  now: Date = new Date(),
): boolean {
  if (filter === "all") return true;
  return voucherStatusFilter(voucherStatus(voucher, now)) === filter;
}

export function voucherValueLabel(
  voucher: Pick<VoucherRecord, "discountType" | "discountValue">,
): string {
  if (voucher.discountType === "PERCENTAGE" && voucher.discountValue === 100) {
    return "يفتح الكورس بالكامل (100%)";
  }
  if (voucher.discountType === "PERCENTAGE") {
    return `${voucher.discountValue}% من قيمة الكورس`;
  }
  // Legacy fixed-amount rows from before full-course vouchers still unlock the
  // whole course, so never display a partial discount that does not exist.
  return "يفتح الكورس بالكامل";
}

export function voucherErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return SERVICE_ERROR_MESSAGE;
  if (error.status === 403) return "مش مسموح لك بالإجراء ده.";
  const message = error.message || "";
  if (/courseId is required/i.test(message)) {
    return "اختار الكورس الأول.";
  }
  if (/course not found/i.test(message)) {
    return "الكورس المختار مش موجود في مساحتك.";
  }
  if (/expiresAt must be in the future/i.test(message)) {
    return "تاريخ الانتهاء لازم يكون بعد الوقت الحالي.";
  }
  if (/expiresAt must be a valid date/i.test(message)) {
    return "تاريخ الانتهاء غير صحيح.";
  }
  if (/count must be an integer/i.test(message)) {
    return "عدد الأكواد لازم يكون رقم صحيح من 1 لـ 100.";
  }
  if (/maxUses must be an integer/i.test(message)) {
    return "عدد مرات الاستخدام لازم يكون رقم صحيح من 1 لـ 10000.";
  }
  if (/invalid voucher code/i.test(message)) {
    return "صيغة الكود غير مناسبة.";
  }
  if (/already exists/i.test(message)) {
    return "الكود ده موجود بالفعل؛ جرّب كود تاني.";
  }
  if (/usage limit reached/i.test(message)) {
    return "الكود ده وصل للحد الأقصى للاستخدام.";
  }
  return message || SERVICE_ERROR_MESSAGE;
}

/** A date picker value becomes the last millisecond of that local day. */
export function expiryDateToIso(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T23:59:59.999`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function buildVoucherCsv(
  issued: Pick<IssuedVoucher, "code" | "voucher">[],
  courseTitleById: Record<string, string>,
): string {
  const header = ["الكود", "الكورس", "الحد الأقصى للاستخدام", "تاريخ الانتهاء"];
  const rows = issued.map(({ code, voucher }) => [
    code,
    voucher.courseId
      ? (courseTitleById[voucher.courseId] ?? "كورس غير معروف")
      : "غير مرتبط بكورس",
    String(voucher.maxUses),
    voucher.expiresAt ? voucher.expiresAt.slice(0, 10) : "بدون انتهاء",
  ]);
  return [header, ...rows]
    .map((row) => row.map((cell) => csvCell(cell)).join(","))
    .join("\r\n")
    .concat("\r\n");
}

export function voucherCounts(
  vouchers: VoucherRecord[],
  now: Date = new Date(),
): { total: number; active: number; finished: number; disabled: number } {
  const counts = {
    total: vouchers.length,
    active: 0,
    finished: 0,
    disabled: 0,
  };
  for (const voucher of vouchers) {
    const group = voucherStatusFilter(voucherStatus(voucher, now));
    counts[group] += 1;
  }
  return counts;
}
