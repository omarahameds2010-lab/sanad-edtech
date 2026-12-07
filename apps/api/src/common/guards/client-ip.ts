/**
 * Best-effort client identity for rate limiting.
 *
 * Behind a proxy the socket address is the proxy, not the caller, so the
 * forwarded headers are the only source. The right-most address is the one the
 * nearest trusted proxy appended; the left-most value is whatever the caller
 * sent and can be spoofed, which would hand an attacker a fresh rate-limit
 * bucket per request. Prefer `X-Real-IP` (written by the proxy itself), then
 * the last `X-Forwarded-For` entry, and fall back to the socket address.
 *
 * This is a rate-limit key, not an authorization boundary: JWT checks, tenant
 * resolution, HMAC verification, and RLS remain the authoritative controls.
 */
export function clientIp(request: {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
}): string {
  const realIp = request.headers?.["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) return realIp.trim();

  const forwarded = request.headers?.["x-forwarded-for"];
  const forwardedValue = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof forwardedValue === "string") {
    const parts = forwardedValue
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    // Right-most: appended by the closest trusted proxy. A client-supplied
    // prefix cannot move it.
    const nearest = parts[parts.length - 1];
    if (nearest) return nearest;
  }

  return request.ip || "unknown";
}
