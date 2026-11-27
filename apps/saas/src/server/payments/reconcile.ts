import { recordGrowth } from "../analytics/growth";
import { deferDataWork } from "../data/context";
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
  // Settlement success is independent of the number of credits granted.
  const paid =
    event.action === "checkout"
      ? event.status === "paid"
      : event.action === "invoice" &&
        event.paid &&
        ["subscription_create", "subscription_cycle"].includes(event.reason ?? "");
  if (
    getEnv().POSTHOG_ENABLED === "true" &&
    paid &&
    (event.action === "checkout" || event.action === "invoice") &&
    event.settlement &&
    result.order?.userId
  ) {
    deferDataWork(
      recordGrowth(
        result.order.userId,
        "payment.succeeded",
        `payment:${event.settlement.paymentIntentId}`,
        {
          amount_cents: event.settlement.amountCents,
          currency: event.settlement.currency,
          product: result.order.productCode,
        },
        event.created * 1000,
      ),
    );
  }
  return result;
}
