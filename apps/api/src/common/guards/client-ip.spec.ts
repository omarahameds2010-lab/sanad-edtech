import { clientIp } from "./client-ip";

describe("clientIp", () => {
  it("uses the right-most X-Forwarded-For address (nearest trusted proxy)", () => {
    expect(
      clientIp({
        ip: "10.0.0.5",
        headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.5" },
      }),
    ).toBe("10.0.0.5");
  });

  it("ignores a spoofed left-most address", () => {
    expect(
      clientIp({
        headers: { "x-forwarded-for": "1.2.3.4, 198.51.100.9" },
      }),
    ).toBe("198.51.100.9");
  });

  it("handles the array form of X-Forwarded-For", () => {
    expect(
      clientIp({
        headers: { "x-forwarded-for": ["198.51.100.4, 10.0.0.5"] },
      }),
    ).toBe("10.0.0.5");
  });

  it("prefers X-Real-IP, written by the proxy itself", () => {
    expect(
      clientIp({
        headers: { "x-real-ip": "192.0.2.9", "x-forwarded-for": "1.2.3.4" },
      }),
    ).toBe("192.0.2.9");
  });

  it("falls back to the socket address", () => {
    expect(clientIp({ ip: "127.0.0.1", headers: {} })).toBe("127.0.0.1");
  });

  it("returns a stable key when no address is available", () => {
    expect(clientIp({ headers: {} })).toBe("unknown");
  });
});
