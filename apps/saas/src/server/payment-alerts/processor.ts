import type { PaymentAlertStore } from "../data/contracts";
import { AlertDeliveryError, deliverPaymentAlert, type PaymentAlertConfig } from "./providers";
export async function processPaymentAlert(
  store: PaymentAlertStore,
  id: string,
  config: () => PaymentAlertConfig | null,
  transport: typeof fetch = fetch,
) {
  const lease = crypto.randomUUID(),
    row = await store.claim(id, lease, Date.now());
  if (!row) return;
  try {
    const current = config();
    if (!current || current.provider !== row.provider || current.target !== row.target)
      throw new AlertDeliveryError("configuration");
    await deliverPaymentAlert(current, row, transport);
  } catch (cause) {
    const error = cause instanceof AlertDeliveryError ? cause : new AlertDeliveryError("ambiguous");
    await store.settle(id, lease, error.retryable ? "retry" : "failed", error.reason);
    return;
  }
  // A database failure after remote success leaves a lease for manual reconciliation.
  await store.settle(id, lease, "sent", null);
}
