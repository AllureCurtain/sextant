import type { OrderRecord, ReconciliationResult } from "./contracts";
import type { NormalizedPaymentEvent, Settlement, SubscriptionSnapshot } from "../payments/types";

export interface PaymentRecord {
  id: string;
  orderId: string;
  amountCents: number;
  credits: number;
  refundedCents: number;
  reversedCredits: number;
}
type CheckoutEvent = Extract<NormalizedPaymentEvent, { action: "checkout" }>;

/** Implementations commit all effects and the event marker atomically. */
export interface ReconciliationStore {
  findOrder(id: string): Promise<OrderRecord | undefined>;
  findPayment(intentId: string): Promise<PaymentRecord | undefined>;
  hasCustomer(customerId: string): Promise<boolean>;
  ensureCredits(userId: string): Promise<unknown>;
  promoteCustomer?(order: OrderRecord, customerId: string): Promise<void>;
  checkout(order: OrderRecord, event: CheckoutEvent): Promise<void>;
  grant(order: OrderRecord, payment: Settlement, kind: string): Promise<void>;
  refund(
    paymentId: string,
    amountCents: number,
    credits: number,
    refundedCents: number,
  ): Promise<void>;
  subscription(order: OrderRecord, snapshot: SubscriptionSnapshot): Promise<void>;
  failOrder(order: OrderRecord): Promise<void>;
  finish(event: NormalizedPaymentEvent): Promise<boolean>;
}

const PENDING_CUSTOMER_PREFIXES = ["creem_pending_", "alipay_pending_", "wechat_pending_"] as const;

export function isPendingCustomerPlaceholder(customerId: string | null | undefined): boolean {
  if (!customerId) return false;
  return PENDING_CUSTOMER_PREFIXES.some((prefix) => customerId.startsWith(prefix));
}

/**
 * Providers that establish the buyer's canonical platform identifier during payment
 * (`creem_pending_<userId>`, `alipay_pending_<userId>`, `wechat_pending_<userId>`)
 * promote their deployment-scoped placeholder once when userId and priceId match
 * the order snapshot.
 */
export function isPendingCustomerPromotion(row: OrderRecord, incomingCustomerId: string): boolean {
  if (!row.userId || !incomingCustomerId || isPendingCustomerPlaceholder(incomingCustomerId)) {
    return false;
  }
  return PENDING_CUSTOMER_PREFIXES.some((prefix) => row.customerId === `${prefix}${row.userId}`);
}

function verifyOrder(
  row: OrderRecord,
  userId: string | undefined,
  customerId: string,
  priceId: string,
  quantity: number,
) {
  const customerMatches =
    row.customerId === customerId || isPendingCustomerPromotion(row, customerId);
  if (row.userId !== userId || !customerMatches || row.stripePriceId !== priceId || quantity !== 1)
    throw new Error("Payment ownership or product mismatch");
}

function matchesAmount(order: OrderRecord, amount: number, discount = 0) {
  return (
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    Number.isSafeInteger(discount) &&
    discount >= 0 &&
    order.amountCents - discount === amount
  );
}

/** Provider-independent settlement policy shared by every database implementation. */
export async function applyReconciliation(
  event: NormalizedPaymentEvent,
  requestId: string,
  store: ReconciliationStore,
): Promise<ReconciliationResult> {
  let order: OrderRecord | undefined;
  async function maybePromoteCustomer(row: OrderRecord, incomingCustomerId: string) {
    if (isPendingCustomerPromotion(row, incomingCustomerId)) {
      await store.promoteCustomer?.(row, incomingCustomerId);
      return { ...row, customerId: incomingCustomerId };
    }
    return row;
  }
  async function grant(row: OrderRecord, payment: Settlement, kind: string) {
    if (
      (payment.customerId !== undefined && payment.customerId !== row.customerId) ||
      !matchesAmount(row, payment.amountCents, payment.discountCents) ||
      payment.currency !== row.currency
    )
      throw new Error("Settled amount does not match order snapshot");
    await store.grant(row, payment, kind);
    if (payment.refundedCents > 0)
      await store.refund(payment.id, payment.amountCents, row.credits, payment.refundedCents);
  }
  async function subscription(row: OrderRecord, snapshot: SubscriptionSnapshot) {
    verifyOrder(row, snapshot.userId, snapshot.customerId, snapshot.priceId, snapshot.quantity);
    const activeRow = await maybePromoteCustomer(row, snapshot.customerId);
    order = activeRow;
    if (activeRow.mode !== "subscription")
      throw new Error("Unexpected subscription for one-time order");
    if (
      !activeRow.interval ||
      snapshot.interval !== activeRow.interval ||
      snapshot.intervalCount !== 1
    )
      throw new Error("Subscription interval does not match order snapshot");
    await store.subscription(activeRow, snapshot);
  }
  if (
    event.action === "checkout" ||
    event.action === "invoice" ||
    event.action === "subscription"
  ) {
    const orderId = event.action === "subscription" ? event.subscription.orderId : event.orderId;
    if (orderId) {
      order = await store.findOrder(orderId);
      if (!order) {
        const customerId =
          event.action === "subscription" ? event.subscription.customerId : event.customerId;
        if (await store.hasCustomer(customerId))
          throw new Error("Order not yet available; retry event");
      }
      if (order?.userId) {
        await store.ensureCredits(order.userId);
        if (event.action === "checkout") {
          verifyOrder(order, event.userId, event.customerId, event.priceId, event.quantity);
          order = await maybePromoteCustomer(order, event.customerId);
          if (
            order.mode !== event.mode ||
            !matchesAmount(order, event.amountCents, event.discountCents) ||
            (event.settlement &&
              (event.status !== "paid" ||
                event.mode !== "payment" ||
                event.settlement.amountCents !== event.amountCents)) ||
            order.currency !== event.currency ||
            (order.checkoutSessionId && order.checkoutSessionId !== event.sessionId)
          )
            throw new Error("Checkout does not match order");
          await store.checkout(order, event);
          if (event.settlement) await grant(order, event.settlement, "purchase");
        } else if (event.action === "invoice") {
          verifyOrder(order, event.userId, event.customerId, event.priceId, event.quantity);
          order = await maybePromoteCustomer(order, event.customerId);
          if (order.mode !== "subscription")
            throw new Error("Invoice does not match subscription order");
          if (
            event.paid &&
            ["subscription_create", "subscription_cycle"].includes(event.reason ?? "")
          )
            await grant(
              order,
              event.settlement,
              event.reason === "subscription_create"
                ? "subscription_initial"
                : "subscription_renewal",
            );
          else if (!event.paid) await store.failOrder(order);
          await subscription(order, event.subscription);
        } else await subscription(order, event.subscription);
      }
    }
  } else if (event.action === "refund") {
    const payment = await store.findPayment(event.paymentIntentId);
    if (!payment) {
      if (event.customerId && (await store.hasCustomer(event.customerId)))
        throw new Error("Refund arrived before settlement; retry event");
    } else {
      order = await store.findOrder(payment.orderId);
      const customerMatches = !event.customerId || order?.customerId === event.customerId;
      const amountMatches = event.amountCents === 0 || payment.amountCents === event.amountCents;
      if (
        !order ||
        !customerMatches ||
        order.currency !== event.currency ||
        !amountMatches ||
        !Number.isSafeInteger(event.refundedCents) ||
        event.refundedCents < 0
      )
        throw new Error("Refund ownership or amount mismatch");
      const targetRefundedCents = event.incrementalRefund
        ? Math.min(payment.amountCents, payment.refundedCents + event.refundedCents)
        : event.refundedCents;
      if (order.userId)
        await store.refund(payment.id, payment.amountCents, payment.credits, targetRefundedCents);
    }
  }
  const grantApplied = await store.finish(event);
  console.log(
    JSON.stringify({
      requestId,
      eventId: event.id,
      eventType: event.type,
      orderId: order?.id ?? null,
      action: event.action,
    }),
  );
  return { grantApplied, order };
}
