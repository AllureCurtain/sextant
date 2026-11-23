import { eq } from "drizzle-orm";
import { billingOrder, settledPayment } from "../../../db/schema";
import { refundCredits } from "../../../config/products";
import { getDb } from "./client";
import { getEnv } from "../../env";
import { getOrCreateEntitlement } from "./credits";
import type {
  NormalizedPaymentEvent,
  Settlement,
  SubscriptionSnapshot,
} from "../../payments/types";
import type { OrderRecord as OrderRow } from "../contracts";

/** All effects, including the processed-event marker, commit in one D1 transaction. */
export async function reconcilePaymentEvent(event: NormalizedPaymentEvent, requestId: string) {
  const db = getEnv().DB;
  const queries: D1PreparedStatement[] = [];
  const now = Date.now();
  let order: OrderRow | undefined;
  let grantIndex = -1;
  const exec = (sql: string, ...values: (string | number | null)[]) =>
    queries.push(db.prepare(sql).bind(...values));
  function verifyOrder(
    row: OrderRow,
    userId: string | undefined,
    customerId: string,
    priceId: string,
    quantity: number,
  ) {
    if (
      row.userId !== userId ||
      row.customerId !== customerId ||
      row.stripePriceId !== priceId ||
      quantity !== 1
    )
      throw new Error("Payment ownership or product mismatch");
  }
  function refund(paymentId: string, amountCents: number, credits: number, refundedCents: number) {
    const reversed = refundCredits(credits, refundedCents, amountCents);
    exec(
      `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,order_id,created_at)
      SELECT ?,o.user_id,-(?-p.reversed_credits),'refund',?,p.order_id,?
      FROM settled_payment p JOIN billing_order o ON o.id=p.order_id
      WHERE p.id=? AND o.user_id IS NOT NULL AND ?>p.refunded_cents`,
      crypto.randomUUID(),
      reversed,
      `refund:${paymentId}:${refundedCents}`,
      now,
      paymentId,
      refundedCents,
    );
    exec(
      "UPDATE settled_payment SET refunded_cents=max(refunded_cents,?),reversed_credits=max(reversed_credits,?) WHERE id=?",
      refundedCents,
      reversed,
      paymentId,
    );
    exec(
      `UPDATE billing_order SET status=CASE WHEN (SELECT refunded_cents FROM settled_payment WHERE id=?)=amount_cents THEN 'refunded' ELSE 'partially_refunded' END,updated_at=?
      WHERE initial_settlement_key=? AND (SELECT refunded_cents FROM settled_payment WHERE id=?)>0`,
      paymentId,
      now,
      paymentId,
      paymentId,
    );
  }
  function grant(row: OrderRow, payment: Settlement, kind: string) {
    if (payment.amountCents !== row.amountCents || payment.currency !== row.currency)
      throw new Error("Settled amount does not match order snapshot");
    grantIndex = queries.length;
    exec(
      "INSERT INTO settled_payment (id,order_id,payment_intent_id,invoice_id,amount_cents,credits,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
      payment.id,
      row.id,
      payment.paymentIntentId,
      payment.invoiceId ?? null,
      payment.amountCents,
      row.credits,
      now,
    );
    exec(
      `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,order_id,created_at)
      SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM credit_ledger WHERE source_key=?)`,
      crypto.randomUUID(),
      row.userId,
      row.credits,
      kind,
      `grant:${payment.id}`,
      row.id,
      now,
      `grant:${payment.id}`,
    );
    exec(
      "UPDATE billing_order SET initial_settlement_key=coalesce(initial_settlement_key,?),status=CASE WHEN initial_settlement_key IS NULL THEN 'paid' ELSE status END,updated_at=? WHERE id=?",
      payment.id,
      now,
      row.id,
    );
    if (payment.refundedCents > 0)
      refund(payment.id, payment.amountCents, row.credits, payment.refundedCents);
  }
  function subscription(row: OrderRow, snapshot: SubscriptionSnapshot) {
    verifyOrder(row, snapshot.userId, snapshot.customerId, snapshot.priceId, snapshot.quantity);
    if (row.mode !== "subscription") throw new Error("Unexpected subscription for one-time order");
    exec(
      `INSERT INTO billing_subscription (id,order_id,user_id,customer_id,status,cancel_at_period_end,event_created) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET status=excluded.status,cancel_at_period_end=excluded.cancel_at_period_end,event_created=max(billing_subscription.event_created,excluded.event_created)
      WHERE excluded.status='canceled' OR (billing_subscription.status!='canceled' AND excluded.event_created>=billing_subscription.event_created)`,
      snapshot.id,
      row.id,
      row.userId,
      snapshot.customerId,
      snapshot.status,
      Number(snapshot.cancelScheduled),
      event.created,
    );
    exec("UPDATE billing_order SET subscription_id=? WHERE id=?", snapshot.id, row.id);
    // A canceled historical subscription cannot clear a newer active subscription.
    const active = `SELECT s.id FROM billing_subscription s WHERE s.user_id=entitlement.user_id AND s.status IN ('active','trialing') AND EXISTS (SELECT 1 FROM settled_payment p WHERE p.order_id=s.order_id) ORDER BY s.event_created DESC LIMIT 1`;
    exec(
      `UPDATE entitlement SET stripe_subscription_id=coalesce((${active}),?),plan=CASE WHEN (${active}) IS NOT NULL THEN 'pro' ELSE NULL END,status=CASE WHEN (${active}) IS NOT NULL THEN 'active' ELSE coalesce((SELECT status FROM billing_subscription WHERE user_id=? ORDER BY event_created DESC LIMIT 1),'free') END,updated_at=? WHERE user_id=?`,
      snapshot.id,
      row.userId,
      now,
      row.userId,
    );
  }

  if (
    event.action === "checkout" ||
    event.action === "invoice" ||
    event.action === "subscription"
  ) {
    const orderId = event.action === "subscription" ? event.subscription.orderId : event.orderId;
    if (orderId) {
      order = await getDb().query.billingOrder.findFirst({ where: eq(billingOrder.id, orderId) });
      if (!order) {
        const customerId =
          event.action === "subscription" ? event.subscription.customerId : event.customerId;
        const known = await db
          .prepare("SELECT user_id FROM entitlement WHERE stripe_customer_id=?")
          .bind(customerId)
          .first();
        if (known) throw new Error("Order not yet available; retry event");
      }
      if (order?.userId) {
        await getOrCreateEntitlement(order.userId);
        if (event.action === "checkout") {
          verifyOrder(order, event.userId, event.customerId, event.priceId, event.quantity);
          if (
            order.mode !== event.mode ||
            order.amountCents !== event.amountCents ||
            order.currency !== event.currency ||
            (order.checkoutSessionId && order.checkoutSessionId !== event.sessionId)
          )
            throw new Error("Checkout does not match order");
          exec(
            "UPDATE billing_order SET checkout_session_id=?,subscription_id=coalesce(?,subscription_id),status=CASE WHEN initial_settlement_key IS NULL THEN ? ELSE status END,updated_at=? WHERE id=?",
            event.sessionId,
            event.subscriptionId,
            event.status === "paid" ? "pending" : event.status,
            now,
            order.id,
          );
          if (event.settlement) grant(order, event.settlement, "purchase");
        } else if (event.action === "invoice") {
          verifyOrder(order, event.userId, event.customerId, event.priceId, event.quantity);
          if (order.mode !== "subscription")
            throw new Error("Invoice does not match subscription order");
          if (
            event.paid &&
            ["subscription_create", "subscription_cycle"].includes(event.reason ?? "")
          )
            grant(
              order,
              event.settlement,
              event.reason === "subscription_create"
                ? "subscription_initial"
                : "subscription_renewal",
            );
          else if (!event.paid)
            exec(
              "UPDATE billing_order SET status='failed',updated_at=? WHERE id=? AND initial_settlement_key IS NULL",
              now,
              order.id,
            );
          subscription(order, event.subscription);
        } else subscription(order, event.subscription);
      }
    }
  } else if (event.action === "refund") {
    const payment = await getDb().query.settledPayment.findFirst({
      where: eq(settledPayment.paymentIntentId, event.paymentIntentId),
    });
    if (!payment) {
      const account = await db
        .prepare("SELECT user_id FROM entitlement WHERE stripe_customer_id=?")
        .bind(event.customerId)
        .first();
      if (account) throw new Error("Refund arrived before settlement; retry event");
    } else {
      order = await getDb().query.billingOrder.findFirst({
        where: eq(billingOrder.id, payment.orderId),
      });
      if (
        !order ||
        order.customerId !== event.customerId ||
        order.currency !== event.currency ||
        payment.amountCents !== event.amountCents
      )
        throw new Error("Refund ownership or amount mismatch");
      if (order.userId)
        refund(payment.id, payment.amountCents, payment.credits, event.refundedCents);
    }
  }
  exec(
    "INSERT INTO stripe_event (id,type,processed_at) VALUES (?,?,?) ON CONFLICT DO NOTHING",
    event.id,
    event.type,
    now,
  );
  const results = await db.batch(queries);
  console.log(
    JSON.stringify({
      requestId,
      eventId: event.id,
      eventType: event.type,
      orderId: order?.id ?? null,
      action: event.action,
    }),
  );
  return { grantApplied: grantIndex >= 0 && results[grantIndex].meta.changes === 1, order };
}
