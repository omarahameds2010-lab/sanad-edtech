/**
 * Build absolute asset URLs from the existing public site-origin env variable.
 *
 * `NEXT_PUBLIC_SITE_URL` is already used by apps/web/app/layout.tsx. The
 * fallback matches that existing fallback. No new origin env is invented.
 */
export function getPublicSiteUrl(): string {
  const value = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (value) return value.replace(/\/+$/, "");
  return "https://sanad-edtech.vercel.app";
}

export function publicAssetUrl(path: string): string {
  const cleanPath = path.replace(/^\/+/, "");
  return `${getPublicSiteUrl()}/${cleanPath}`;
}
