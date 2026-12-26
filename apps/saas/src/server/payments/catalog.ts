import { capabilities } from "@sextant/site-config";
import { ALIPAY_CAPABILITIES } from "@paykeel/provider-alipay";
import { WECHATPAY_CAPABILITIES } from "@paykeel/provider-wechat";
import { PRODUCTS } from "../../config/products";
import { getEnv } from "../env";

const CREEM_PRODUCT_ENV_MAP: Record<string, string> = {
  STRIPE_PRICE_ID: "CREEM_PRO_PRODUCT_ID",
  STRIPE_PRO_YEARLY_PRICE_ID: "CREEM_PRO_YEARLY_PRODUCT_ID",
  STRIPE_CREDIT_PACK_PRICE_ID: "CREEM_CREDIT_PACK_PRODUCT_ID",
};

export function catalogPrices(env: object): Record<string, string | null> {
  const values = env as Record<string, unknown>,
    result: Record<string, string | null> = {};
  const activeProvider =
    typeof values.PAYMENT_PROVIDER === "string" && values.PAYMENT_PROVIDER
      ? values.PAYMENT_PROVIDER
      : "stripe";

  // Direct domestic gateways price orders directly in CNY minor units (fen) and do not support subscriptions.
  if (activeProvider === "alipay" || activeProvider === "wechat") {
    const providerCaps = activeProvider === "alipay" ? ALIPAY_CAPABILITIES : WECHATPAY_CAPABILITIES;
    for (const item of Object.values(PRODUCTS).filter((item) => item.active)) {
      if (item.mode === "subscription" && !providerCaps.subscription) {
        result[item.code] = null;
        continue;
      }
      if (item.mode === "payment" && providerCaps.oneTimePayment && item.currency === "cny") {
        result[item.code] = `${activeProvider}_direct_${item.code}`;
      } else {
        result[item.code] = null;
      }
    }
    return result;
  }

  const isCreem = activeProvider === "creem";
  const pattern = isCreem ? /^prod_[a-zA-Z0-9_]+$/ : /^price_[a-zA-Z0-9_]+$/;
  const label = isCreem ? "Creem product" : "Stripe price";
  const used = new Set<string>();
  for (const item of Object.values(PRODUCTS).filter((item) => item.active)) {
    const creemEnvKey = CREEM_PRODUCT_ENV_MAP[item.priceEnv];
    const value =
      isCreem && creemEnvKey && values[creemEnvKey] !== undefined && values[creemEnvKey] !== ""
        ? values[creemEnvKey]
        : isCreem
          ? values[creemEnvKey ?? item.priceEnv]
          : values[item.priceEnv];
    if (value !== undefined && value !== "" && (typeof value !== "string" || !pattern.test(value)))
      throw new Error(`Invalid ${label} configuration for ${item.code}`);
    const price = typeof value === "string" && value ? value : null;
    if (price && used.has(price)) throw new Error(`${label}s must identify one catalog product`);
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
