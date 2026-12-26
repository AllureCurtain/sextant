import { z } from "zod";
import { getEnv } from "../env";
import { getStore } from "../data";
import { deferDataWork, withDataContext } from "../data/context";
import { localRateLimits } from "../rate-limit";
import { NewsletterError, newsletterConfig } from "./providers";
import { processNewsletter } from "./processor";
export { NewsletterError } from "./providers";

const messageSchema = z.strictObject({
  version: z.literal(1),
  kind: z.literal("newsletter"),
  id: z.uuid(),
});
function transport(): typeof fetch {
  const env = getEnv();
  if (!env.NEWSLETTER_TEST_BASE_URL) return fetch;
  if (
    env.APP_ENV !== "test" ||
    !localRateLimits(env) ||
    env.NEWSLETTER_TEST_BASE_URL !== "http://127.0.0.1:3403"
  )
    throw new NewsletterError(true);
  return (input, init) => {
    const rawUrl =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(rawUrl);
    return fetch(
      `${env.NEWSLETTER_TEST_BASE_URL}/${url.hostname}${url.pathname}${url.search}`,
      init,
    );
  };
}
async function process(id: string) {
  return processNewsletter(
    getStore().newsletter,
    id,
    () => newsletterConfig(getEnv()),
    transport(),
  );
}
async function publish(id: string) {
  const env = getEnv();
  try {
    if (env.JOBS) await env.JOBS.send({ version: 1, kind: "newsletter", id });
    else if (localRateLimits(env)) deferDataWork(process(id));
    else throw new NewsletterError(true);
  } catch {
    console.error(JSON.stringify({ event: "newsletter_publish_failed" }));
  }
}
export async function requestNewsletter(email: string, subscribed: boolean) {
  const config = await newsletterConfig(getEnv());
  if (config.provider !== "local" && !getEnv().JOBS && !localRateLimits(getEnv()))
    throw new NewsletterError(true);
  const row = await getStore().newsletter.intent(email, subscribed, config.provider, config.target);
  if (row.syncTarget !== config.target) throw new NewsletterError(true);
  if (row.syncStatus === "failed") throw new NewsletterError();
  if (row.syncStatus !== "synced") await publish(row.id);
  return {
    ok: true as const,
    status:
      config.provider === "local"
        ? ("saved" as const)
        : row.syncStatus === "synced"
          ? ("synced" as const)
          : ("pending" as const),
  };
}
export async function consumeNewsletters(batch: MessageBatch<unknown>) {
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
      console.error(JSON.stringify({ event: "newsletter_processing_unavailable" }));
      message.retry({ delaySeconds: 60 });
    }
  }
}
export async function maintainNewsletters() {
  const rows = await getStore().newsletter.due(Date.now());
  for (const row of rows) await publish(row.id);
}
export async function retryNewsletter(id: string) {
  const config = await newsletterConfig(getEnv());
  const row = await getStore().newsletter.find(id);
  if (!row || row.syncTarget !== config.target || !(await getStore().newsletter.retry(id)))
    return false;
  await publish(id);
  return true;
}
