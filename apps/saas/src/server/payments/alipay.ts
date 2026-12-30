import { isPaymentError } from "@paykeel/core";
import { ALIPAY_CAPABILITIES, createAlipayProvider, yuanToFen } from "@paykeel/provider-alipay";
import { getEnv } from "../env";
import { alipayMode, splitRotatedPemKeys } from "./config";
import type { NormalizedPaymentEvent, PaymentProvider } from "./types";
import { WebhookVerificationError } from "./types";

function alipayClient() {
  const env = getEnv();
  const mode = alipayMode(env);
  const publicKeys = splitRotatedPemKeys(env.ALIPAY_PUBLIC_KEY);
  return createAlipayProvider({
    appId: env.ALIPAY_APP_ID ?? "",
    privateKey: env.ALIPAY_PRIVATE_KEY ?? "",
    alipayPublicKey: publicKeys.length > 0 ? publicKeys : ["alipay_unconfigured_public_key"],
    ...(env.ALIPAY_SELLER_ID ? { sellerId: env.ALIPAY_SELLER_ID } : {}),
    sandbox: mode === "test",
    redirectTarget: env.ALIPAY_REDIRECT_TARGET === "wap" ? "wap" : "page",
    defaultNotifyUrl: `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/api/webhooks/alipay`,
    ...(env.ALIPAY_API_BASE_URL ? { baseUrl: env.ALIPAY_API_BASE_URL } : {}),
  });
}

function foreignOrigin(metadata: Record<string, string> | undefined): boolean {
  if (!metadata) return false;
  const app = metadata.application;
  const origin = metadata.origin;
  return Boolean((app && app !== "sextant") || (origin && origin !== getEnv().PUBLIC_SITE_URL));
}

function asRecord(value: unknown): Record<string, string> {
  return value && typeof value === "object" ? (value as Record<string, string>) : {};
}

/**
 * Alipay OpenAPI V3 (`PAYMENT_PROVIDER=alipay`) adapter powered by `@paykeel/provider-alipay`.
 *
 * Supports direct CNY one-time credit-pack checkouts (`redirect` PC/WAP or `qrcode` face-to-face)
 * and RSA2-verified asynchronous trade/refund notifications with zero-downtime key rotation.
 */
export const alipayProvider: PaymentProvider = {
  name: "alipay",
  async createCustomer({ userId }) {
    return { customerId: `alipay_pending_${userId}` };
  },
  async createCheckout(params) {
    if (params.mode !== "payment" || !ALIPAY_CAPABILITIES.oneTimePayment) {
      throw new Error("Alipay only supports one-time credit-pack payments");
    }
    if (params.currency.toLowerCase() !== "cny") {
      throw new Error("Alipay requires CNY catalog pricing");
    }
    const env = getEnv();
    const checkoutMode = env.ALIPAY_CHECKOUT_MODE === "qrcode" ? "qrcode" : "redirect";
    const session = await alipayClient().createCheckout({
      orderId: params.orderId,
      money: { amount: params.amountCents, currency: "CNY" },
      subject: `Order ${params.orderId}`,
      mode: checkoutMode,
      paymentType: "one_time",
      successUrl: params.successUrl,
      cancelUrl: params.cancelUrl,
      notifyUrl: `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/api/webhooks/alipay`,
      ...(params.expiresAt ? { expiresAt: new Date(params.expiresAt * 1000) } : {}),
      metadata: {
        orderId: params.orderId,
        userId: params.userId,
        priceId: params.priceId,
        application: "sextant",
        origin: env.PUBLIC_SITE_URL,
      },
    });
    const url = session.checkoutUrl ?? session.qrCodeUrl;
    if (!url) throw new Error("Alipay checkout URL missing");
    return { url, sessionId: session.providerOrderId ?? session.orderId, checkoutMode };
  },
  async inspectCheckout(params) {
    const order = await alipayClient().getOrder({ orderId: params.orderId });
    if (
      foreignOrigin(order.metadata) ||
      (order.metadata.orderId && order.metadata.orderId !== params.orderId) ||
      (order.metadata.userId && order.metadata.userId !== params.userId)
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
    return { status, url: null };
  },
  async createPortal() {
    throw new Error("Alipay does not support a hosted subscription billing portal");
  },
  async handleWebhook(request): Promise<NormalizedPaymentEvent> {
    const env = getEnv();
    if (splitRotatedPemKeys(env.ALIPAY_PUBLIC_KEY).length === 0) {
      throw new WebhookVerificationError();
    }

    let verified;
    try {
      verified = await alipayClient().verifyAndParseWebhook(request);
    } catch (error) {
      if (isPaymentError(error)) {
        if (error.code === "unsupported") {
          return {
            id: `alipay_ignored_${crypto.randomUUID()}`,
            type: "alipay.ignored",
            created: Math.floor(Date.now() / 1000),
            action: "ignore",
          };
        }
        throw new WebhookVerificationError();
      }
      throw error;
    }

    const base = {
      id: verified.eventId,
      type: verified.type,
      created: Math.floor(Date.parse(verified.occurredAt) / 1000),
    };
    if (foreignOrigin(verified.metadata)) {
      return { ...base, action: "ignore" };
    }

    const raw = asRecord(verified.raw);
    const orderId = verified.orderId;
    const userId = verified.metadata.userId;
    const priceId = verified.metadata.priceId ?? (orderId ? "alipay_direct_credit-pack" : "");
    const customerId = verified.customerId ?? (userId ? `alipay_pending_${userId}` : "");

    if (verified.type === "payment.succeeded") {
      if (!orderId || verified.amount === undefined) return { ...base, action: "ignore" };
      const txId = verified.providerOrderId ?? orderId;
      return {
        ...base,
        action: "checkout",
        orderId,
        userId,
        customerId,
        sessionId: orderId,
        priceId,
        quantity: 1,
        mode: "payment",
        amountCents: verified.amount,
        currency: "cny",
        status: "paid",
        subscriptionId: null,
        settlement: {
          id: `alipay_tx:${txId}`,
          paymentIntentId: txId,
          amountCents: verified.amount,
          currency: "cny",
          refundedCents: 0,
        },
      };
    }

    if (verified.type === "payment.closed") {
      if (!orderId) return { ...base, action: "ignore" };
      return {
        ...base,
        action: "checkout",
        orderId,
        userId,
        customerId,
        sessionId: orderId,
        priceId,
        quantity: 1,
        mode: "payment",
        amountCents: verified.amount ?? 0,
        currency: "cny",
        status: "expired",
        subscriptionId: null,
      };
    }

    if (verified.type === "refund.succeeded") {
      const paymentIntentId = verified.providerOrderId ?? orderId ?? "";
      if (!paymentIntentId) return { ...base, action: "ignore" };
      // Alipay `refund_fee` is the cumulative refunded total across all refunds on the trade,
      // matching Sextant's monotonic `refundedCents` reconciliation contract.
      const cumulativeRefundedFen = raw.refund_fee
        ? yuanToFen(raw.refund_fee)
        : (verified.amount ?? 0);
      const totalAmountFen = raw.total_amount ? yuanToFen(raw.total_amount) : 0;
      return {
        ...base,
        action: "refund",
        paymentIntentId,
        customerId: verified.customerId ?? "",
        amountCents: totalAmountFen,
        currency: "cny",
        refundedCents: cumulativeRefundedFen,
      };
    }

    return { ...base, action: "ignore" };
  },
};
