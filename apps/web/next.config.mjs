import { fileURLToPath } from "node:url";

/**
 * Enable Static HTML export (SSG) so the site is fully renderable by search
 * engines without waiting for client-side JavaScript hydration.
 *
 * When `VERCEL=1` we keep the default server rendering (Vercel adds its own
 * functions). Locally and on GitHub Pages we render static HTML so that Google
 * spider sees the full course cards, testimonials, and metadata immediately.
 */
const IS_VERCEL = process.env.VERCEL === "1";

/**
 * Normalize a proxy origin.
 *
 `.trim()` alone is not enough: invisible Unicode marks (LRM/RLM/ZWSP/BOM)
 survive trimming, are invisible in the Vercel dashboard, and silently break
 exact-origin matching. Strip them, validate the URL, and remove trailing
 slashes before the rewrite uses it.
 */
function normalizeOrigin(value, fallback) {
  const cleaned = String(value ?? "")
    .replace(/[\u200B-\u200D\uFEFF\u200E\u200F]/g, "")
    .trim();
  if (!/^https?:\/\/[^\s/]+/i.test(cleaned)) return fallback;
  return cleaned.replace(/\/+$/, "");
}

const envProxyTarget = normalizeOrigin(process.env.API_PROXY_TARGET, "");
const envDemoTunnel = normalizeOrigin(process.env.DEMO_TUNNEL_ORIGIN, "");

// Base config shared between SSR and SSG
const baseConfig = {
  transpilePackages: ["@lp/design-system"],
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${normalizeOrigin(process.env.API_PROXY_TARGET, "")}/api/:path*`,
      },
    ];
  },
};

// Export config: use static export outside Vercel, keep SSR on Vercel
const nextConfig = {
  ...baseConfig,
};

export default nextConfig;
