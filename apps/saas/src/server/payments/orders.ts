import { renderQrSvg } from "../../lib/qrcode-svg";
import { getStore } from "../data";
import type { OrderRecord } from "../data/contracts";
import { getEnv } from "../env";
import { getOrCreateEntitlement } from "../entitlements";
import { getProvider } from "./index";
import { catalogProviderPrices, getCatalog } from "./catalog";
import {
  billingConfigured,
  configuredPaymentProviders,
  type SupportedPaymentProvider,
} from "./config";
import type { ProductCode } from "../../config/products";

export class CheckoutConflict extends Error {
  readonly retryWithNewKey: boolean;

  constructor(message: string, retryWithNewKey = false) {
    super(message);
    this.retryWithNewKey = retryWithNewKey;
  }
}
export type OrderRow = OrderRecord;
export const publicOrder = (order: OrderRow) => ({
  id: order.id,
  productCode: order.productCode,
  productName: order.productName,
  planId: order.planId,
  interval: order.interval,
  amountCents: order.amountCents,
  currency: order.currency,
  credits: order.credits,
  status: order.status,
  createdAt: order.createdAt,
});
export const ownedOrder = (id: string, userId: string) => getStore().orders.findOwned(id, userId);
export const listOrders = (userId: string) => getStore().orders.list(userId);

function isCustomerCompatible(
  customerId: string | null,
  provider: SupportedPaymentProvider,
): boolean {
  if (!customerId) return false;
  if (provider === "stripe") return customerId.startsWith("cus_");
  if (provider === "creem")
    return (
      !customerId.startsWith("cus_") &&
      !customerId.startsWith("alipay_pending_") &&
      !customerId.startsWith("wechat_pending_")
    );
  return customerId.startsWith(`${provider}_pending_`);
}

function formatCheckoutPayload(
  url: string,
  orderId: string,
  provider: SupportedPaymentProvider,
  checkoutMode: "redirect" | "qrcode",
) {
  return {
    url,
    orderId,
    provider,
    checkoutMode,
    ...(checkoutMode === "qrcode" ? { qrCodeSvg: renderQrSvg(url) } : {}),
  };
}

export async function createOrderCheckout(
  user: { id: string; email: string; name: string },
  productCode: ProductCode,
  requestKey: string,
  requestId: string,
  clientIp?: string,
  requestedProvider?: SupportedPaymentProvider,
) {
  const env = getEnv();
  if (!billingConfigured(env)) throw new Error("Checkout configuration unavailable");
  const configured = configuredPaymentProviders(env);
  const store = getStore();
  const item = (await getCatalog()).find((entry) => entry.code === productCode);
  if (!item) throw new CheckoutConflict("Product is unavailable");

  let resolvedProvider: SupportedPaymentProvider | undefined;
  let resolvedPriceId: string | null = null;
  if (requestedProvider) {
    if (!configured.includes(requestedProvider)) {
      throw new CheckoutConflict("Selected payment provider is unavailable");
    }
    resolvedPriceId = catalogProviderPrices(env, requestedProvider)[productCode] ?? null;
    if (!resolvedPriceId) {
      throw new CheckoutConflict("Product is unavailable for the selected payment provider");
    }
    resolvedProvider = requestedProvider;
  } else {
    for (const candidate of configured) {
      const candidatePrice = catalogProviderPrices(env, candidate)[productCode] ?? null;
      if (candidatePrice) {
        resolvedProvider = candidate;
        resolvedPriceId = candidatePrice;
        break;
      }
    }
    if (!resolvedProvider && item.stripePriceId && configured[0]) {
      resolvedProvider = configured[0];
      resolvedPriceId = item.stripePriceId;
    }
  }
  if (!resolvedProvider || !resolvedPriceId) {
    throw new CheckoutConflict("Product is unavailable");
  }

  const provider = getProvider(resolvedProvider);
  const isDirectCny = resolvedProvider === "alipay" || resolvedProvider === "wechat";
  const orderCurrency = isDirectCny ? "cny" : item.currency;
  const orderAmountCents = isDirectCny
    ? (item.cnyAmountCents ?? item.amountCents)
    : item.amountCents;

  const now = Date.now();
  const order = await store.orders.create({
    id: crypto.randomUUID(),
    userId: user.id,
    requestKey,
    productCode: item.code,
    productName: item.name,
    planId: item.planId,
    interval: item.interval,
    amountCents: orderAmountCents,
    currency: orderCurrency,
    mode: item.mode,
    credits: item.credits,
    stripePriceId: resolvedPriceId,
    checkoutExpiresAt: item.mode === "subscription" ? Math.floor(now / 1000) + 86400 : null,
    createdAt: now,
    updatedAt: now,
  });
  if (!order) throw new CheckoutConflict("Manage your existing subscription in the billing portal");
  if (order.productCode !== productCode)
    throw new CheckoutConflict("Idempotency key belongs to a different product");
  console.log(
    JSON.stringify({
      requestId,
      orderId: order.id,
      provider: resolvedProvider,
      action: "checkout",
    }),
  );
  if (order.mode === "subscription") {
    if (!["creating", "pending"].includes(order.status))
      throw new CheckoutConflict(
        "Checkout is closed. Review billing before starting a new request",
        order.status === "expired",
      );
    // One immutable expiry also fences delayed session creation after recovery.
    const expired = Date.now() >= order.createdAt + 86400000;
    if (order.checkoutSessionId || expired) {
      const current = order.customerId
        ? await provider.inspectCheckout({
            orderId: order.id,
            userId: user.id,
            customerId: order.customerId,
            sessionId: order.checkoutSessionId,
          })
        : null;
      if (current?.status === "open" && current.url)
        return formatCheckoutPayload(current.url, order.id, resolvedProvider, "redirect");
      if (current?.status === "complete")
        throw new CheckoutConflict("Payment is awaiting confirmation. Review your billing history");
      if (current?.status === "expired" || (expired && !current)) {
        await store.orders.expire(order.id, user.id);
        throw new CheckoutConflict("Checkout expired. Start a new request to continue", true);
      }
      throw new Error("Checkout state unavailable");
    }
    if (Date.now() >= order.createdAt + 23 * 3600000)
      throw new CheckoutConflict(
        "Checkout recovery is waiting for its expiry. Retry after 24 hours from the original request",
      );
  } else if (order.checkoutUrl) {
    const resumedMode: "redirect" | "qrcode" =
      order.checkoutUrl.startsWith("weixin://") ||
      (resolvedProvider === "wechat" && env.WECHAT_CHECKOUT_MODE !== "h5") ||
      (resolvedProvider === "alipay" && env.ALIPAY_CHECKOUT_MODE === "qrcode")
        ? "qrcode"
        : "redirect";
    return formatCheckoutPayload(order.checkoutUrl, order.id, resolvedProvider, resumedMode);
  }
  if (order.mode !== "payment" && order.mode !== "subscription")
    throw new Error("Invalid catalogue mode");
  const row = await getOrCreateEntitlement(user.id);
  const customerId = isCustomerCompatible(row.stripeCustomerId, resolvedProvider)
    ? row.stripeCustomerId!
    : (await provider.createCustomer({ userId: user.id, email: user.email, name: user.name }))
        .customerId;
  await store.orders.attachCustomer(user.id, order.id, customerId);
  const checkout = await provider.createCheckout({
    orderId: order.id,
    userId: user.id,
    priceId: order.stripePriceId,
    mode: order.mode,
    interval: order.interval,
    amountCents: order.amountCents,
    currency: order.currency,
    customerId,
    customerEmail: user.email,
    successUrl: `${env.PUBLIC_SITE_URL}/dashboard?order=${order.id}`,
    cancelUrl: `${env.PUBLIC_SITE_URL}/dashboard?order=${order.id}&cancelled=1`,
    ...(order.checkoutExpiresAt ? { expiresAt: order.checkoutExpiresAt } : {}),
    ...(clientIp ? { clientIp } : {}),
  });
  await store.orders.markCheckout(order.id, checkout.sessionId, checkout.url);
  const checkoutMode = checkout.checkoutMode ?? "redirect";
  return formatCheckoutPayload(checkout.url, order.id, resolvedProvider, checkoutMode);
}
