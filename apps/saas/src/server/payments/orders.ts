import { and, desc, eq } from "drizzle-orm";
import { billingOrder, entitlement } from "../../db/schema";
import { getDb } from "../db";
import { getEnv } from "../env";
import { getOrCreateEntitlement } from "../entitlements";
import { getProvider } from "./index";
import { getCatalog } from "./catalog";
import type { ProductCode } from "../../config/products";

export class CheckoutConflict extends Error {}
export type OrderRow = typeof billingOrder.$inferSelect;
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
export function ownedOrder(id: string, userId: string) {
  return getDb().query.billingOrder.findFirst({
    where: and(eq(billingOrder.id, id), eq(billingOrder.userId, userId)),
  });
}
export async function listOrders(userId: string) {
  return getDb()
    .select()
    .from(billingOrder)
    .where(eq(billingOrder.userId, userId))
    .orderBy(desc(billingOrder.createdAt))
    .limit(50);
}
export async function createOrderCheckout(
  user: { id: string; email: string; name: string },
  productCode: ProductCode,
  requestKey: string,
  requestId: string,
) {
  const db = getDb();
  const env = getEnv();
  const provider = getProvider();
  const item = (await getCatalog()).find((item) => item.code === productCode);
  if (!item?.stripePriceId) throw new CheckoutConflict("Product is unavailable");
  if (productCode === "pro") {
    const existing = await getEnv()
      .DB.prepare(
        "SELECT id FROM billing_subscription WHERE user_id=? AND status IN ('active','trialing','past_due','incomplete') LIMIT 1",
      )
      .bind(user.id)
      .first();
    const retry = await db.query.billingOrder.findFirst({
      where: and(eq(billingOrder.userId, user.id), eq(billingOrder.requestKey, requestKey)),
    });
    if (existing && !retry)
      throw new CheckoutConflict("Manage your existing subscription in the billing portal");
  }
  const now = Date.now();
  await db
    .insert(billingOrder)
    .values({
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
    })
    .onConflictDoNothing();
  const order = await db.query.billingOrder.findFirst({
    where: and(eq(billingOrder.userId, user.id), eq(billingOrder.requestKey, requestKey)),
  });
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
  await db
    .update(entitlement)
    .set({ stripeCustomerId: customerId })
    .where(eq(entitlement.userId, user.id));
  await db.update(billingOrder).set({ customerId }).where(eq(billingOrder.id, order.id));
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
  await getEnv()
    .DB.prepare(
      "UPDATE billing_order SET checkout_session_id=?,checkout_url=?,status=CASE WHEN status='creating' THEN 'pending' ELSE status END,updated_at=? WHERE id=?",
    )
    .bind(checkout.sessionId, checkout.url, Date.now(), order.id)
    .run();
  return { url: checkout.url, orderId: order.id };
}
