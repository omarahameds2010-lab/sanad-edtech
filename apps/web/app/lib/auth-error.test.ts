import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { authErrorMessage } from "./auth-error";

describe("authErrorMessage", () => {
  it("maps ORIGIN_REJECTED to Arabic without leaking raw English", () => {
    const err = new ApiError(
      403,
      "Request Origin is not in the allowed list.",
      "ORIGIN_REJECTED",
    );
    const message = authErrorMessage(err, "تعذر الاتصال بالخادم", "ar");
    expect(message).toContain("الدومين الرسمي");
    expect(message).not.toMatch(/[A-Za-z]/);
    expect(message).not.toContain("Request Origin is not in the allowed list");
  });

  it("maps raw origin-rejected text when code is absent", () => {
    const err = new ApiError(403, "Request Origin is not in the allowed list.");
    const message = authErrorMessage(err, "تعذر الاتصال بالخادم", "ar");
    expect(message).toContain("الدومين الرسمي");
    expect(message).not.toMatch(/[A-Za-z]/);
  });

  it("maps TENANT_NOT_FOUND", () => {
    const err = new ApiError(400, "TENANT_NOT_FOUND", "TENANT_NOT_FOUND");
    expect(authErrorMessage(err, "تعذر الاتصال بالخادم", "ar")).toBe(
      "لم يتم العثور على المساحة المطلوبة.",
    );
  });

  it("uses safe fallback for unknown technical English in Arabic UI", () => {
    const err = new ApiError(500, "Internal Server Error");
    const message = authErrorMessage(err, "تعذر الاتصال بالخادم", "ar");
    expect(message).toBe("تعذر الاتصال بالخادم");
    expect(message).not.toMatch(/[A-Za-z]/);
  });

  it("uses safe fallback for non-API errors", () => {
    expect(
      authErrorMessage(
        new TypeError("fetch failed"),
        "تعذر الاتصال بالخادم",
        "ar",
      ),
    ).toBe("تعذر الاتصال بالخادم");
  });

  it("can keep raw message for English UI", () => {
    const err = new ApiError(500, "Internal Server Error");
    expect(authErrorMessage(err, "Could not reach the server", "en")).toBe(
      "Internal Server Error",
    );
  });
});
