/**
 * Search-box input hygiene.
 *
 * The real SQL-injection defence is that search text only ever reaches the
 * database as a bound parameter (Prisma's `contains` or a `$1` placeholder),
 * never as SQL. This helper adds the second layer the security checklist asks
 * for: trim, cap the length, and drop control characters, so a hostile payload
 * is both harmless and short.
 */

export const SEARCH_MAX_LENGTH = 100;

/**
 * Neutralizes LIKE wildcards. Prisma's `contains` becomes
 * `ILIKE '%value%'`, so a value made of `%` or `_` would otherwise be a
 * wildcard that forces a full scan (a cheap denial-of-service).
 * PostgreSQL's default LIKE escape character is the backslash.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function sanitizeSearchInput(
  raw: unknown,
  maxLength: number = SEARCH_MAX_LENGTH,
): string | undefined {
  if (typeof raw !== "string") return undefined;
  // Control characters (including newlines) have no place in a search box.
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (!cleaned) return undefined;
  // Cap first, then escape, so the stored value never exceeds the limit.
  return escapeLikePattern(cleaned.slice(0, maxLength));
}
