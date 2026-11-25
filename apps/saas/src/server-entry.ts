import { consumePaymentAlerts, maintainPaymentAlerts } from "./server/payment-alerts";
import { consumeNewsletters, maintainNewsletters } from "./server/newsletter";
import { consumeGenerations, maintainGenerations } from "./server/generations";
import { cleanupFiles } from "./server/files";
import { getStore } from "./server/data";
import { consumeJobs, maintainJobs } from "./server/jobs";
import { withDataContext } from "./server/data/context";
import { createServerEntry } from "@tanstack/react-start/server-entry";
import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import apiApp from "./server/app";
import { getEnv } from "./server/env";

/**
 * Custom server entry.
 *
 * `/api/*` is served by the Hono app (Better Auth + JSON API + Stripe webhook);
 * everything else is handled by the TanStack Start SSR pipeline. Wrangler
 * points here via `main` in wrangler.jsonc.
 */

const startHandler = createStartHandler(defaultStreamHandler);

const entry = createServerEntry({
  fetch(request: Request) {
    return withDataContext(async () => {
      const url = new URL(request.url);
      if (url.pathname.startsWith("/api/")) {
        return apiApp.fetch(request);
      }
      const response = await startHandler(request);
      if (getEnv().NO_INDEX !== "true") return response;
      const headers = new Headers(response.headers);
      headers.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    });
  },
});

export default {
  ...entry,
  async queue(batch: MessageBatch<unknown>) {
    // Keep legacy UUID-only mail messages compatible with already queued deliveries.
    const generation = batch.messages.filter(
      (m) =>
        m.body && typeof m.body === "object" && "kind" in m.body && m.body.kind === "generation",
    );
    const newsletter = batch.messages.filter(
      (m) =>
        m.body && typeof m.body === "object" && "kind" in m.body && m.body.kind === "newsletter",
    );
    const alerts = batch.messages.filter(
      (m) =>
        m.body && typeof m.body === "object" && "kind" in m.body && m.body.kind === "payment-alert",
    );
    if (alerts.length) await consumePaymentAlerts({ ...batch, messages: alerts });
    const mail = batch.messages.filter(
      (m) => !generation.includes(m) && !newsletter.includes(m) && !alerts.includes(m),
    );
    if (newsletter.length) await consumeNewsletters({ ...batch, messages: newsletter });
    if (generation.length) await consumeGenerations({ ...batch, messages: generation });
    if (mail.length) await consumeJobs({ ...batch, messages: mail });
  },
  async scheduled() {
    const result = await Promise.allSettled([
      maintainJobs(),
      withDataContext(maintainGenerations),
      withDataContext(maintainNewsletters),
      withDataContext(maintainPaymentAlerts),
      withDataContext(async () => {
        const env = getEnv();
        const cursor = (await env.KV?.get("maintenance:files:cursor")) ?? undefined;
        const result = await cleanupFiles(getStore().files, env.BUCKET, cursor);
        if (env.KV) {
          if (result.cursor) await env.KV.put("maintenance:files:cursor", result.cursor);
          else await env.KV.delete("maintenance:files:cursor");
        }
        if (result.failed) throw new Error("File maintenance incomplete");
      }),
    ]);
    if (result.some((item) => item.status === "rejected")) {
      console.error(JSON.stringify({ event: "scheduled_maintenance_failed" }));
      throw new Error("Scheduled maintenance incomplete");
    }
  },
};
