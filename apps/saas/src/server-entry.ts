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
  queue: consumeJobs,
  async scheduled() {
    await maintainJobs();
  },
};
