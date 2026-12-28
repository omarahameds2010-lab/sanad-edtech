import { describe, expect, it } from "vitest";
import { ApiError, type VoucherRecord } from "@/app/lib/api";
import {
  buildVoucherCsv,
  expiryDateToIso,
  matchesVoucherStatusFilter,
  voucherCounts,
  voucherErrorMessage,
  voucherStatus,
  voucherValueLabel,
} from "./vouchers";

const now = new Date("2026-12-28T12:00:00.000Z");

function row(overrides: Partial<VoucherRecord> = {}): VoucherRecord {
  return {
    id: "v1",
    courseId: "c1",
    discountType: "PERCENTAGE",
    discountValue: 100,
    maxUses: 1,
    usedCount: 0,
    expiresAt: new Date("2027-01-10T23:59:59.000Z").toISOString(),
    disabledAt: null,
    createdAt: new Date("2026-12-20T12:00:00.000Z").toISOString(),
    ...overrides,
  };
}

describe("voucherStatus", () => {
  it("is active while unused, unexpired and not disabled", () => {
    expect(voucherStatus(row(), now)).toBe("active");
  });

  it("reports disabled, expired and exhausted in priority order", () => {
    expect(
      voucherStatus(
        row({ disabledAt: "2026-12-27T00:00:00.000Z", usedCount: 1 }),
        now,
      ),
    ).toBe("disabled");
    expect(
      voucherStatus(
        row({ expiresAt: "2026-12-28T11:59:59.000Z", usedCount: 1 }),
        now,
      ),
    ).toBe("expired");
    expect(voucherStatus(row({ usedCount: 1, maxUses: 1 }), now)).toBe(
      "exhausted",
    );
  });

  it("filters active, finished and disabled groups", () => {
    expect(matchesVoucherStatusFilter(row(), "active", now)).toBe(true);
    expect(
      matchesVoucherStatusFilter(row({ usedCount: 1 }), "finished", now),
    ).toBe(true);
    expect(
      matchesVoucherStatusFilter(
        row({ disabledAt: "2026-12-27T00:00:00.000Z" }),
        "disabled",
        now,
      ),
    ).toBe(true);
    expect(matchesVoucherStatusFilter(row(), "all", now)).toBe(true);
  });
});

describe("voucherValueLabel", () => {
  it("describes full-course 100% vouchers and legacy rows honestly", () => {
    expect(voucherValueLabel(row())).toBe("يفتح الكورس بالكامل (100%)");
    expect(
      voucherValueLabel(
        row({ discountType: "FIXED_AMOUNT", discountValue: 19900 }),
      ),
    ).toBe("يفتح الكورس بالكامل");
    expect(
      voucherValueLabel(row({ discountType: "PERCENTAGE", discountValue: 50 })),
    ).toBe("50% من قيمة الكورس");
  });
});

describe("voucherCounts", () => {
  it("groups rows into active, finished and disabled totals", () => {
    expect(
      voucherCounts(
        [
          row(),
          row({ usedCount: 1 }),
          row({ expiresAt: "2026-12-01T00:00:00.000Z" }),
          row({ disabledAt: "2026-12-27T00:00:00.000Z" }),
        ],
        now,
      ),
    ).toEqual({ total: 4, active: 1, finished: 2, disabled: 1 });
  });
});

describe("voucherErrorMessage", () => {
  it("maps known API failures to clear Arabic copy", () => {
    expect(
      voucherErrorMessage(new ApiError(400, "courseId is required")),
    ).toMatch(/اختار الكورس/);
    expect(voucherErrorMessage(new ApiError(404, "Course not found"))).toMatch(
      /مش موجود/,
    );
    expect(
      voucherErrorMessage(new ApiError(400, "expiresAt must be in the future")),
    ).toMatch(/تاريخ الانتهاء/);
    expect(
      voucherErrorMessage(new ApiError(409, "Voucher code already exists")),
    ).toMatch(/موجود بالفعل/);
    expect(voucherErrorMessage(new ApiError(403, "Forbidden"))).toMatch(
      /مش مسموح/,
    );
    expect(voucherErrorMessage(new Error("boom"))).toMatch(/تعذّر/);
  });
});

describe("expiryDateToIso", () => {
  it("keeps an empty date empty and converts a date to end of local day", () => {
    expect(expiryDateToIso("")).toBeUndefined();
    const iso = expiryDateToIso("2027-01-05");
    expect(iso).toBeDefined();
    expect(new Date(iso as string).getTime()).toBeGreaterThan(
      new Date("2027-01-04T12:00:00.000Z").getTime(),
    );
  });
});

describe("buildVoucherCsv", () => {
  it("includes code, course title, usage cap and expiry with escaped cells", () => {
    const csv = buildVoucherCsv(
      [
        {
          code: "SANAD-ABCD-2345",
          voucher: row({ maxUses: 3 }),
        },
        {
          code: "SANAD-WXYZ-6789",
          voucher: row({ courseId: "c2", expiresAt: null, maxUses: 1 }),
        },
      ],
      { c1: "النحو", c2: 'كورس "البلاغة"' },
    );
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      '"الكود","الكورس","الحد الأقصى للاستخدام","تاريخ الانتهاء"',
    );
    expect(lines[1]).toContain('"SANAD-ABCD-2345","النحو","3"');
    expect(lines[2]).toContain(
      '"SANAD-WXYZ-6789","كورس ""البلاغة""","1","بدون انتهاء"',
    );
  });
});
