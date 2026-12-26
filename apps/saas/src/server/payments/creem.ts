import { isPaymentError } from "@paykeel/core";
import { createCreemProvider } from "@paykeel/provider-creem";
import { getEnv } from "../env";
import { creemMode, splitRotatedSecrets } from "./config";
import type { NormalizedPaymentEvent, PaymentProvider, SubscriptionSnapshot } from "./types";
import { WebhookVerificationError } from "./types";

function creemClient() {
  const env = getEnv();
  const mode = creemMode(env);
  const secrets = splitRotatedSecrets(env.CREEM_WEBHOOK_SECRET);
  return createCreemProvider({
    apiKey: env.CREEM_API_KEY ?? "",
    webhookSecret: secrets.length > 0 ? secrets : ["creem_unconfigured_webhook_secret"],
    mode,
    ...(env.CREEM_API_BASE_URL ? { baseUrl: env.CREEM_API_BASE_URL } : {}),
  });
}

function foreignOrigin(metadata: Record<string, unknown> | null | undefined): boolean {
  if (!metadata) return false;
  const app = typeof metadata.application === "string" ? metadata.application : undefined;
  const origin = typeof metadata.origin === "string" ? metadata.origin : undefined;
  return Boolean((app && app !== "sextant") || (origin && origin !== getEnv().PUBLIC_SITE_URL));
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return undefined;
}

function stringOrId(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value && typeof value.id === "string") {
    return value.id;
  }
  return "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function toSubscriptionSnapshot(obj: Record<string, unknown>): SubscriptionSnapshot | null {
  const metadata =
    obj.metadata && typeof obj.metadata === "object"
      ? (obj.metadata as Record<string, unknown>)
      : undefined;
  if (foreignOrigin(metadata)) return null;
  const product =
    obj.product && typeof obj.product === "object"
      ? (obj.product as Record<string, unknown>)
      : undefined;
  const rawBillingPeriod =
    typeof product?.billing_period === "string"
      ? product.billing_period
      : typeof obj.billing_period === "string"
        ? obj.billing_period
        : null;
  const interval =
    rawBillingPeriod === "every-year" || rawBillingPeriod === "year"
      ? "year"
      : rawBillingPeriod === "every-month" || rawBillingPeriod === "month"
        ? "month"
        : null;
  const rawStatus = typeof obj.status === "string" ? obj.status : "active";
  const normalizedStatus = rawStatus === "scheduled_cancel" ? "active" : rawStatus;
  return {
    id: asString(obj.id) ?? "",
    orderId:
      typeof metadata?.orderId === "string"
        ? metadata.orderId
        : typeof obj.request_id === "string"
          ? obj.request_id
          : undefined,
    userId: typeof metadata?.userId === "string" ? metadata.userId : undefined,
    customerId: stringOrId(obj.customer),
    status: normalizedStatus,
    priceId: stringOrId(obj.product),
    quantity: 1,
    cancelScheduled: Boolean(obj.canceled_at || rawStatus === "scheduled_cancel"),
    interval,
    intervalCount: interval ? 1 : 0,
  };
}

/**
 * Creem Merchant-of-Record (`PAYMENT_PROVIDER=creem`) adapter powered by `@paykeel/provider-creem`.
 *
 * Normalizes Creem checkouts, recurring subscription renewals, portal links,
 * zero-downtime rotated HMAC secrets, and refund events into Sextant's atomic credit ledger.
 */
export const creemProvider: PaymentProvider = {
  name: "creem",
  async createCustomer({ userId }) {
    return { customerId: `creem_pending_${userId}` };
  },
  async createCheckout(params) {
    const env = getEnv();
    const client = creemClient();
    const session = await client.createCheckout({
      orderId: params.orderId,
      productId: params.priceId,
      mode: "redirect",
      paymentType: params.mode === "subscription" ? "subscription" : "one_time",
      ...(params.mode === "subscription" && params.interval
        ? { billingInterval: params.interval }
        : {}),
      ...(params.customerId && !params.customerId.startsWith("creem_pending_")
        ? { customerId: params.customerId }
        : params.customerEmail
          ? { customerEmail: params.customerEmail }
          : {}),
      successUrl: params.successUrl,
      idempotencyKey: `checkout:${params.orderId}`,
      metadata: {
        orderId: params.orderId,
        userId: params.userId,
        priceId: params.priceId,
        application: "sextant",
        origin: env.PUBLIC_SITE_URL,
      },
    });
    if (!session.providerOrderId || !session.checkoutUrl) {
      throw new Error("Creem checkout URL missing");
    }
    return { url: session.checkoutUrl, sessionId: session.providerOrderId };
  },
  async inspectCheckout(params) {
    if (!params.sessionId) return null;
    const client = creemClient();
    const order = await client.getOrder({ providerOrderId: params.sessionId });
    const raw = asRecord(order.raw);
    const rawMeta = asRecord(raw.metadata);
    const requestId = typeof raw.request_id === "string" ? raw.request_id : undefined;
    if (
      foreignOrigin(rawMeta) ||
      (requestId && requestId !== params.orderId) ||
      (typeof rawMeta.orderId === "string" && rawMeta.orderId !== params.orderId) ||
      (typeof rawMeta.userId === "string" && rawMeta.userId !== params.userId)
    ) {
      throw new Error("Checkout ownership mismatch");
    }
    const status =
      order.status === "succeeded" ||
      order.status === "refunded" ||
      order.status === "partially_refunded"
        ? "complete"
        : order.status === "closed" || order.status === "failed"
          ? "expired"
          : "open";
    const checkoutUrl = typeof raw.checkout_url === "string" ? raw.checkout_url : null;
    return { status, url: checkoutUrl };
  },
  async createPortal({ customerId, returnUrl }) {
    if (customerId.startsWith("creem_pending_")) {
      throw new Error("Complete at least one Creem purchase before opening the customer portal");
    }
    const portal = await creemClient().createPortalSession({ customerId, returnUrl });
    if (!portal.url) throw new Error("Creem customer portal link missing");
    return { url: portal.url };
  },
  async handleWebhook(request): Promise<NormalizedPaymentEvent> {
    const env = getEnv();
    const secrets = splitRotatedSecrets(env.CREEM_WEBHOOK_SECRET);
    if (secrets.length === 0) throw new WebhookVerificationError();

    let verified;
    try {
      verified = await creemClient().verifyAndParseWebhook(request);
    } catch (error) {
      if (isPaymentError(error)) {
        if (error.code === "unsupported") {
          const payload = asRecord(error.raw);
          const id = typeof payload.id === "string" ? payload.id : "";
          const eventType = typeof payload.eventType === "string" ? payload.eventType : "";
          const createdAt = typeof payload.created_at === "number" ? payload.created_at : undefined;
          const object = asRecord(payload.object);
          if (!id || !eventType) throw new WebhookVerificationError();
          const base = {
            id,
            type: eventType,
            created: createdAt ? Math.floor(createdAt / 1000) : Math.floor(Date.now() / 1000),
          };
          // Recurring `checkout.completed` is intentionally marked unsupported by Paykeel so simple
          // consumers do not double-credit alongside `subscription.paid`; preserve Sextant's checkout
          // session attachment (`settlement: undefined` for `mode === "subscription"`).
          if (eventType === "checkout.completed") {
            const metadata = asRecord(object.metadata);
            if (foreignOrigin(metadata)) return { ...base, action: "ignore" };
            const orderObj = asRecord(object.order);
            const orderId =
              (typeof object.request_id === "string" ? object.request_id : undefined) ??
              (typeof metadata.orderId === "string" ? metadata.orderId : undefined);
            if (!orderId) return { ...base, action: "ignore" };
            const subscriptionId = stringOrId(object.subscription) || null;
            const amountCents = Number(orderObj.amount ?? object.amount ?? 0);
            const currency = (
              asString(orderObj.currency) ??
              asString(object.currency) ??
              "usd"
            ).toLowerCase();
            return {
              ...base,
              action: "checkout",
              orderId,
              userId: typeof metadata.userId === "string" ? metadata.userId : undefined,
              customerId: stringOrId(object.customer),
              sessionId: asString(object.id) ?? id,
              priceId: stringOrId(object.product),
              quantity: Number(object.units ?? 1),
              mode: "subscription",
              amountCents,
              currency,
              status: "paid",
              subscriptionId,
            };
          }
          return { ...base, action: "ignore" };
        }
        throw new WebhookVerificationError();
      }
      throw error;
    }

    const payload = asRecord(verified.raw);
    const eventType = typeof payload.eventType === "string" ? payload.eventType : verified.type;
    const object = asRecord(payload.object);
    const base = {
      id: verified.eventId,
      type: eventType,
      created: Math.floor(Date.parse(verified.occurredAt) / 1000),
    };
    const metadata = asRecord(object.metadata);
    if (foreignOrigin(metadata) || foreignOrigin(verified.metadata)) {
      return { ...base, action: "ignore" };
    }

    if (eventType === "checkout.completed") {
      if (!verified.orderId) return { ...base, action: "ignore" };
      const orderObj = asRecord(object.order);
      const amountCents = verified.amount ?? Number(orderObj.amount ?? object.amount ?? 0);
      const currency = (verified.currency ?? "USD").toLowerCase();
      const txId =
        verified.providerOrderId ??
        asString(orderObj.transaction) ??
        asString(orderObj.id) ??
        asString(object.id) ??
        verified.eventId;
      return {
        ...base,
        action: "checkout",
        orderId: verified.orderId,
        userId:
          verified.metadata.userId ??
          (typeof metadata.userId === "string" ? metadata.userId : undefined),
        customerId: verified.customerId ?? stringOrId(object.customer),
        sessionId: asString(object.id) ?? verified.eventId,
        priceId: stringOrId(object.product),
        quantity: Number(object.units ?? 1),
        mode: "payment",
        amountCents,
        currency,
        status: "paid",
        subscriptionId: null,
        settlement: {
          id: `creem_tx:${txId}`,
          paymentIntentId: txId,
          amountCents,
          currency,
          refundedCents: 0,
        },
      };
    }

    if (eventType === "subscription.paid") {
      const subscription = toSubscriptionSnapshot(object);
      if (!subscription?.orderId) return { ...base, action: "ignore" };
      const txObj = asRecord(object.last_transaction);
      const txId =
        verified.providerOrderId ??
        asString(txObj.id) ??
        asString(object.last_transaction_id) ??
        `${subscription.id}:${verified.eventId}`;
      const amountCents = verified.amount ?? Number(txObj.amount_paid ?? txObj.amount ?? 0);
      const currency = (verified.currency ?? asString(txObj.currency) ?? "USD").toLowerCase();
      return {
        ...base,
        action: "invoice",
        orderId: subscription.orderId,
        userId: subscription.userId,
        customerId: subscription.customerId,
        subscription,
        priceId: subscription.priceId,
        quantity: subscription.quantity,
        reason: "subscription_cycle",
        paid: amountCents > 0,
        settlement: {
          id: `creem_inv:${txId}`,
          paymentIntentId: txId,
          invoiceId: txId,
          amountCents,
          currency,
          refundedCents: 0,
        },
      };
    }

    if (
      [
        "subscription.active",
        "subscription.trialing",
        "subscription.canceled",
        "subscription.scheduled_cancel",
        "subscription.expired",
        "subscription.paused",
        "subscription.past_due",
        "subscription.unpaid",
        "subscription.update",
      ].includes(eventType)
    ) {
      const subscription = toSubscriptionSnapshot(object);
      if (!subscription) return { ...base, action: "ignore" };
      return { ...base, action: "subscription", subscription };
    }

    if (eventType === "refund.created") {
      const txObj = asRecord(object.transaction);
      const paymentIntentId =
        verified.providerOrderId ?? asString(txObj.id) ?? asString(object.transaction_id) ?? "";
      if (!paymentIntentId) return { ...base, action: "ignore" };
      const hasCumulativeRefunded =
        typeof txObj.refunded_amount === "number" &&
        Number.isSafeInteger(txObj.refunded_amount) &&
        txObj.refunded_amount > 0;
      const refundAmount = hasCumulativeRefunded
        ? (txObj.refunded_amount as number)
        : (verified.amount ?? Number(object.refund_amount ?? 0));
      const totalAmount = Number(txObj.amount_paid ?? txObj.amount ?? refundAmount);
      return {
        ...base,
        action: "refund",
        paymentIntentId,
        customerId: verified.customerId ?? stringOrId(object.customer),
        amountCents: totalAmount,
        currency: (
          verified.currency ??
          asString(object.refund_currency) ??
          asString(txObj.currency) ??
          "USD"
        ).toLowerCase(),
        refundedCents: refundAmount,
        ...(hasCumulativeRefunded ? {} : { incrementalRefund: true }),
      };
    }

    return { ...base, action: "ignore" };
  },
};
