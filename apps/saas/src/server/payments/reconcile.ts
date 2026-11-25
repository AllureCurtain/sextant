import { getStore } from "../data";
import { getEnv } from "../env";
import { paymentAlertConfig } from "../payment-alerts/providers";
import { publishPaymentAlert } from "../payment-alerts";
import type { NormalizedPaymentEvent } from "./types";
export async function reconcilePaymentEvent(event: NormalizedPaymentEvent, requestId: string) {
  let config;
  try {
    config = paymentAlertConfig(getEnv());
  } catch {
    console.error(JSON.stringify({ event: "payment_alert_configuration_failed" }));
  }
  const result = await getStore().billing.applyEvent(event, requestId, config ?? undefined);
  if (
    config &&
    result.grantApplied &&
    (event.action === "checkout" || event.action === "invoice") &&
    event.settlement
  )
    await publishPaymentAlert(event.settlement.id);
  return result;
}
