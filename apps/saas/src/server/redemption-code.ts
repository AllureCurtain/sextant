const REDEMPTION_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Strip whitespace and hyphens, uppercase, and enforce a non-empty alphanumeric code.
 * Throws on invalid format so callers can return a generic 400 without logging the input.
 */
export function normalizeRedemptionCode(raw: string): string {
  const normalized = raw.replace(/[\s-]+/g, "").toUpperCase();
  if (normalized.length === 0 || !/^[A-Z0-9]+$/.test(normalized)) {
    throw new Error("Invalid redemption code format");
  }
  return normalized;
}

/**
 * Generate a high-entropy redemption code formatted as `SXT-XXXX-XXXX-XXXX`
 * using the unambiguous 32-character Crockford/base32 alphabet (60 bits of entropy).
 */
export function generateRedemptionCode(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let chars = "";
  for (const byte of bytes) {
    chars += REDEMPTION_ALPHABET[byte & 31]!;
  }
  return `SXT-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}
