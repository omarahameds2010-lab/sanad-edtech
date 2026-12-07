import { describe, expect, it } from "vitest";
import type { FinanceTransactionRow } from "@/app/lib/api";
import {
  accountLabel,
  buildFilterUrl,
  csvRawCell,
  csvTextCell,
  currentPeriodKey,
  entrySideLabel,
  financeCsv,
  formatCount,
  formatFinanceDate,
  formatMoneyMinor,
  groupRowsByDay,
  journeySegments,
  MAX_SAVED_FINANCE_VIEWS,
  minorToDecimal,
  normalizeDigits,
  parseMoneyInput,
  parseSavedViews,
  paymentStatusLabel,
  periodKeyAt,
  periodLabel,
  providerLabel,
  serializeSavedViews,
  shiftPeriodKey,
  shortPeriodLabel,
  signedMoney,
  toNumerals,
  transactionKindLabel,
} from "./finance";

describe("finance helpers", () => {
  describe("formatMoneyMinor", () => {
    it("formats piastres as EGP with Western digits", () => {
      const text = formatMoneyMinor("80000");
      expect(text).toContain("800.00");
      expect(text).toMatch(/ج\.م/);
    });

    it("keeps the sign for negative balances", () => {
      const text = formatMoneyMinor("-5000");
      expect(text).toContain("50.00");
      expect(text).toMatch(/[−-]/);
    });

    it("never loses precision for very large amounts", () => {
      // Beyond Number.MAX_SAFE_INTEGER minor units.
      expect(formatMoneyMinor("9007199254740992")).toBe(
        "90,071,992,547,409.92 EGP",
      );
    });

    it("treats malformed input as zero instead of NaN", () => {
      expect(formatMoneyMinor("not-a-number")).toContain("0.00");
    });
  });

  describe("signedMoney", () => {
    it("carries direction in sign and glyph, not only in color", () => {
      expect(signedMoney("80000", "IN")).toMatchObject({
        sign: "+",
        glyph: "↓",
      });
      expect(signedMoney("5000", "OUT")).toMatchObject({
        sign: "−",
        glyph: "↑",
      });
      expect(signedMoney("5000", "NEUTRAL").sign).toBe("");
    });
  });

  describe("journeySegments", () => {
    it("returns nothing when no money moved", () => {
      expect(journeySegments("0", "0")).toEqual([]);
    });

    it("splits collected money into net and refunded parts", () => {
      const segments = journeySegments("80000", "8000");
      expect(segments.map((segment) => segment.key)).toEqual([
        "net",
        "refunded",
      ]);
      expect(segments[0].percent).toBe(90);
      expect(segments[1].percent).toBe(10);
      expect(segments[0].minor + segments[1].minor).toBe(80000n);
    });

    it("marks a tiny segment so the UI can keep it visible honestly", () => {
      const segments = journeySegments("100000", "100");
      expect(segments[1].tiny).toBe(true);
    });

    it("shows a full refunded bar when refunds exceed captures", () => {
      const segments = journeySegments("1000", "2000");
      expect(segments).toHaveLength(1);
      expect(segments[0]).toMatchObject({ key: "refunded", percent: 100 });
    });
  });

  describe("period helpers", () => {
    it("maps an instant to its Cairo month", () => {
      expect(periodKeyAt(new Date("2026-12-31T22:30:00.000Z"))).toBe("2027-01");
      expect(currentPeriodKey(new Date("2026-12-05T12:00:00.000Z"))).toBe(
        "2026-12",
      );
    });

    it("shifts across year boundaries", () => {
      expect(shiftPeriodKey("2026-12", 1)).toBe("2027-01");
      expect(shiftPeriodKey("2026-01", -1)).toBe("2025-12");
      expect(shiftPeriodKey("2026-06", 7)).toBe("2027-01");
    });

    it("labels a period in Arabic with Latin digits", () => {
      const label = periodLabel("2026-12");
      expect(label).toContain("ديسمبر");
      expect(label).toContain("2026");
    });

    it("gives a short month label for the trend strip", () => {
      const label = shortPeriodLabel("2026-12");
      expect(label.length).toBeGreaterThan(0);
      expect(label).not.toContain("2026");
    });

    it("formats finance dates", () => {
      expect(formatFinanceDate("2026-12-02T10:00:00.000Z")).toContain("2026");
      expect(formatFinanceDate("nope")).toBe("—");
    });

    it("groups rows by Cairo day without reordering them", () => {
      const base: FinanceTransactionRow = {
        id: "a",
        occurredAt: "2026-12-02T10:00:00.000Z",
        kind: "CAPTURE",
        direction: "IN",
        amountMinor: "1000",
        currency: "EGP",
        description: "x",
        courseNames: [],
        orderNumber: null,
        paymentId: null,
        provider: null,
        providerTransactionId: null,
        paymentStatus: null,
        refundReason: null,
      };
      const groups = groupRowsByDay([
        base,
        // Arrival order, not date order: grouping must not reorder rows.
        { ...base, id: "c", occurredAt: "2026-12-01T09:00:00.000Z" },
        { ...base, id: "b", occurredAt: "2026-12-02T18:00:00.000Z" },
        // 21:30 UTC on 1 December is already 2 December in Cairo.
        { ...base, id: "d", occurredAt: "2026-12-01T21:30:00.000Z" },
      ]);
      expect(groups.map((group) => group.key)).toEqual([
        "2026-12-02",
        "2026-12-01",
      ]);
      expect(groups[0].rows.map((row) => row.id)).toEqual(["a", "b"]);
      expect(groups[1].rows.map((row) => row.id)).toEqual(["c", "d"]);
    });
  });

  describe("labels", () => {
    it("maps real statuses and falls back to the raw value", () => {
      expect(paymentStatusLabel("PAID")).toBe("مدفوعة");
      expect(paymentStatusLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW");
      expect(paymentStatusLabel(null)).toBeNull();
    });

    it("maps providers without hiding unknown ones", () => {
      expect(providerLabel("paymob")).toBe("Paymob");
      expect(providerLabel("new_gateway")).toBe("new_gateway");
      expect(providerLabel(null)).toBeNull();
    });

    it("labels transaction kinds", () => {
      expect(transactionKindLabel("CAPTURE")).toBe("محصّل");
      expect(transactionKindLabel("REFUND")).toBe("مرتجع");
    });

    it("formats counts with Western digits", () => {
      expect(formatCount(1200)).toBe("1,200");
    });
  });

  describe("machine-readable money", () => {
    it("converts minor units to a plain decimal without grouping", () => {
      expect(minorToDecimal("80000")).toBe("800.00");
      expect(minorToDecimal("50")).toBe("0.50");
      expect(minorToDecimal("-5000")).toBe("-50.00");
      expect(minorToDecimal("9007199254740992")).toBe("90071992547409.92");
    });
  });

  describe("CSV", () => {
    it("neutralises spreadsheet formulas in text cells", () => {
      expect(csvTextCell("=SUM(A1)")).toBe("'=SUM(A1)");
      expect(csvTextCell("+100")).toBe("'+100");
      expect(csvTextCell("@cmd")).toBe("'@cmd");
      expect(csvTextCell("normal")).toBe("normal");
    });

    it("escapes commas and quotes", () => {
      expect(csvTextCell("a,b")).toBe('"a,b"');
      expect(csvTextCell('say "hi"')).toBe('"say ""hi"""');
    });

    it("never mutates numeric cells", () => {
      expect(csvRawCell("-50.00")).toBe("-50.00");
    });

    it("exports a header plus one line per row", () => {
      const row: FinanceTransactionRow = {
        id: "entry-1",
        occurredAt: "2026-12-02T10:00:00.000Z",
        kind: "CAPTURE",
        direction: "IN",
        amountMinor: "80000",
        currency: "EGP",
        description: "=HYPERLINK()",
        courseNames: [],
        orderNumber: "ORD-1",
        paymentId: "payment-1",
        provider: "paymob",
        providerTransactionId: "txn-1",
        paymentStatus: "PAID",
        refundReason: null,
      };

      const csv = financeCsv([row]);
      const lines = csv.split("\r\n");
      expect(lines).toHaveLength(2);
      expect(lines[1]).toContain("800.00");
      expect(lines[1]).not.toContain("'800.00");
      expect(lines[1]).toContain("'=HYPERLINK()");
      expect(lines[1]).toContain("Paymob");
    });
  });

  describe("shareable filter url", () => {
    it("keeps the base url clean when nothing is filtered", () => {
      expect(buildFilterUrl("http://localhost:3001/teacher/payments", {})).toBe(
        "http://localhost:3001/teacher/payments",
      );
      expect(
        buildFilterUrl("http://localhost:3001/teacher/payments", {
          state: "all",
        }),
      ).toBe("http://localhost:3001/teacher/payments");
    });

    it("writes only the active filters, encoded", () => {
      const url = buildFilterUrl("https://sanad.example/teacher/payments", {
        period: "2026-12",
        state: "refunded",
        courseId: "course-1",
        q: "أحمد جمال",
      });
      const parsed = new URL(url);
      expect(parsed.searchParams.get("period")).toBe("2026-12");
      expect(parsed.searchParams.get("state")).toBe("refunded");
      expect(parsed.searchParams.get("course")).toBe("course-1");
      expect(parsed.searchParams.get("q")).toBe("أحمد جمال");
    });
  });

  describe("numerals", () => {
    it("maps ASCII digits to Arabic-Indic and back", () => {
      expect(toNumerals("720.00 ج.م", "arab")).toBe("٧٢٠.٠٠ ج.م");
      expect(toNumerals("720.00", "latn")).toBe("720.00");
      expect(normalizeDigits("١٢٣")).toBe("123");
    });

    it("formats amounts in Arabic-Indic digits when asked", () => {
      const text = formatMoneyMinor("80000", "EGP", "arab");
      // Arabic-Indic digits with the Arabic decimal separator (٫).
      expect(text).toMatch(/٨٠٠[٫.]٠٠/);
      expect(text).not.toMatch(/[0-9]/);
    });

    it("formats counts in the requested numerals", () => {
      expect(formatCount(1200, "arab")).toBe("١٬٢٠٠");
      expect(formatCount(1200)).toBe("1,200");
    });
  });

  describe("parseMoneyInput", () => {
    it("converts EGP input to exact minor units", () => {
      expect(parseMoneyInput("800")).toBe("80000");
      expect(parseMoneyInput("1,250.5")).toBe("125050");
      expect(parseMoneyInput("0.05")).toBe("5");
      expect(parseMoneyInput("٨٠٠")).toBe("80000");
      expect(parseMoneyInput(" 12.34 ")).toBe("1234");
    });

    it("returns null for empty or invalid input", () => {
      expect(parseMoneyInput("")).toBeNull();
      expect(parseMoneyInput("abc")).toBeNull();
      expect(parseMoneyInput("1.234")).toBeNull();
      expect(parseMoneyInput("-5")).toBeNull();
    });
  });

  describe("saved views", () => {
    const view = {
      id: "v1",
      name: "مرتجعات ديسمبر",
      period: "2026-12",
      state: "refunded" as const,
      courseId: "course-1",
      q: "",
      minMinor: "",
      maxMinor: "50000",
    };

    it("round-trips through storage", () => {
      expect(parseSavedViews(serializeSavedViews([view]))).toEqual([view]);
    });

    it("drops corrupted entries but keeps the valid ones", () => {
      const raw = JSON.stringify([
        view,
        { id: "", name: "بدون هوية" },
        { id: "v2", name: "" },
        { id: "v3", name: "حالة غلط", state: "nonsense", minMinor: "1.5" },
        "not-an-object",
      ]);
      const parsed = parseSavedViews(raw);
      expect(parsed.map((entry) => entry.id)).toEqual(["v1", "v3"]);
      expect(parsed[1]).toMatchObject({
        state: "all",
        minMinor: "",
        maxMinor: "",
      });
    });

    it("returns nothing for bad or missing storage", () => {
      expect(parseSavedViews(null)).toEqual([]);
      expect(parseSavedViews("not json")).toEqual([]);
      expect(parseSavedViews(JSON.stringify({ views: [] }))).toEqual([]);
    });

    it("caps the stored list", () => {
      const many = Array.from({ length: 15 }, (_, index) => ({
        ...view,
        id: `v${index}`,
        name: `عرض ${index}`,
      }));
      expect(parseSavedViews(serializeSavedViews(many))).toHaveLength(
        MAX_SAVED_FINANCE_VIEWS,
      );
    });
  });

  describe("ledger labels", () => {
    it("maps known accounts and keeps unknown codes visible", () => {
      expect(accountLabel("CUSTOMER_CLEARING")).toContain("تسوية");
      expect(accountLabel("NEW_ACCOUNT")).toBe("NEW_ACCOUNT");
    });

    it("labels the double-entry sides", () => {
      expect(entrySideLabel("DEBIT")).toBe("مدين");
      expect(entrySideLabel("CREDIT")).toBe("دائن");
    });
  });
});
