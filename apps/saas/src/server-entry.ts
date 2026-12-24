import { siteConfig, capabilities, pageCapability } from "@sextant/site-config";
import { llmsFullTxt, llmsTxt, sitemapXml } from "@sextant/seo";
import { listPosts } from "./lib/blog";
import {
  configuredOrigin,
  publicLlmsPages,
  publicSitemapPages,
  robotsText,
} from "./lib/public-seo";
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
import { saveMaintenanceCursor } from "./server/maintenance-cursor";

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
      const pageModule = pageCapability(url.pathname);
      if (pageModule && !capabilities[pageModule])
        return new Response("Not found", { status: 404 });
      if (url.pathname.startsWith("/api/")) {
        return apiApp.fetch(request);
      }
      if (url.pathname === "/agent.md") {
        const env = getEnv();
        const origin = configuredOrigin(env.PUBLIC_SITE_URL) ?? url.origin;
        const enabledModules = (Object.entries(capabilities) as [string, boolean][])
          .filter(([, enabled]) => enabled)
          .map(([key]) => `- \`${key}\`: enabled`)
          .join("\n");
        const disabledModules = (Object.entries(capabilities) as [string, boolean][])
          .filter(([, enabled]) => !enabled)
          .map(([key]) => `- \`${key}\`: disabled`)
          .join("\n");
        const agentMarkdown = [
          `# ${siteConfig.brand.name} — Agent & API Entrypoint`,
          "",
          `- **Canonical Origin**: ${origin}`,
          `- **OpenAPI 3.1.0 Spec (Product API)**: ${origin}/api/openapi.json`,
          `- **Interactive API Explorer**: ${origin}/docs/api`,
          ...(capabilities.apiKeys
            ? [`- **Product User MCP (Streamable HTTP)**: ${origin}/api/mcp`]
            : []),
          "",
          "## Generate TypeScript SDK",
          "",
          "```bash",
          `npx openapi-typescript ${origin}/api/openapi.json -o api.d.ts`,
          "```",
          "",
          "## Authentication",
          "",
          "- **Product APIs**: Pass `Authorization: Bearer sk_live_<hex>` (scoped API keys support `read`, `ai`, `files`, and `credits`) or an authenticated browser session cookie.",
          "- **Admin Control Plane**: Pass `Authorization: Bearer sk_admin_<hex>` with explicit least-privilege scopes; mutating calls require an `Idempotency-Key` header, and high-risk (L3) writes queue for human admin approval.",
          "",
          "## Admin Control Plane",
          "",
          `- **Admin OpenAPI 3.1.0 Spec**: ${origin}/api/admin/openapi.json`,
          `- **Admin MCP (Streamable HTTP)**: ${origin}/api/admin/mcp`,
          "",
          "## Enabled Capability Modules",
          "",
          enabledModules || "- Core authentication and account management only",
          ...(disabledModules ? ["", "### Disabled Modules", "", disabledModules] : []),
          "",
          "## Discovery Endpoints",
          "",
          `- ${origin}/llms.txt`,
          `- ${origin}/llms-full.txt`,
          `- ${origin}/sitemap.xml`,
          "",
        ].join("\n");
        const headers: Record<string, string> = {
          "Content-Type": "text/markdown; charset=utf-8",
          "Cache-Control": "no-store",
        };
        if (env.NO_INDEX === "true") headers["X-Robots-Tag"] = "noindex, nofollow";
        return new Response(agentMarkdown, { headers });
      }
      if (
        url.pathname === "/sitemap.xml" ||
        url.pathname === "/robots.txt" ||
        url.pathname === "/llms.txt" ||
        url.pathname === "/llms-full.txt"
      ) {
        const env = getEnv();
        const context = {
          origin: configuredOrigin(env.PUBLIC_SITE_URL),
          noIndex: env.NO_INDEX === "true",
        };
        if (url.pathname === "/robots.txt")
          return new Response(robotsText(context), {
            headers: {
              "Cache-Control": "no-store",
              "X-Robots-Tag": "noindex",
              "Content-Type": "text/plain; charset=utf-8",
            },
          });
        if (!context.origin)
          return new Response("Site origin unavailable", {
            status: 503,
            headers: { "Cache-Control": "no-store" },
          });
        if (url.pathname === "/llms.txt" || url.pathname === "/llms-full.txt") {
          const llmsHeaders: Record<string, string> = {
            "Cache-Control": "no-store",
            "Content-Type": "text/plain; charset=utf-8",
          };
          if (context.noIndex) llmsHeaders["X-Robots-Tag"] = "noindex";
          const llmsPages = context.noIndex
            ? []
            : publicLlmsPages(listPosts(), siteConfig.blog?.enabled !== false, context.origin);
          return new Response(
            url.pathname === "/llms.txt"
              ? llmsTxt(siteConfig.brand.name, llmsPages)
              : llmsFullTxt(siteConfig.brand.name, llmsPages),
            { headers: llmsHeaders },
          );
        }
        const sitemapHeaders: Record<string, string> = {
          "Cache-Control": "no-store",
          "Content-Type": "application/xml; charset=utf-8",
        };
        if (context.noIndex) sitemapHeaders["X-Robots-Tag"] = "noindex";
        return new Response(
          sitemapXml(
            context.origin,
            context.noIndex
              ? []
              : publicSitemapPages(listPosts(), siteConfig.blog?.enabled !== false),
          ),
          { headers: sitemapHeaders },
        );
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
      // Finish/refund already queued tasks even after disabling new AI requests.
      withDataContext(maintainGenerations),
      withDataContext(maintainNewsletters),
      withDataContext(maintainPaymentAlerts),
      withDataContext(async () => {
        const env = getEnv();
        const cursor = (await env.KV?.get("maintenance:files:cursor")) ?? undefined;
        const result = await cleanupFiles(getStore().files, env.BUCKET, cursor);
        await saveMaintenanceCursor(
          env.KV,
          "maintenance:files:cursor",
          cursor,
          result.cursor ?? undefined,
        );
        if (result.failed) throw new Error("File maintenance incomplete");
      }),
    ]);
    if (result.some((item) => item.status === "rejected")) {
      console.error(JSON.stringify({ event: "scheduled_maintenance_failed" }));
      throw new Error("Scheduled maintenance incomplete");
    }
  },
};
