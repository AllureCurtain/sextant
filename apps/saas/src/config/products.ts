import { commerce } from "./commerce";
import type { CommerceProduct } from "./commerce-schema";
export const PRODUCTS: Record<string, CommerceProduct> = Object.fromEntries(
  commerce.products.map((item) => [item.code, item]),
);
export type ProductCode = string;
export function enabledProduct(code: string): boolean {
  return Object.hasOwn(PRODUCTS, code) && PRODUCTS[code].active;
}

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
