import { KNOWN_DEFAULT_JWT_SECRETS } from "../../modules/auth/jwt-secret-defaults";

/**
 * Fail-fast secret checks. In production, a missing or known-default secret
 * exits the process; in non-production it only warns. Behavior identical to
 * the previous inline `main.ts` implementation.
 */
export function validateSecrets(): void {
  const isProduction = process.env.NODE_ENV === "production";
  const defaults = {
    JWT_SECRET: KNOWN_DEFAULT_JWT_SECRETS[0],
    VIDEO_TOKEN_SECRET: "change-in-production",
    VIDEO_WATERMARK_HMAC_SECRET: "change-in-production",
  };

  for (const [key, defaultValue] of Object.entries(defaults)) {
    const value = process.env[key];
    if (!value || value === defaultValue || (key === "JWT_SECRET" && KNOWN_DEFAULT_JWT_SECRETS.includes(value))) {
      const msg = `⚠️ SECURITY ERROR: ${key} is not set or uses default value. Refusing to start.`;
      if (isProduction) {
        console.error(msg);
        process.exit(1);
      } else {
        console.warn(`⚠️  ${msg} (allowed in development)`);
      }
    }
  }
}
