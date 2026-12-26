import { z } from "zod";
import { getEnv } from "../env";
import { getStore } from "../data";
import { deferDataWork, withDataContext } from "../data/context";
import { localRateLimits } from "../rate-limit";
import { paymentAlertConfig } from "./providers";
import { processPaymentAlert } from "./processor";
const messageSchema = z.strictObject({
  version: z.literal(1),
  kind: z.literal("payment-alert"),
  id: z.string().min(1).max(255),
});
function transport(): typeof fetch {
  const env = getEnv();
  if (!env.PAYMENT_ALERT_TEST_BASE_URL) return fetch;
  if (
    env.APP_ENV !== "test" ||
    !localRateLimits(env) ||
    env.PAYMENT_ALERT_TEST_BASE_URL !== "http://127.0.0.1:3404"
  )
    throw new Error("Invalid test transport");
  return (input, init) => {
    const rawUrl =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(rawUrl);
    return fetch(
      `${env.PAYMENT_ALERT_TEST_BASE_URL}/${url.hostname}${url.pathname}${url.search}`,
      init,
    );
  };
}
const process = (id: string) =>
  processPaymentAlert(
    getStore().paymentAlerts,
    id,
    () => paymentAlertConfig(getEnv()),
    transport(),
  );
export async function publishPaymentAlert(id: string) {
  try {
    const env = getEnv();
    if (env.JOBS) await env.JOBS.send({ version: 1, kind: "payment-alert", id });
    else if (localRateLimits(env)) deferDataWork(process(id));
    else throw new Error("Queue unavailable");
  } catch {
    console.error(JSON.stringify({ event: "payment_alert_publish_failed" }));
  }
}
export async function consumePaymentAlerts(batch: MessageBatch<unknown>) {
  for (const message of batch.messages) {
    const parsed = messageSchema.safeParse(message.body);
    if (!parsed.success) {
      message.ack();
      continue;
    }
    try {
      await withDataContext(() => process(parsed.data.id));
      message.ack();
    } catch {
      console.error(JSON.stringify({ event: "payment_alert_processing_failed" }));
      message.retry({ delaySeconds: 60 });
    }
  }
}
export async function maintainPaymentAlerts() {
  const rows = await getStore().paymentAlerts.due(Date.now());
  for (const row of rows) await publishPaymentAlert(row.id);
}
export async function retryPaymentAlert(id: string) {
  const row = await getStore().paymentAlerts.find(id),
    config = paymentAlertConfig(getEnv());
  if (!row || !config || row.provider !== config.provider || row.target !== config.target)
    return false;
  if (!(await getStore().paymentAlerts.retry(id))) return false;
  await publishPaymentAlert(id);
  return true;
}
