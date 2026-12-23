import { getEnv } from "../env";
import { alipayProvider } from "./alipay";
import { creemProvider } from "./creem";
import { stripeProvider } from "./stripe";
import type { PaymentProvider } from "./types";
import { wechatProvider } from "./wechat";

export type { PaymentProvider, NormalizedPaymentEvent } from "./types";
export { WebhookVerificationError } from "./types";

/**
 * Registry of implemented payment providers (`stripe`, `creem` MoR, `alipay` V3, and `wechat` Pay V3).
 * Point `PAYMENT_PROVIDER` at `"stripe"` (default), `"creem"`, `"alipay"`, or `"wechat"`.
 */
const providers: Record<string, PaymentProvider> = {
  stripe: stripeProvider,
  creem: creemProvider,
  alipay: alipayProvider,
  wechat: wechatProvider,
};

/**
 * Resolve the active provider. Reads `PAYMENT_PROVIDER` (default "stripe");
 * an explicit `name` argument overrides the env var.
 */
export function getProvider(name?: string): PaymentProvider {
  const key = name ?? (getEnv().PAYMENT_PROVIDER || "stripe");
  const provider = providers[key];
  if (!provider) {
    throw new Error(
      `Unknown payment provider "${key}". Available: ${Object.keys(providers).join(", ")}`,
    );
  }
  return provider;
}
