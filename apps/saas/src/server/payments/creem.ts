import { z } from "zod";
import { getEnv } from "../env";
import { creemMode } from "./config";
import type { NormalizedPaymentEvent, PaymentProvider, SubscriptionSnapshot } from "./types";
import { WebhookVerificationError } from "./types";

function creemApiBase(): string {
  const env = getEnv();
  const mode = creemMode(env);
  if (env.CREEM_API_BASE_URL) return env.CREEM_API_BASE_URL.replace(/\/$/, "");
  return mode === "live" ? "https://api.creem.io" : "https://test-api.creem.io";
}

function foreignOrigin(metadata: Record<string, unknown> | null | undefined): boolean {
  if (!metadata) return false;
  const app = typeof metadata.application === "string" ? metadata.application : undefined;
  const origin = typeof metadata.origin === "string" ? metadata.origin : undefined;
  return Boolean((app && app !== "sextant") || (origin && origin !== getEnv().PUBLIC_SITE_URL));
}

async function creemFetch<T>(
  path: string,
  init: { method: "GET" | "POST"; body?: Record<string, unknown>; idempotencyKey?: string },
): Promise<T> {
  const env = getEnv();
  creemMode(env);
  const response = await fetch(`${creemApiBase()}${path}`, {
    method: init.method,
    headers: {
      "x-api-key": env.CREEM_API_KEY ?? "",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.idempotencyKey ? { "Idempotency-Key": init.idempotencyKey } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`Creem API request failed (${response.status})`);
  }
  return (await response.json()) as T;
}

async function verifyCreemSignature(rawBody: string, headerValue: string, secret: string) {
  const cleanSignature = headerValue
    .trim()
    .toLowerCase()
    .replace(/^sha256=/, "");
  if (!/^[a-f0-9]{64}$/.test(cleanSignature)) throw new WebhookVerificationError();

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody)));
  const expectedHex = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");

  let diff = 0;
  for (let i = 0; i < expectedHex.length; i++) {
    diff |= expectedHex.charCodeAt(i) ^ cleanSignature.charCodeAt(i);
  }
  if (diff !== 0) throw new WebhookVerificationError();
}

const creemWebhookSchema = z.object({
  id: z.string().min(1),
  eventType: z.string().min(1),
  created_at: z.number().optional(),
  object: z.record(z.string(), z.unknown()),
});

function stringOrId(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value && typeof value.id === "string") {
    return value.id;
  }
  return "";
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
    id: String(obj.id ?? ""),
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
 * Creem Merchant-of-Record (`PAYMENT_PROVIDER=creem`) adapter.
 *
 * Normalizes Creem checkouts, recurring subscription renewals, portal links,
 * and refund events into Sextant's atomic credit ledger contract.
 */
export const creemProvider: PaymentProvider = {
  name: "creem",
  async createCustomer({ userId }) {
    // Creem creates or links the Merchant-of-Record customer record during hosted checkout;
    // before the first webhook settles, retain a deterministic deployment-scoped reference.
    return { customerId: `creem_pending_${userId}` };
  },
  async createCheckout(params) {
    const env = getEnv();
    const metadata = {
      orderId: params.orderId,
      userId: params.userId,
      application: "sextant",
      origin: env.PUBLIC_SITE_URL,
    };
    const created = await creemFetch<{ id?: string; checkout_url?: string }>("/v1/checkouts", {
      method: "POST",
      idempotencyKey: `checkout:${params.orderId}`,
      body: {
        product_id: params.priceId,
        request_id: params.orderId,
        units: 1,
        success_url: params.successUrl,
        ...(params.customerId && !params.customerId.startsWith("creem_pending_")
          ? { customer: { id: params.customerId } }
          : params.customerEmail
            ? { customer: { email: params.customerEmail } }
            : {}),
        metadata,
      },
    });
    if (!created.id || !created.checkout_url) {
      throw new Error("Creem checkout URL missing");
    }
    return { url: created.checkout_url, sessionId: created.id };
  },
  async inspectCheckout(params) {
    if (!params.sessionId) return null;
    const checkout = await creemFetch<{
      id?: string;
      status?: string;
      checkout_url?: string | null;
      request_id?: string;
      metadata?: Record<string, unknown>;
    }>(`/v1/checkouts?checkout_id=${encodeURIComponent(params.sessionId)}`, {
      method: "GET",
    });
    if (!checkout?.id) return null;
    if (
      foreignOrigin(checkout.metadata) ||
      (checkout.request_id && checkout.request_id !== params.orderId) ||
      (checkout.metadata?.orderId && checkout.metadata.orderId !== params.orderId) ||
      (checkout.metadata?.userId && checkout.metadata.userId !== params.userId)
    ) {
      throw new Error("Checkout ownership mismatch");
    }
    const status =
      checkout.status === "completed"
        ? "complete"
        : checkout.status === "expired" || checkout.status === "canceled"
          ? "expired"
          : "open";
    return { status, url: checkout.checkout_url ?? null };
  },
  async createPortal({ customerId }) {
    if (customerId.startsWith("creem_pending_")) {
      throw new Error("Complete at least one Creem purchase before opening the customer portal");
    }
    const portal = await creemFetch<{ customer_portal_link?: string }>("/v1/customers/billing", {
      method: "POST",
      body: { customer_id: customerId },
    });
    if (!portal.customer_portal_link) throw new Error("Creem customer portal link missing");
    return { url: portal.customer_portal_link };
  },
  async handleWebhook(request): Promise<NormalizedPaymentEvent> {
    const env = getEnv();
    const expectedMode = creemMode(env);
    const signature = request.headers.get("creem-signature");
    if (!signature || !env.CREEM_WEBHOOK_SECRET) throw new WebhookVerificationError();

    const rawBody = await request.text();
    await verifyCreemSignature(rawBody, signature, env.CREEM_WEBHOOK_SECRET);

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      throw new WebhookVerificationError();
    }
    const parsed = creemWebhookSchema.safeParse(parsedJson);
    if (!parsed.success) throw new WebhookVerificationError();

    const { id, eventType, created_at, object } = parsed.data;
    if (typeof object.mode === "string" && object.mode !== expectedMode) {
      throw new WebhookVerificationError();
    }

    const base = {
      id,
      type: eventType,
      created: created_at ? Math.floor(created_at / 1000) : Math.floor(Date.now() / 1000),
    };
    const metadata =
      object.metadata && typeof object.metadata === "object"
        ? (object.metadata as Record<string, unknown>)
        : undefined;
    if (foreignOrigin(metadata)) return { ...base, action: "ignore" };

    if (eventType === "checkout.completed") {
      const orderObj =
        object.order && typeof object.order === "object"
          ? (object.order as Record<string, unknown>)
          : {};
      const orderId =
        (typeof object.request_id === "string" ? object.request_id : undefined) ??
        (typeof metadata?.orderId === "string" ? metadata.orderId : undefined);
      if (!orderId) return { ...base, action: "ignore" };

      const subscriptionId = stringOrId(object.subscription) || null;
      const mode = subscriptionId || orderObj.type === "recurring" ? "subscription" : "payment";
      const amountCents = Number(orderObj.amount ?? object.amount ?? 0);
      const currency = String(orderObj.currency ?? object.currency ?? "usd").toLowerCase();
      const txId = String(orderObj.transaction ?? orderObj.id ?? object.id ?? id);

      return {
        ...base,
        action: "checkout",
        orderId,
        userId: typeof metadata?.userId === "string" ? metadata.userId : undefined,
        customerId: stringOrId(object.customer),
        sessionId: String(object.id ?? id),
        priceId: stringOrId(object.product),
        quantity: Number(object.units ?? 1),
        mode,
        amountCents,
        currency,
        status: "paid",
        subscriptionId,
        ...(mode === "payment"
          ? {
              settlement: {
                id: `creem_tx:${txId}`,
                paymentIntentId: txId,
                amountCents,
                currency,
                refundedCents: 0,
              },
            }
          : {}),
      };
    }

    if (eventType === "subscription.paid") {
      const subscription = toSubscriptionSnapshot(object);
      if (!subscription?.orderId) return { ...base, action: "ignore" };
      const txObj =
        object.last_transaction && typeof object.last_transaction === "object"
          ? (object.last_transaction as Record<string, unknown>)
          : {};
      const txId = String(txObj.id ?? object.last_transaction_id ?? `${subscription.id}:${id}`);
      const amountCents = Number(txObj.amount_paid ?? txObj.amount ?? 0);
      const currency = String(txObj.currency ?? "usd").toLowerCase();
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
        "subscription.canceled",
        "subscription.scheduled_cancel",
        "subscription.expired",
        "subscription.paused",
      ].includes(eventType)
    ) {
      const subscription = toSubscriptionSnapshot(object);
      if (!subscription) return { ...base, action: "ignore" };
      return { ...base, action: "subscription", subscription };
    }

    if (eventType === "refund.created") {
      const txObj =
        object.transaction && typeof object.transaction === "object"
          ? (object.transaction as Record<string, unknown>)
          : {};
      const paymentIntentId = String(txObj.id ?? object.transaction_id ?? "");
      if (!paymentIntentId) return { ...base, action: "ignore" };
      const refundAmount = Number(object.refund_amount ?? txObj.refunded_amount ?? 0);
      const totalAmount = Number(txObj.amount_paid ?? txObj.amount ?? refundAmount);
      return {
        ...base,
        action: "refund",
        paymentIntentId,
        customerId: stringOrId(object.customer),
        amountCents: totalAmount,
        currency: String(object.refund_currency ?? txObj.currency ?? "usd").toLowerCase(),
        refundedCents: refundAmount,
      };
    }

    return { ...base, action: "ignore" };
  },
};
