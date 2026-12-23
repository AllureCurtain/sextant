import type { PaymentAlertTarget } from "../contracts";
import { applyReconciliation } from "../reconciliation";
import { eq } from "drizzle-orm";
import { billingOrder, settledPayment } from "../../../db/schema";
import { refundCredits } from "../../../config/products";
import { getDb } from "./client";
import { requireD1 } from "./binding";
import { getOrCreateEntitlement } from "./credits";
import type {
  NormalizedPaymentEvent,
  Settlement,
  SubscriptionSnapshot,
} from "../../payments/types";
import type { OrderRecord as OrderRow } from "../contracts";

/** All effects, including the processed-event marker, commit in one D1 transaction. */
export async function reconcilePaymentEvent(
  event: NormalizedPaymentEvent,
  requestId: string,
  alert?: PaymentAlertTarget,
) {
  const db = requireD1();
  const queries: D1PreparedStatement[] = [];
  const now = Date.now();
  let grantIndex = -1;
  const exec = (sql: string, ...values: (string | number | null)[]) =>
    queries.push(db.prepare(sql).bind(...values));
  function refund(paymentId: string, amountCents: number, credits: number, refundedCents: number) {
    const reversed = refundCredits(credits, refundedCents, amountCents);
    exec(
      `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,order_id,payment_id,created_at)
      SELECT ?,o.user_id,-(?-p.reversed_credits),'refund',?,p.order_id,?,?
      FROM settled_payment p JOIN billing_order o ON o.id=p.order_id
      WHERE p.id=? AND o.user_id IS NOT NULL AND ?>p.refunded_cents`,
      crypto.randomUUID(),
      reversed,
      `refund:${paymentId}:${refundedCents}`,
      paymentId,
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
      `UPDATE billing_order SET status=CASE WHEN (SELECT refunded_cents=amount_cents FROM settled_payment WHERE id=?) THEN 'refunded' ELSE 'partially_refunded' END,updated_at=?
      WHERE initial_settlement_key=? AND (SELECT refunded_cents FROM settled_payment WHERE id=?)>0`,
      paymentId,
      now,
      paymentId,
      paymentId,
    );
  }
  function grant(row: OrderRow, payment: Settlement, kind: string) {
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
    if (alert)
      exec(
        "INSERT INTO payment_alert (id,provider,target,product_name,amount_cents,currency,available_at,created_at) SELECT ?,?,?,?,?,?,?,? WHERE changes()=1 ON CONFLICT(id) DO NOTHING",
        payment.id,
        alert.provider,
        alert.target,
        row.productName,
        payment.amountCents,
        payment.currency,
        now,
        now,
      );
    exec(
      `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,order_id,payment_id,created_at)
      SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM credit_ledger WHERE source_key=?)`,
      crypto.randomUUID(),
      row.userId,
      row.credits,
      kind,
      `grant:${payment.id}`,
      row.id,
      payment.id,
      now,
      `grant:${payment.id}`,
    );
    exec(
      "UPDATE billing_order SET initial_settlement_key=coalesce(initial_settlement_key,?),status=CASE WHEN initial_settlement_key IS NULL THEN 'paid' ELSE status END,updated_at=? WHERE id=?",
      payment.id,
      now,
      row.id,
    );
  }
  function subscription(row: OrderRow, snapshot: SubscriptionSnapshot) {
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
      `UPDATE entitlement SET stripe_subscription_id=coalesce((${active}),?),plan=(SELECT o.plan_id FROM billing_order o JOIN billing_subscription s ON s.order_id=o.id WHERE s.id=(${active})),status=CASE WHEN (${active}) IS NOT NULL THEN 'active' ELSE coalesce((SELECT status FROM billing_subscription WHERE user_id=? ORDER BY event_created DESC LIMIT 1),'free') END,updated_at=? WHERE user_id=?`,
      snapshot.id,
      row.userId,
      now,
      row.userId,
    );
  }

  return applyReconciliation(event, requestId, {
    findOrder: (id) => getDb().query.billingOrder.findFirst({ where: eq(billingOrder.id, id) }),
    findPayment: (id) =>
      getDb().query.settledPayment.findFirst({ where: eq(settledPayment.paymentIntentId, id) }),
    async hasCustomer(id) {
      return Boolean(
        await db
          .prepare("SELECT user_id FROM entitlement WHERE stripe_customer_id=?")
          .bind(id)
          .first(),
      );
    },
    ensureCredits: getOrCreateEntitlement,
    async promoteCustomer(row, customerId) {
      if (!row.userId || !row.customerId) return;
      exec(
        "UPDATE entitlement SET stripe_customer_id=?,updated_at=? WHERE user_id=? AND (stripe_customer_id IS NULL OR stripe_customer_id=?)",
        customerId,
        now,
        row.userId,
        row.customerId,
      );
      exec(
        "UPDATE billing_order SET customer_id=?,updated_at=? WHERE user_id=? AND (id=? OR customer_id=?)",
        customerId,
        now,
        row.userId,
        row.id,
        row.customerId,
      );
    },
    async checkout(row, value) {
      exec(
        "UPDATE billing_order SET checkout_session_id=?,subscription_id=coalesce(?,subscription_id),status=CASE WHEN initial_settlement_key IS NULL THEN ? ELSE status END,updated_at=? WHERE id=?",
        value.sessionId,
        value.subscriptionId,
        value.status === "paid" ? "pending" : value.status,
        now,
        row.id,
      );
    },
    async grant(row, payment, kind) {
      grant(row, payment, kind);
    },
    async refund(id, amount, credits, refunded) {
      refund(id, amount, credits, refunded);
    },
    async subscription(row, snapshot) {
      subscription(row, snapshot);
    },
    async failOrder(row) {
      exec(
        "UPDATE billing_order SET status='failed',updated_at=? WHERE id=? AND initial_settlement_key IS NULL",
        now,
        row.id,
      );
    },
    async finish(value) {
      exec(
        "INSERT INTO stripe_event (id,type,processed_at) VALUES (?,?,?) ON CONFLICT DO NOTHING",
        value.id,
        value.type,
        now,
      );
      const results = await db.batch(queries);
      return grantIndex >= 0 && results[grantIndex].meta.changes === 1;
    },
  });
}
