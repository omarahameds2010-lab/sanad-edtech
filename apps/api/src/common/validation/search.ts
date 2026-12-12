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

export function sanitizeSearchInput(
  raw: unknown,
  maxLength: number = SEARCH_MAX_LENGTH,
): string | undefined {
  if (typeof raw !== "string") return undefined;
  // Control characters (including newlines) have no place in a search box.
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLength);
}
