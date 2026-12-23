import { describe, expect, test } from "vitest";
import { adminCreateRedemptionCodeSchema, redeemCodeRequestSchema } from "../api";
import { generateRedemptionCode, normalizeRedemptionCode } from "../redemption-code";

const CROCKFORD_ALPHABET = new Set("ABCDEFGHJKLMNPQRSTUVWXYZ23456789");

describe("normalizeRedemptionCode", () => {
  test("strips spaces and hyphens and uppercases valid alphanumeric codes", () => {
    expect(normalizeRedemptionCode("sxt-ab23-cd45-ef67")).toBe("SXTAB23CD45EF67");
    expect(normalizeRedemptionCode("  sxt  ab23 - cd45\tEF67  ")).toBe("SXTAB23CD45EF67");
    expect(normalizeRedemptionCode("SXT-9876-5432-WXYZ")).toBe("SXT98765432WXYZ");
  });

  test("rejects empty, punctuation-only, or non-alphanumeric inputs", () => {
    for (const invalid of ["", "   ", "---", "SXT-1234!", "abc_def", "SXT-1234/5678", "SXT-😀"]) {
      expect(() => normalizeRedemptionCode(invalid)).toThrow();
    }
  });
});

describe("generateRedemptionCode", () => {
  test("matches SXT-XXXX-XXXX-XXXX, uses unambiguous Crockford alphabet, and produces distinct codes", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 64; i++) {
      const code = generateRedemptionCode();
      expect(code).toMatch(/^SXT-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      const payload = code.slice(4).replaceAll("-", "");
      for (const ch of payload) {
        expect(CROCKFORD_ALPHABET.has(ch)).toBe(true);
      }
      seen.add(code);
    }
    expect(seen.size).toBe(64);
  });
});

describe("adminCreateRedemptionCodeSchema", () => {
  const valid = {
    name: "Launch Promo",
    credits: 25,
    maxTotalClaims: 10,
    maxPerUser: 1,
    lotTtlDays: 30,
    expiresInDays: 7,
  };

  test("accepts valid bounded redemption code payloads", () => {
    expect(adminCreateRedemptionCodeSchema.safeParse(valid).success).toBe(true);
    expect(
      adminCreateRedemptionCodeSchema.safeParse({
        name: "Perpetual Pack",
        credits: 100,
        maxTotalClaims: 5,
        maxPerUser: 5,
        lotTtlDays: null,
        expiresInDays: null,
      }).success,
    ).toBe(true);
  });

  test("rejects maxPerUser > maxTotalClaims, non-integer credits, invalid bounds, and unknown keys", () => {
    expect(
      adminCreateRedemptionCodeSchema.safeParse({ ...valid, maxTotalClaims: 2, maxPerUser: 3 })
        .success,
    ).toBe(false);
    expect(adminCreateRedemptionCodeSchema.safeParse({ ...valid, credits: 10.5 }).success).toBe(
      false,
    );
    expect(adminCreateRedemptionCodeSchema.safeParse({ ...valid, credits: 0 }).success).toBe(false);
    expect(adminCreateRedemptionCodeSchema.safeParse({ ...valid, credits: -5 }).success).toBe(
      false,
    );
    expect(adminCreateRedemptionCodeSchema.safeParse({ ...valid, maxTotalClaims: 0 }).success).toBe(
      false,
    );
    expect(adminCreateRedemptionCodeSchema.safeParse({ ...valid, maxPerUser: 0 }).success).toBe(
      false,
    );
    expect(adminCreateRedemptionCodeSchema.safeParse({ ...valid, lotTtlDays: 0 }).success).toBe(
      false,
    );
    expect(adminCreateRedemptionCodeSchema.safeParse({ ...valid, expiresInDays: -1 }).success).toBe(
      false,
    );
    expect(
      adminCreateRedemptionCodeSchema.safeParse({ ...valid, extraField: "nope" }).success,
    ).toBe(false);
  });
});

describe("redeemCodeRequestSchema", () => {
  test("accepts valid code strings and rejects empty, too-short, or unknown-key payloads", () => {
    expect(redeemCodeRequestSchema.safeParse({ code: "SXT-AB23-CD45-EF67" }).success).toBe(true);
    expect(redeemCodeRequestSchema.safeParse({ code: "" }).success).toBe(false);
    expect(redeemCodeRequestSchema.safeParse({ code: "   " }).success).toBe(false);
    expect(redeemCodeRequestSchema.safeParse({ code: "SHORT" }).success).toBe(false);
    expect(
      redeemCodeRequestSchema.safeParse({ code: "SXT-AB23-CD45-EF67", extra: true }).success,
    ).toBe(false);
  });
});
