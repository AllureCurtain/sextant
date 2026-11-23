import { getStore } from "../data";
import type { OrderRecord } from "../data/contracts";
import { getEnv } from "../env";
import { getOrCreateEntitlement } from "../entitlements";
import { getProvider } from "./index";
import { getCatalog } from "./catalog";
import type { ProductCode } from "../../config/products";

export class CheckoutConflict extends Error {}
export type OrderRow = OrderRecord;
export const publicOrder = (order: OrderRow) => ({
  id: order.id,
  productCode: order.productCode,
  productName: order.productName,
  amountCents: order.amountCents,
  currency: order.currency,
  credits: order.credits,
  status: order.status,
  createdAt: order.createdAt,
});
export const ownedOrder = (id: string, userId: string) => getStore().orders.findOwned(id, userId);
export const listOrders = (userId: string) => getStore().orders.list(userId);
export async function createOrderCheckout(
  user: { id: string; email: string; name: string },
  productCode: ProductCode,
  requestKey: string,
  requestId: string,
) {
  const store = getStore();
  const env = getEnv();
  const provider = getProvider();
  const item = (await getCatalog()).find((item) => item.code === productCode);
  if (!item?.stripePriceId) throw new CheckoutConflict("Product is unavailable");
  if (productCode === "pro") {
    const existing = await store.orders.hasActiveSubscription(user.id);
    const retry = await store.orders.findByRequest(user.id, requestKey);
    if (existing && !retry)
      throw new CheckoutConflict("Manage your existing subscription in the billing portal");
  }
  const now = Date.now();
  await store.orders.create({
    id: crypto.randomUUID(),
    userId: user.id,
    requestKey,
    productCode: item.code,
    productName: item.name,
    amountCents: item.amountCents,
    currency: item.currency,
    mode: item.mode,
    credits: item.credits,
    stripePriceId: item.stripePriceId,
    createdAt: now,
    updatedAt: now,
  });
  const order = await store.orders.findByRequest(user.id, requestKey);
  if (!order || order.productCode !== productCode)
    throw new CheckoutConflict("Idempotency key belongs to a different product");
  console.log(JSON.stringify({ requestId, orderId: order.id, action: "checkout" }));
  if (order.checkoutUrl) return { url: order.checkoutUrl, orderId: order.id };
  if (order.mode !== "payment" && order.mode !== "subscription")
    throw new Error("Invalid catalogue mode");
  const row = await getOrCreateEntitlement(user.id);
  const customerId =
    row.stripeCustomerId ??
    (await provider.createCustomer({ userId: user.id, email: user.email, name: user.name }))
      .customerId;
  await store.orders.attachCustomer(user.id, order.id, customerId);
  const checkout = await provider.createCheckout({
    orderId: order.id,
    userId: user.id,
    priceId: order.stripePriceId,
    mode: order.mode,
    amountCents: order.amountCents,
    currency: order.currency,
    customerId,
    successUrl: `${env.PUBLIC_SITE_URL}/dashboard?order=${order.id}`,
    cancelUrl: `${env.PUBLIC_SITE_URL}/dashboard?order=${order.id}&cancelled=1`,
  });
  await store.orders.markCheckout(order.id, checkout.sessionId, checkout.url);
  return { url: checkout.url, orderId: order.id };
}
