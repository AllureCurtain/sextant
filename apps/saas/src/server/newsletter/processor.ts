import type { NewsletterStore } from "../data/contracts";
import { NewsletterError, synchronizeNewsletter, type NewsletterConfig } from "./providers";

export async function processNewsletter(
  store: NewsletterStore,
  id: string,
  config: NewsletterConfig | (() => Promise<NewsletterConfig>),
  fetcher = fetch,
) {
  const lease = crypto.randomUUID();
  const row = await store.claim(id, lease, Date.now());
  if (!row) return;
  try {
    config = typeof config === "function" ? await config() : config;
    if (row.syncTarget !== config.target || row.syncProvider !== config.provider)
      throw new NewsletterError(true, "destination_mismatch");
    const status = await synchronizeNewsletter(
      config,
      row.email,
      row.unsubscribedAt === null,
      fetcher,
    );
    await store.settle(id, lease, row.syncVersion, true, status);
  } catch (error) {
    await store.settle(
      id,
      lease,
      row.syncVersion,
      false,
      error instanceof NewsletterError ? error.code : "persistence_or_response_unavailable",
      error instanceof NewsletterError && error.permanent,
    );
    console.error(JSON.stringify({ event: "newsletter_sync_failed" }));
  }
}
