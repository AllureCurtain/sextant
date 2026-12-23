import type { PaymentAlertTarget } from "../contracts";
import { eq, sql } from "drizzle-orm";
import {
  billingOrder,
  creditLedger,
  entitlement,
  settledPayment,
  paymentAlert,
  stripeEvent,
} from "../../../db/postgres-schema";
import { refundCredits } from "../../../config/products";
import type { NormalizedPaymentEvent } from "../../payments/types";
import { applyReconciliation } from "../reconciliation";
import { getDb } from "./client";
import { ensureCredits } from "./credits";

export async function reconcilePaymentEvent(
  event: NormalizedPaymentEvent,
  requestId: string,
  alert?: PaymentAlertTarget,
) {
  return getDb().transaction(async (tx) => {
    // Event locks avoid duplicate deliveries; account locks serialize related events.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`event:${event.id}`},0))`);
    if (await tx.query.stripeEvent.findFirst({ where: eq(stripeEvent.id, event.id) }))
      return { grantApplied: false, order: undefined };
    const now = Date.now();
    let grantApplied = false;
    return applyReconciliation(event, requestId, {
      async findOrder(id) {
        const row = await tx.query.billingOrder.findFirst({ where: eq(billingOrder.id, id) });
        if (row?.userId) {
          await tx
            .select()
            .from(entitlement)
            .where(eq(entitlement.userId, row.userId))
            .for("update");
        }
        // Refresh after waiting for a concurrent payment, refund or account deletion.
        return tx.query.billingOrder.findFirst({ where: eq(billingOrder.id, id) });
      },
      findPayment: (id) =>
        tx.query.settledPayment.findFirst({ where: eq(settledPayment.paymentIntentId, id) }),
      async hasCustomer(id) {
        return Boolean(
          await tx.query.entitlement.findFirst({ where: eq(entitlement.stripeCustomerId, id) }),
        );
      },
      ensureCredits: (id) => ensureCredits(tx, id),
      async promoteCustomer(row, customerId) {
        if (!row.userId || !row.customerId) return;
        await tx.execute(
          sql`UPDATE entitlement SET stripe_customer_id=${customerId},updated_at=${new Date(now)} WHERE user_id=${row.userId} AND (stripe_customer_id IS NULL OR stripe_customer_id=${row.customerId})`,
        );
        await tx.execute(
          sql`UPDATE billing_order SET customer_id=${customerId},updated_at=${now} WHERE user_id=${row.userId} AND (id=${row.id} OR customer_id=${row.customerId})`,
        );
      },
      async checkout(row, value) {
        await tx.execute(sql`UPDATE billing_order SET checkout_session_id=${value.sessionId},
          subscription_id=coalesce(${value.subscriptionId},subscription_id),
          status=CASE WHEN initial_settlement_key IS NULL THEN ${value.status === "paid" ? "pending" : value.status} ELSE status END,
          updated_at=${now} WHERE id=${row.id}`);
      },
      async grant(row, payment, kind) {
        const inserted = await tx
          .insert(settledPayment)
          .values({
            id: payment.id,
            orderId: row.id,
            paymentIntentId: payment.paymentIntentId,
            invoiceId: payment.invoiceId ?? null,
            amountCents: payment.amountCents,
            credits: row.credits,
            createdAt: now,
          })
          .onConflictDoNothing({ target: settledPayment.id })
          .returning({ id: settledPayment.id });
        grantApplied = inserted.length > 0;
        if (grantApplied && alert)
          await tx
            .insert(paymentAlert)
            .values({
              id: payment.id,
              provider: alert.provider,
              target: alert.target,
              productName: row.productName,
              amountCents: payment.amountCents,
              currency: payment.currency,
              availableAt: now,
              createdAt: now,
            })
            .onConflictDoNothing();
        await tx
          .insert(creditLedger)
          .values({
            id: crypto.randomUUID(),
            userId: row.userId,
            amount: row.credits,
            kind,
            sourceKey: `grant:${payment.id}`,
            orderId: row.id,
            paymentId: payment.id,
            createdAt: now,
          })
          .onConflictDoNothing();
        await tx.execute(sql`UPDATE billing_order SET initial_settlement_key=coalesce(initial_settlement_key,${payment.id}),
          status=CASE WHEN initial_settlement_key IS NULL THEN 'paid' ELSE status END,updated_at=${now} WHERE id=${row.id}`);
      },
      async refund(id, amount, credits, refunded) {
        const reversed = refundCredits(credits, refunded, amount);
        await tx.execute(sql`INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,order_id,payment_id,created_at)
          SELECT ${crypto.randomUUID()},o.user_id,-(${reversed}::bigint-p.reversed_credits),'refund',${`refund:${id}:${refunded}`},p.order_id,${id},${now}::bigint
          FROM settled_payment p JOIN billing_order o ON o.id=p.order_id
          WHERE p.id=${id} AND o.user_id IS NOT NULL AND ${refunded}::bigint>p.refunded_cents`);
        await tx.execute(
          sql`UPDATE settled_payment SET refunded_cents=greatest(refunded_cents,${refunded}::bigint),reversed_credits=greatest(reversed_credits,${reversed}::bigint) WHERE id=${id}`,
        );
        await tx.execute(sql`UPDATE billing_order SET status=CASE WHEN (SELECT refunded_cents=amount_cents FROM settled_payment WHERE id=${id}) THEN 'refunded' ELSE 'partially_refunded' END,updated_at=${now}
          WHERE initial_settlement_key=${id} AND (SELECT refunded_cents FROM settled_payment WHERE id=${id})>0`);
      },
      async subscription(row, snapshot) {
        await tx.execute(sql`INSERT INTO billing_subscription (id,order_id,user_id,customer_id,status,cancel_at_period_end,event_created)
          VALUES (${snapshot.id},${row.id},${row.userId},${snapshot.customerId},${snapshot.status},${snapshot.cancelScheduled},${event.created})
          ON CONFLICT(id) DO UPDATE SET status=excluded.status,cancel_at_period_end=excluded.cancel_at_period_end,event_created=greatest(billing_subscription.event_created,excluded.event_created)
          WHERE excluded.status='canceled' OR (billing_subscription.status!='canceled' AND excluded.event_created>=billing_subscription.event_created)`);
        await tx
          .update(billingOrder)
          .set({ subscriptionId: snapshot.id })
          .where(eq(billingOrder.id, row.id));
        const active = await tx.execute<{ id: string; plan_id: string | null }>(
          sql`SELECT s.id,o.plan_id FROM billing_subscription s JOIN billing_order o ON o.id=s.order_id WHERE s.user_id=${row.userId} AND s.status IN ('active','trialing') AND EXISTS (SELECT 1 FROM settled_payment p WHERE p.order_id=s.order_id) ORDER BY s.event_created DESC LIMIT 1`,
        );
        const current = active.rows[0]?.id;
        await tx.execute(sql`UPDATE entitlement SET stripe_subscription_id=${current ?? snapshot.id},plan=${active.rows[0]?.plan_id ?? null},
          status=${current ? sql`'active'` : sql`coalesce((SELECT status FROM billing_subscription WHERE user_id=${row.userId} ORDER BY event_created DESC LIMIT 1),'free')`},
          updated_at=${new Date(now)} WHERE user_id=${row.userId}`);
      },
      async failOrder(row) {
        await tx.execute(
          sql`UPDATE billing_order SET status='failed',updated_at=${now} WHERE id=${row.id} AND initial_settlement_key IS NULL`,
        );
      },
      async finish(value) {
        await tx
          .insert(stripeEvent)
          .values({ id: value.id, type: value.type, processedAt: new Date(now) });
        return grantApplied;
      },
    });
  });
}
