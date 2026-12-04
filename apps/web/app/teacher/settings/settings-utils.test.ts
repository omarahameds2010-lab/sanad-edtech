import { describe, expect, it } from "vitest";
import { settingsCopyFor } from "./settings-copy";
import { buildRegistrationUrl, buildWhatsAppUrl, maskPhone, tenantStatusLabel } from "./settings-utils";

describe("settings-utils", () => {
  describe("tenantStatusLabel", () => {
    it("maps the known tenant statuses to Arabic labels", () => {
      expect(tenantStatusLabel("active", "ar")).toBe("نشطة");
      expect(tenantStatusLabel("PROVISIONING", "ar")).toBe("قيد التجهيز");
      expect(tenantStatusLabel("Suspended", "en")).toBe("Suspended");
    });

    it("falls back to the unknown status label", () => {
      expect(tenantStatusLabel(undefined, "ar")).toBe("حالة غير معروفة");
      expect(tenantStatusLabel("whatever", "en")).toBe("Unknown status");
    });
  });

  describe("maskPhone", () => {
    it("keeps the first and last 3 digits and masks the middle", () => {
      expect(maskPhone("01017930036")).toBe("010•••••036");
    });

    it("returns an empty string for missing values", () => {
      expect(maskPhone(null)).toBe("");
      expect(maskPhone(undefined)).toBe("");
    });
  });

  describe("registration and whatsapp urls", () => {
    it("builds a localised registration url", () => {
      expect(buildRegistrationUrl("https://sanad-edtech.vercel.app", "ahmed-gamal")).toBe(
        "https://sanad-edtech.vercel.app/signup?tenant=ahmed-gamal",
      );
      expect(buildRegistrationUrl("http://localhost:3000", "ahmed gamal")).toBe(
        "http://localhost:3000/signup?tenant=ahmed%20gamal",
      );
    });

    it("builds a whatsapp share url with an encoded arabic message", () => {
      const message = "سجّل في منصة سند من هنا: https://x.y/z";
      const url = buildWhatsAppUrl(message);
      expect(url).toBe(`https://wa.me/?text=${encodeURIComponent(message)}`);
    });

    it("exposes the bilingual copy shapes", () => {
      expect(settingsCopyFor("ar").title).toBe("الإعدادات");
      expect(settingsCopyFor("en").title).toBe("Settings");
    });
  });
});
