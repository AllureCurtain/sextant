/** Server-owned catalogue policy. Money and credits use integer minor units. */
export const PRODUCTS = {
  pro: {
    code: "pro",
    name: "Pro",
    amountCents: 1900,
    currency: "usd",
    mode: "subscription",
    credits: 1000,
    priceEnv: "STRIPE_PRICE_ID",
  },
  "credit-pack": {
    code: "credit-pack",
    name: "Credit pack",
    amountCents: 900,
    currency: "usd",
    mode: "payment",
    credits: 100,
    priceEnv: "STRIPE_CREDIT_PACK_PRICE_ID",
  },
} as const;

export type ProductCode = keyof typeof PRODUCTS;

export function refundCredits(credits: number, refundedCents: number, amountCents: number): number {
  if (
    ![credits, refundedCents, amountCents].every(Number.isSafeInteger) ||
    credits < 0 ||
    amountCents <= 0 ||
    refundedCents < 0 ||
    refundedCents > amountCents
  )
    throw new Error("Invalid refund units");
  return Number((BigInt(credits) * BigInt(refundedCents)) / BigInt(amountCents));
}
