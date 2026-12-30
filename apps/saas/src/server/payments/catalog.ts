import { capabilities } from "@sextant/site-config";
import { ALIPAY_CAPABILITIES } from "@paykeel/provider-alipay";
import { WECHATPAY_CAPABILITIES } from "@paykeel/provider-wechat";
import { PRODUCTS } from "../../config/products";
import { getEnv } from "../env";
import {
  configuredPaymentProviders,
  enabledPaymentProviders,
  type BillingEnvironment,
  type SupportedPaymentProvider,
} from "./config";

const CREEM_PRODUCT_ENV_MAP: Record<string, string> = {
  STRIPE_PRICE_ID: "CREEM_PRO_PRODUCT_ID",
  STRIPE_PRO_YEARLY_PRICE_ID: "CREEM_PRO_YEARLY_PRODUCT_ID",
  STRIPE_CREDIT_PACK_PRICE_ID: "CREEM_CREDIT_PACK_PRODUCT_ID",
};

/** Resolve provider-specific price/product identifiers for all active catalog products. */
export function catalogProviderPrices(
  env: object,
  provider: SupportedPaymentProvider,
): Record<string, string | null> {
  const values = env as Record<string, unknown>;
  const result: Record<string, string | null> = {};
  const activeProducts = Object.values(PRODUCTS).filter((item) => item.active);

  // Direct domestic gateways price orders in CNY minor units (fen) and do not support subscriptions.
  if (provider === "alipay" || provider === "wechat") {
    const providerCaps = provider === "alipay" ? ALIPAY_CAPABILITIES : WECHATPAY_CAPABILITIES;
    for (const item of activeProducts) {
      if (item.mode === "subscription" && !providerCaps.subscription) {
        result[item.code] = null;
        continue;
      }
      const hasCnyPrice =
        item.currency === "cny" ||
        (typeof item.cnyAmountCents === "number" && item.cnyAmountCents > 0);
      if (item.mode === "payment" && providerCaps.oneTimePayment && hasCnyPrice) {
        result[item.code] = `${provider}_direct_${item.code}`;
      } else {
        result[item.code] = null;
      }
    }
    return result;
  }

  const isCreem = provider === "creem";
  const pattern = isCreem ? /^prod_[a-zA-Z0-9_]+$/ : /^price_[a-zA-Z0-9_]+$/;
  const label = isCreem ? "Creem product" : "Stripe price";
  const used = new Set<string>();
  for (const item of activeProducts) {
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

export function catalogPrices(env: object): Record<string, string | null> {
  const providers = enabledPaymentProviders(env);
  const activeProducts = Object.values(PRODUCTS).filter((item) => item.active);
  if (providers.length === 0) {
    return Object.fromEntries(activeProducts.map((item) => [item.code, null]));
  }
  if (providers.length === 1) {
    return catalogProviderPrices(env, providers[0]);
  }
  const perProvider = providers.map((provider) => catalogProviderPrices(env, provider));
  const result: Record<string, string | null> = {};
  for (const item of activeProducts) {
    const first = perProvider.find((prices) => prices[item.code] !== null);
    result[item.code] = first ? first[item.code] : null;
  }
  return result;
}

/** Resolve all configured payment channels eligible for each active product. */
export function catalogChannels(env: object): Record<string, SupportedPaymentProvider[]> {
  const configured = configuredPaymentProviders(env as BillingEnvironment);
  const activeProducts = Object.values(PRODUCTS).filter((item) => item.active);
  const perProvider = new Map<SupportedPaymentProvider, Record<string, string | null>>(
    configured.map((provider) => [provider, catalogProviderPrices(env, provider)]),
  );
  const result: Record<string, SupportedPaymentProvider[]> = {};
  for (const item of activeProducts) {
    result[item.code] = configured.filter(
      (provider) => perProvider.get(provider)?.[item.code] !== null,
    );
  }
  return result;
}

/** Public CNY price in fen for each active product when eligible for direct CNY channels. */
export function catalogCnyPrices(): Record<string, number | null> {
  const result: Record<string, number | null> = {};
  for (const item of Object.values(PRODUCTS).filter((item) => item.active)) {
    result[item.code] =
      item.mode === "payment"
        ? item.currency === "cny"
          ? item.amountCents
          : (item.cnyAmountCents ?? null)
        : null;
  }
  return result;
}

/** New checkouts read validated source policy; historical settlement reads order snapshots. */
export async function getCatalog() {
  if (!capabilities.billing) return [];
  const env = getEnv();
  const prices = catalogPrices(env);
  const channels = catalogChannels(env);
  return Object.values(PRODUCTS)
    .filter((item) => item.active)
    .map((item) => ({
      ...item,
      stripePriceId: prices[item.code],
      channels: channels[item.code] ?? [],
    }));
}
