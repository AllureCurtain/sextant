import { apiCapability, capabilities } from "@sextant/site-config";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./env";
import { getEnv, getRevision } from "./env";
import type { AppBindings } from "./http-context";
import { hashApiKey, limitOrReply, requireActor } from "./http-context";
import { enabledPaymentProviders } from "./payments/config";
import { clientIp } from "./rate-limit";
import { requestLogEntry } from "./request-log";
import { registerAuthAccountRoutes } from "./routes/auth-account";
import { registerBillingRoutes } from "./routes/billing";
import { registerCustomRoutes } from "./routes/custom";
import { registerInvestigations } from "./routes/investigations";
import { registerOpenApiRoutes } from "./routes/openapi";
import { registerPublicAdminRoutes } from "./routes/public-admin";
import { registerRedemptionRoutes } from "./routes/redemptions";
import { registerHealthRoutes, registerSystemRoutes } from "./routes/system";
import { registerUserMcpRoutes } from "./routes/user-mcp";
import { registerWorkspaceRoutes } from "./routes/workspace";

/**
 * Hono app for the SaaS API.
 *
 * Mounted in the custom server entry (`src/server-entry.ts`):
 *   - `/api/auth/*`            → Better Auth handler (sign-up, sign-in, OAuth, Magic Link)
 *   - `/api/webhooks/stripe`   → Stripe webhook (raw body, signature verified)
 *   - `/api/webhooks/creem`    → Creem MoR webhook (raw body, HMAC-SHA256 verified)
 *   - `/api/webhooks/alipay`   → Alipay OpenAPI V3 webhook (raw body, RSA2 verified)
 *   - `/api/webhooks/wechat`   → WeChat Pay API V3 webhook (raw body, RSA + AES-256-GCM verified)
 *   - `/api/*`                 → the app's own JSON & SSE API (see api.ts routes table)
 *
 * Domain endpoints live under `src/server/routes/*` and share the deterministic
 * middleware pipeline declared below. Downstream product routes mount inside
 * `src/server/routes/custom.ts`. Everything else falls through to TanStack Start SSR.
 */

const app = new Hono<AppBindings>();

app.use("*", async (c, next) => {
  const requestId = crypto.randomUUID();
  c.header("X-Request-Id", requestId);
  c.header("Cache-Control", "no-store");
  if (getEnv().NO_INDEX === "true") c.header("X-Robots-Tag", "noindex, nofollow");
  await next();
  console.log(JSON.stringify(requestLogEntry(c, requestId, getRevision())));
});

for (const path of ["/api/newsletter/subscribe", "/api/newsletter/unsubscribe"]) {
  app.use(
    path,
    cors({
      origin: "*",
      allowMethods: ["POST", "OPTIONS"],
      allowHeaders: ["Content-Type"],
      credentials: false,
    }),
  );
}

app.use(
  "/api/analytics/handoff",
  cors({
    origin: (origin) => (origin === getEnv().POSTHOG_CONTENT_ORIGIN ? origin : ""),
    allowMethods: ["POST", "OPTIONS"],
    allowHeaders: ["Content-Type"],
    credentials: false,
  }),
);

// Health and readiness probes run prior to capability and rate-limit middleware.
registerHealthRoutes(app);

// Abuse-prone endpoints get a per-IP cap (and per-user cap when authenticated).
const RATE_LIMIT_RULES = [
  {
    match: (p: string) => p.startsWith("/api/account/avatar"),
    key: "avatar",
    limit: 30,
    user: true,
  },
  {
    match: (p: string) => p === "/api/account/delete",
    key: "account-delete",
    limit: 10,
    user: false,
  },
  { match: (p: string) => p === "/api/mcp", key: "user-mcp", limit: 30, user: true },
  { match: (p: string) => p === "/api/admin/mcp", key: "admin-mcp", limit: 30, user: true },
  { match: (p: string) => p.startsWith("/api/admin/"), key: "admin", limit: 10, user: true },
  { match: (p: string) => p.startsWith("/api/auth/"), key: "auth", limit: 30, user: false },
  {
    match: (p: string) => p === "/api/keys" || p.startsWith("/api/keys/"),
    key: "keys",
    limit: 20,
    user: true,
  },
  {
    match: (p: string) => p === "/api/credits/consume" || p === "/api/credits/redeem",
    key: "credits",
    limit: 10,
    user: true,
  },
  { match: (p: string) => p.startsWith("/api/ai/tasks"), key: "ai-poll", limit: 120, user: true },
  { match: (p: string) => p.startsWith("/api/ai/"), key: "ai", limit: 20, user: true },
  {
    match: (p: string) => p === "/api/waitlist" || p.startsWith("/api/newsletter/"),
    key: "email-capture",
    limit: 10,
    user: false,
  },
  { match: (p: string) => p.startsWith("/api/cache/"), key: "cache", limit: 30, user: true },
  {
    match: (p: string) => p.startsWith("/api/notifications"),
    key: "notifications",
    limit: 30,
    user: true,
  },
  { match: (p: string) => p.startsWith("/api/files"), key: "files", limit: 30, user: true },
  {
    match: (p: string) => p === "/api/checkout" || p === "/api/billing-portal",
    key: "checkout",
    limit: 10,
    user: true,
  },
];

app.use("/api/*", async (c, next) => {
  const module = apiCapability(c.req.path);
  if (module && !capabilities[module]) return c.json({ error: "feature unavailable" }, 404);
  if (module === "billing" && enabledPaymentProviders(getEnv()).length === 0)
    return c.json({ error: "payments unavailable" }, 503);
  const matched = RATE_LIMIT_RULES.find((r) => r.match(new URL(c.req.raw.url).pathname));
  // Searching/paging and mutation protection use separate bounded counters.
  const rule =
    matched?.key === "admin" && c.req.method === "GET"
      ? { ...matched, key: "admin-read", limit: 120 }
      : matched;
  if (rule) {
    const response = await limitOrReply(
      c,
      `ip:${rule.key}:${clientIp(c.req.raw)}`,
      rule.user ? 120 : rule.limit,
    );
    if (response) return response;
    if (rule.user) {
      const authHeader = c.req.header("authorization");
      const isAdminRule =
        rule.key === "admin" || rule.key === "admin-read" || rule.key === "admin-mcp";
      if (isAdminRule && authHeader && /^Bearer sk_admin_[a-f0-9]{32}$/.test(authHeader)) {
        const raw = authHeader.slice(7);
        const keyBucket = (await hashApiKey(raw)).slice(0, 24);
        const response = await limitOrReply(c, `admin-key:${rule.key}:${keyBucket}`, rule.limit);
        if (response) return response;
      } else {
        const allowApiKey = [
          "user-mcp",
          "credits",
          "ai",
          "ai-poll",
          "files",
          "notifications",
          "cache",
        ].includes(rule.key);
        const actor = await requireActor(c.req.raw, { allowApiKey });
        if (actor) {
          const response = await limitOrReply(c, `user:${rule.key}:${actor.userId}`, rule.limit);
          if (response) return response;
        }
      }
    }
  }
  await next();
});

registerAuthAccountRoutes(app);
registerSystemRoutes(app);
registerOpenApiRoutes(app);
registerBillingRoutes(app);
registerWorkspaceRoutes(app);
registerUserMcpRoutes(app);
registerInvestigations(app);
registerRedemptionRoutes(app);
registerPublicAdminRoutes(app);
registerCustomRoutes(app);

export default app;
export type { Env };
