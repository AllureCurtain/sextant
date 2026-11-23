import { waitUntil } from "cloudflare:workers";
import { getStore } from "../data";
import { getEnv } from "../env";
import type {
  NewsletterProvider,
  SubscriberRow,
  SubscribeParams,
  UnsubscribeParams,
} from "./types";

/**
 * Database-backed `NewsletterProvider`. The `newsletter_subscriber` table is the
 * source of truth for every provider — this file is the reference
 * implementation (`local` = this; `resend` = this + a Resend notification).
 *
 * Resend's transactional API has no subscriber-list primitive, so the "resend"
 * provider keeps the database and fires a fire-and-forget notification to the list owner
 * on each new subscriber, only when `RESEND_API_KEY` is set.
 */

const FROM = "Sextant <noreply@sextant.dev>";

/** Notify the list owner about a new subscriber — fire-and-forget. */
function notifyNewSubscriber(email: string, source?: string) {
  waitUntil(
    (async () => {
      const env = getEnv();
      if (!env.RESEND_API_KEY) return;
      try {
        const { send } = await import("@sextant/email");
        await send(
          {
            from: FROM,
            to: FROM,
            subject: "New newsletter subscriber",
            html: `<p>${email} subscribed${source ? ` via ${source}` : ""}.</p>`,
          },
          env.RESEND_API_KEY,
        );
      } catch (err) {
        console.error("newsletter notification send failed", err);
      }
    })(),
  );
}

/**
 * Build the Database-backed provider. `notifyOnSubscribe` adds the Resend
 * notification; `local` and the remote stubs all wrap this base.
 */
export function createDatabaseProvider(opts?: { notifyOnSubscribe?: boolean }): NewsletterProvider {
  return {
    name: opts?.notifyOnSubscribe ? "resend" : "local",

    async subscribe({ email, source }: SubscribeParams): Promise<{ ok: true }> {
      const created = await getStore().newsletter.subscribe(email);
      if (created && opts?.notifyOnSubscribe) notifyNewSubscriber(email, source);
      return { ok: true };
    },

    async unsubscribe({ email }: UnsubscribeParams): Promise<{ ok: boolean }> {
      return { ok: await getStore().newsletter.unsubscribe(email) };
    },

    async listSubscribers(): Promise<SubscriberRow[]> {
      const rows = await getStore().newsletter.list();
      return rows.map((r) => ({
        email: r.email,
        confirmedAt: r.confirmedAt instanceof Date ? r.confirmedAt.getTime() : null,
        unsubscribedAt: r.unsubscribedAt instanceof Date ? r.unsubscribedAt.getTime() : null,
      }));
    },
  };
}

/**
 * "resend" provider: the Database-backed store plus a Resend notification to the
 * list owner on each new subscriber.
 */
export const resendProvider: NewsletterProvider = createDatabaseProvider({
  notifyOnSubscribe: true,
});
