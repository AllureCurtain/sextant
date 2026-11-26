import { capabilities } from "@sextant/site-config";
import { PRODUCTS } from "../../config/products";
import { getEnv } from "../env";

export function catalogPrices(env: object): Record<string, string | null> {
  const values = env as Record<string, unknown>,
    result: Record<string, string | null> = {};
  const used = new Set<string>();
  for (const item of Object.values(PRODUCTS).filter((item) => item.active)) {
    const value = values[item.priceEnv];
    if (
      value !== undefined &&
      value !== "" &&
      (typeof value !== "string" || !/^price_[a-zA-Z0-9_]+$/.test(value))
    )
      throw new Error(`Invalid Stripe price configuration for ${item.code}`);
    const price = typeof value === "string" && value ? value : null;
    if (price && used.has(price))
      throw new Error("Stripe prices must identify one catalog product");
    if (price) used.add(price);
    result[item.code] = price;
  }
  return result;
}
/** New checkouts read validated source policy; historical settlement reads order snapshots. */
export async function getCatalog() {
  if (!capabilities.billing) return [];
  const prices = catalogPrices(getEnv());
  return Object.values(PRODUCTS)
    .filter((item) => item.active)
    .map((item) => ({ ...item, stripePriceId: prices[item.code] }));
}
