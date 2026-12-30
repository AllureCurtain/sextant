import { getEnv } from "../env";
import { alipayProvider } from "./alipay";
import { configuredPaymentProviders, enabledPaymentProviders } from "./config";
import { creemProvider } from "./creem";
import { stripeProvider } from "./stripe";
import type { PaymentProvider } from "./types";
import { wechatProvider } from "./wechat";

export type { PaymentProvider, NormalizedPaymentEvent } from "./types";
export { WebhookVerificationError } from "./types";
export type { SupportedPaymentProvider } from "./config";
export {
  SUPPORTED_PAYMENT_PROVIDERS,
  configuredPaymentProviders,
  enabledPaymentProviders,
} from "./config";

/**
 * Registry of implemented payment providers (`stripe`, `creem` MoR, `alipay` V3, and `wechat` Pay V3).
 * Point `PAYMENT_PROVIDER` at a single provider or set `PAYMENT_PROVIDERS` (e.g. `"stripe,alipay,wechat"`).
 */
const providers: Record<string, PaymentProvider> = {
  stripe: stripeProvider,
  creem: creemProvider,
  alipay: alipayProvider,
  wechat: wechatProvider,
};

/**
 * Resolve a payment provider by explicit name, or fall back to the primary configured/enabled provider.
 */
export function getProvider(name?: string): PaymentProvider {
  const env = getEnv();
  const key =
    name ??
    configuredPaymentProviders(env)[0] ??
    enabledPaymentProviders(env)[0] ??
    (env.PAYMENT_PROVIDER || "stripe");
  const provider = providers[key];
  if (!provider) {
    throw new Error(
      `Unknown payment provider "${key}". Available: ${Object.keys(providers).join(", ")}`,
    );
  }
  return provider;
}
