import { getEnv } from "../env";
import { creemProvider } from "./creem";
import { stripeProvider } from "./stripe";
import type { PaymentProvider } from "./types";

export type { PaymentProvider, NormalizedPaymentEvent } from "./types";
export { WebhookVerificationError } from "./types";

/**
 * Registry of implemented payment providers (`stripe` and `creem` MoR).
 * Point `PAYMENT_PROVIDER` at `"stripe"` (default) or `"creem"`.
 */
const providers: Record<string, PaymentProvider> = {
  stripe: stripeProvider,
  creem: creemProvider,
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
