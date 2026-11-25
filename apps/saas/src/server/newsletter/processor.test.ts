import { expect, test, vi } from "vitest";
import type { NewsletterRecord, NewsletterStore } from "../data/contracts";
import { newsletterConfig } from "./providers";
import { processNewsletter } from "./processor";

test("configuration loss and destination drift stop claimed work without provider calls", async () => {
  const original = await newsletterConfig({
    NEWSLETTER_PROVIDER: "resend",
    NEWSLETTER_RESEND_API_KEY: "fixture-original",
  });
  const row: NewsletterRecord = {
    id: crypto.randomUUID(),
    email: "fixture@example.test",
    confirmedAt: new Date(),
    unsubscribedAt: null,
    createdAt: new Date(),
    syncProvider: original.provider,
    syncTarget: original.target,
    syncVersion: 1,
    syncStatus: "processing",
    syncAttempts: 1,
    syncAvailableAt: 0,
    syncLeaseUntil: 0,
    syncLease: null,
    syncRemoteStatus: null,
  };
  for (const [key, reason] of [
    [undefined, "configuration_unavailable"],
    ["fixture-rotated", "destination_mismatch"],
  ]) {
    const settle = vi.fn(async () => {});
    const store: NewsletterStore = {
      claim: async () => row,
      settle,
      intent: async () => row,
      find: async () => row,
      due: async () => [],
      failures: async () => [],
      retry: async () => false,
    };
    const fetcher = vi.fn<typeof fetch>();
    const logging = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await processNewsletter(
        store,
        row.id,
        () => newsletterConfig({ NEWSLETTER_PROVIDER: "resend", NEWSLETTER_RESEND_API_KEY: key }),
        fetcher,
      );
      expect(fetcher).not.toHaveBeenCalled();
      expect(settle).toHaveBeenCalledWith(row.id, expect.any(String), 1, false, reason, true);
    } finally {
      logging.mockRestore();
    }
  }
});
