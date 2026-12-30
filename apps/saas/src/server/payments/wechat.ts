import { isPaymentError } from "@paykeel/core";
import { createWechatPayProvider, WECHATPAY_CAPABILITIES } from "@paykeel/provider-wechat";
import { getEnv } from "../env";
import { splitRotatedPemKeys, splitRotatedSecrets, wechatMode } from "./config";
import type { NormalizedPaymentEvent, PaymentProvider } from "./types";
import { WebhookVerificationError } from "./types";

function wechatClient() {
  const env = getEnv();
  wechatMode(env);
  const publicKeys = splitRotatedPemKeys(env.WECHAT_PUBLIC_KEY);
  const publicKeyIds = splitRotatedSecrets(env.WECHAT_PUBLIC_KEY_ID);
  const [primaryKey = "", ...extraKeys] = publicKeys;
  const [primaryId, ...extraIds] = publicKeyIds;
  const additionalPublicKeys: Record<string, string> = {};
  for (let i = 0; i < Math.min(extraKeys.length, extraIds.length); i++) {
    additionalPublicKeys[extraIds[i]] = extraKeys[i];
  }
  return createWechatPayProvider({
    appId: env.WECHAT_APP_ID ?? "",
    mchId: env.WECHAT_MCH_ID ?? "",
    mchSerialNo: env.WECHAT_MCH_SERIAL_NO ?? "",
    privateKey: env.WECHAT_PRIVATE_KEY ?? "",
    apiV3Key: env.WECHAT_API_V3_KEY ?? "",
    wechatpayPublicKey: primaryKey,
    ...(primaryId ? { wechatpayPublicKeyId: primaryId } : {}),
    ...(Object.keys(additionalPublicKeys).length > 0 ? { additionalPublicKeys } : {}),
    defaultNotifyUrl: `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/api/webhooks/wechat`,
    ...(env.WECHAT_API_BASE_URL ? { baseUrl: env.WECHAT_API_BASE_URL } : {}),
  });
}

function foreignOrigin(metadata: Record<string, string> | undefined): boolean {
  if (!metadata) return false;
  const app = metadata.application;
  const origin = metadata.origin;
  return Boolean((app && app !== "sextant") || (origin && origin !== getEnv().PUBLIC_SITE_URL));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function resolveH5ClientIp(ip: string | undefined): string {
  const trimmed = ip?.trim();
  if (!trimmed || trimmed === "unknown" || trimmed === "local") {
    return "127.0.0.1";
  }
  return trimmed;
}

/**
 * WeChat Pay API V3 (`PAYMENT_PROVIDER=wechat`) adapter powered by `@paykeel/provider-wechat`.
 *
 * Supports direct CNY one-time credit-pack checkouts (`qrcode` Native or `h5` mobile web)
 * and RSA-SHA256 + AEAD_AES_256_GCM verified asynchronous notifications.
 */
export const wechatProvider: PaymentProvider = {
  name: "wechat",
  async createCustomer({ userId }) {
    return { customerId: `wechat_pending_${userId}` };
  },
  async createCheckout(params) {
    if (params.mode !== "payment" || !WECHATPAY_CAPABILITIES.oneTimePayment) {
      throw new Error("WeChat Pay only supports one-time credit-pack payments");
    }
    if (params.currency.toLowerCase() !== "cny") {
      throw new Error("WeChat Pay requires CNY catalog pricing");
    }
    const env = getEnv();
    const checkoutMode = env.WECHAT_CHECKOUT_MODE === "h5" ? "h5" : "qrcode";
    const session = await wechatClient().createCheckout({
      orderId: params.orderId,
      money: { amount: params.amountCents, currency: "CNY" },
      subject: `Order ${params.orderId}`,
      mode: checkoutMode,
      paymentType: "one_time",
      notifyUrl: `${env.PUBLIC_SITE_URL.replace(/\/$/, "")}/api/webhooks/wechat`,
      ...(checkoutMode === "h5" ? { clientIp: resolveH5ClientIp(params.clientIp) } : {}),
      ...(params.expiresAt ? { expiresAt: new Date(params.expiresAt * 1000) } : {}),
      // WeChat Pay limits `attach` to 128 UTF-8 bytes; keep compact authoritative metadata keys.
      metadata: {
        userId: params.userId,
        priceId: params.priceId,
        application: "sextant",
      },
    });
    const url = session.checkoutUrl ?? session.qrCodeUrl;
    if (!url) throw new Error("WeChat Pay checkout URL missing");
    return {
      url,
      sessionId: session.providerOrderId ?? session.orderId,
      checkoutMode: checkoutMode === "qrcode" ? "qrcode" : "redirect",
    };
  },
  async inspectCheckout(params) {
    const order = await wechatClient().getOrder({ orderId: params.orderId });
    if (
      foreignOrigin(order.metadata) ||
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
    throw new Error("WeChat Pay does not support a hosted subscription billing portal");
  },
  async handleWebhook(request): Promise<NormalizedPaymentEvent> {
    const env = getEnv();
    if (!env.WECHAT_PUBLIC_KEY || !env.WECHAT_API_V3_KEY) {
      throw new WebhookVerificationError();
    }

    let verified;
    try {
      verified = await wechatClient().verifyAndParseWebhook(request);
    } catch (error) {
      if (isPaymentError(error)) {
        if (error.code === "unsupported") {
          return {
            id: `wechat_ignored_${crypto.randomUUID()}`,
            type: "wechat.ignored",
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

    const orderId = verified.orderId;
    const userId = verified.metadata.userId;
    const priceId = verified.metadata.priceId ?? (orderId ? "wechat_direct_credit-pack" : "");
    const customerId = verified.customerId ?? (userId ? `wechat_pending_${userId}` : "");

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
        currency: (verified.currency ?? "CNY").toLowerCase(),
        status: "paid",
        subscriptionId: null,
        settlement: {
          id: `wechat_tx:${txId}`,
          paymentIntentId: txId,
          amountCents: verified.amount,
          currency: (verified.currency ?? "CNY").toLowerCase(),
          refundedCents: 0,
        },
      };
    }

    if (verified.type === "refund.succeeded") {
      const paymentIntentId = verified.providerOrderId ?? orderId ?? "";
      if (!paymentIntentId) return { ...base, action: "ignore" };
      const raw = asRecord(verified.raw);
      const decrypted = asRecord(raw.decrypted);
      const amountObj = asRecord(decrypted.amount);
      const totalAmount = typeof amountObj.total === "number" ? amountObj.total : 0;
      return {
        ...base,
        action: "refund",
        paymentIntentId,
        customerId: "",
        amountCents: totalAmount,
        currency: (verified.currency ?? "CNY").toLowerCase(),
        refundedCents: verified.amount ?? 0,
        incrementalRefund: true,
      };
    }

    return { ...base, action: "ignore" };
  },
};
