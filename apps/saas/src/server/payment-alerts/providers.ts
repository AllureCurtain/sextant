import { createHash, createHmac } from "node:crypto";
import { z } from "zod";
import type { PaymentAlertRecord, PaymentAlertTarget } from "../data/contracts";

type ConfigEnv = {
  PAYMENT_ALERT_PROVIDER?: string;
  DISCORD_WEBHOOK_URL?: string;
  FEISHU_WEBHOOK_URL?: string;
  FEISHU_WEBHOOK_SECRET?: string;
};
export interface PaymentAlertConfig extends PaymentAlertTarget {
  url: string;
  secret?: string;
}
export class AlertDeliveryError extends Error {
  readonly reason: "configuration" | "rejected" | "rate_limited" | "ambiguous";
  readonly retryable: boolean;

  constructor(
    reason: "configuration" | "rejected" | "rate_limited" | "ambiguous",
    retryable = false,
  ) {
    super(reason);
    this.reason = reason;
    this.retryable = retryable;
  }
}
export function paymentAlertConfig(env: ConfigEnv): PaymentAlertConfig | null {
  const provider = env.PAYMENT_ALERT_PROVIDER || "none";
  if (provider === "none") return null;
  if (provider !== "discord" && provider !== "feishu")
    throw new AlertDeliveryError("configuration");
  let url: URL;
  try {
    url = new URL(
      (provider === "discord" ? env.DISCORD_WEBHOOK_URL : env.FEISHU_WEBHOOK_URL) ?? "",
    );
  } catch {
    throw new AlertDeliveryError("configuration");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash
  )
    throw new AlertDeliveryError("configuration");
  const valid =
    provider === "discord"
      ? url.hostname === "discord.com" &&
        /^\/api(?:\/v10)?\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(url.pathname)
      : url.hostname === "open.feishu.cn" &&
        /^\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]+$/.test(url.pathname);
  if (!valid || url.href.length > 2048) throw new AlertDeliveryError("configuration");
  if (provider === "feishu" && env.FEISHU_WEBHOOK_SECRET && env.FEISHU_WEBHOOK_SECRET.length > 1024)
    throw new AlertDeliveryError("configuration");
  return {
    provider,
    url: url.href,
    target: createHash("sha256")
      .update(provider + ":" + url.href)
      .digest("hex"),
    ...(provider === "feishu" && env.FEISHU_WEBHOOK_SECRET
      ? { secret: env.FEISHU_WEBHOOK_SECRET }
      : {}),
  };
}
const payloadSchema = z.object({
  id: z.string().min(1).max(255),
  productName: z.string().min(1).max(160),
  amountCents: z.number().int().nonnegative().safe(),
  currency: z.string().regex(/^[a-zA-Z]{3}$/),
});
function message(row: PaymentAlertRecord) {
  const data = payloadSchema.parse(row);
  const amount = `${Math.trunc(data.amountCents / 100)}.${String(data.amountCents % 100).padStart(2, "0")}`;
  const clean = (text: string) => text.replace(/[\r\n<>@`*_\\]/g, " ");
  return `Payment received\nProduct: ${clean(data.productName)}\nAmount: ${data.currency.toUpperCase()} ${amount}\nReference: ${data.id.replace(/[^a-zA-Z0-9:_-]/g, " ")}`;
}
export function paymentAlertBody(
  config: PaymentAlertConfig,
  row: PaymentAlertRecord,
  now = Date.now(),
) {
  const text = message(row);
  if (config.provider === "discord") return { content: text, allowed_mentions: { parse: [] } };
  const timestamp = String(Math.floor(now / 1000));
  return {
    msg_type: "text",
    content: { text },
    ...(config.secret
      ? {
          timestamp,
          sign: createHmac("sha256", `${timestamp}\n${config.secret}`).update("").digest("base64"),
        }
      : {}),
  };
}
async function readReceipt(response: Response, signal: AbortSignal) {
  if (!response.body) throw new AlertDeliveryError("ambiguous");
  const reader = response.body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  let text = "",
    size = 0;
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 16384) throw new AlertDeliveryError("ambiguous");
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } finally {
    signal.removeEventListener("abort", cancel);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
/** Unknown outcomes never retry automatically: neither provider offers an idempotency key. */
export async function deliverPaymentAlert(
  config: PaymentAlertConfig,
  row: PaymentAlertRecord,
  transport: typeof fetch = fetch,
  timeoutMs = 10000,
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let phase = "payload";
  const operation = async () => {
    const url = new URL(config.url);
    if (config.provider === "discord") url.searchParams.set("wait", "true");
    const body = JSON.stringify(paymentAlertBody(config, row));
    phase = "fetch";
    const response = await transport(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      redirect: "manual",
      signal: controller.signal,
    });
    if (controller.signal.aborted) {
      void response.body?.cancel().catch(() => {});
      throw new AlertDeliveryError("ambiguous");
    }
    if (response.status === 429) {
      void response.body?.cancel().catch(() => {});
      throw new AlertDeliveryError("rate_limited", true);
    }
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new AlertDeliveryError(response.status >= 500 ? "ambiguous" : "rejected");
    }
    phase = "receipt";
    const receipt = await readReceipt(response, controller.signal);
    if (config.provider === "discord") z.object({ id: z.string().regex(/^\d+$/) }).parse(receipt);
    else {
      const { code } = z.object({ code: z.number().int() }).parse(receipt);
      if (code !== 0)
        throw new AlertDeliveryError(code === 11232 ? "rate_limited" : "rejected", code === 11232);
    }
  };
  try {
    await Promise.race([
      operation(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new AlertDeliveryError("ambiguous"));
        }, timeoutMs);
      }),
    ]);
  } catch (cause) {
    console.error(JSON.stringify({ event: "payment_alert_delivery_failed", phase }));
    if (cause instanceof AlertDeliveryError) throw cause;
    throw new AlertDeliveryError("ambiguous");
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
