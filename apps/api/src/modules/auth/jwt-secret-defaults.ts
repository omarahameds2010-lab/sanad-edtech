/**
 * Well-known placeholder JWT secrets that must NEVER sign or verify a token,
 * even if an operator accidentally configures one. Single shared list so
 * `main.ts` (`validateSecrets`) and `jwt.strategy.ts` can never diverge.
 *
 * Two historical strings existed: `JwtStrategy` fell back to
 * `"your-secret-key-change-in-production"`, while `validateSecrets` checked
 * `"your-super-secret-jwt-key-change-in-production"`. Both are rejected.
 */
export const KNOWN_DEFAULT_JWT_SECRETS: readonly string[] = [
  "your-secret-key-change-in-production",
  "your-super-secret-jwt-key-change-in-production",
];
