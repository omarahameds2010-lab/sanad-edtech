import * as crypto from "crypto";

/** Hard cap per batch request so a single call cannot create unbounded rows. */
export const VOUCHER_BATCH_LIMIT = 100;

/** Hard cap for a single code's redemption limit. */
export const VOUCHER_MAX_USES_LIMIT = 10_000;

/**
 * Avoid ambiguous glyphs (I/O/0/1) so a teacher can read a code aloud or copy
 * it from a printed sheet without confusing characters.
 */
const VOUCHER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const VOUCHER_CODE_PREFIX = "SANAD";
const VOUCHER_CODE_RANDOM_LENGTH = 8;
const VOUCHER_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{3,47}$/;

/** Codes are stored and redeemed case-insensitively. */
export function normalizeVoucherCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidCustomVoucherCode(code: string): boolean {
  return VOUCHER_CODE_PATTERN.test(code);
}

/**
 * Generates a human-readable code shaped like `SANAD-XXXX-XXXX` using a
 * cryptographic RNG. The real value is shown to the teacher once; the database
 * stores only its SHA-256 hash.
 */
export function generateVoucherCode(): string {
  let random = "";
  for (let i = 0; i < VOUCHER_CODE_RANDOM_LENGTH; i += 1) {
    random +=
      VOUCHER_CODE_ALPHABET[crypto.randomInt(0, VOUCHER_CODE_ALPHABET.length)];
  }
  return `${VOUCHER_CODE_PREFIX}-${random.slice(0, 4)}-${random.slice(4)}`;
}
