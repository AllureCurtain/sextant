import { capabilities } from "@sextant/site-config";
import { resolveChatConfig } from "../../lib/chat-config";
import { cacheKeySchema, cachePutRequestSchema, publicConfigSchema } from "../api";
import { authMethods } from "../auth-methods";
import { userCacheKey } from "../cache";
import { databaseConfigured, getStore } from "../data";
import { getEnv, getRevision } from "../env";
import { searchAvailable } from "../generation-search";
import { generationAvailable } from "../generations";
import type { ApiApp } from "../http-context";
import { actorHasScope, requireActor } from "../http-context";
import { catalogChannels, catalogCnyPrices, catalogPrices } from "../payments/catalog";
import { billingMode, configuredPaymentProviders } from "../payments/config";
import { authorizedMonitor, readiness } from "../readiness";
import { CACHE_TTL, createCacheKey, getOrSetCache } from "../server-cache";

export function registerHealthRoutes(app: ApiApp) {
  app.get("/api/health", (c) => {
    const env = getEnv();
    return c.json({
      environment: env.APP_ENV ?? "development",
      revision: getRevision(),
      bindings: {
        database: databaseConfigured(),
        files: Boolean(env.BUCKET),
        cache: Boolean(env.KV),
      },
    });
  });

  // Monitoring authentication is independent of database/session availability.
  app.get("/api/ready", async (c) => {
    c.header("Cache-Control", "no-store");
    const token = getEnv().OPS_TOKEN;
    if (!token || token.length < 32) return c.json({ error: "monitoring unavailable" }, 503);
    if (!authorizedMonitor(c.req.raw, token)) return c.json({ error: "unauthorized" }, 401);
    const result = await readiness();
    return c.json({ ...result, revision: getRevision() }, result.ready ? 200 : 503);
  });
}

export function registerSystemRoutes(app: ApiApp) {
  // Public runtime config — which optional integrations are actually configured.
  // Cached in KV for 60s when the binding is present.
  app.get("/api/config", async (c) => {
    const env = getEnv();
    const paymentProviders = capabilities.billing ? configuredPaymentProviders(env) : [];
    const billingReady = paymentProviders.length > 0;
    const activePaymentProvider = paymentProviders[0] ?? null;
    const prices = capabilities.billing ? catalogPrices(env) : {};
    const productChannels = billingReady ? catalogChannels(env) : {};
    const cnyPrices = capabilities.billing ? catalogCnyPrices() : {};
    const config = {
      capabilities,
      ai: capabilities.ai && generationAvailable(),
      aiSearch: capabilities.ai && searchAvailable(env) && generationAvailable(),
      ...authMethods(env),
      stripe: billingReady,
      paymentProvider: activePaymentProvider,
      paymentProviders,
      paymentMode: billingReady ? billingMode(env) : null,
      resend: Boolean(env.RESEND_API_KEY),
      requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION === "true",
      // Public (not a secret): Crisp puts the website id in the page anyway.
      crisp: resolveChatConfig(env).provider === "crisp" ? (env.CRISP_WEBSITE_ID ?? null) : null,
      chat: resolveChatConfig(env),
      // Availability information for marketing; checkout accepts product codes only.
      prices: capabilities.billing ? { ...prices, creditPack: prices["credit-pack"] ?? null } : {},
      productChannels,
      cnyPrices,
    };
    const key = createCacheKey("public-config", getRevision());
    const cached = await getOrSetCache({
      kv: capabilities.cache ? env.KV : undefined,
      key,
      ttlSeconds: CACHE_TTL.publicConfig,
      schema: publicConfigSchema,
      fetcher: async () => config,
    });
    return c.json(cached);
  });

  // Per-user KV endpoints (accepts session cookie or Bearer sk_live_… key with "read" scope).
  // Returns 503 when the namespace isn't bound (e.g. a fresh clone before wrangler.jsonc applies).
  app.get("/api/cache/:key", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "read"))
      return c.json({ error: "API key lacks required scope" }, 403);
    const key = cacheKeySchema.safeParse(c.req.param("key"));
    if (!key.success) return c.json({ error: "invalid cache key" }, 400);

    const kv = getEnv().KV;
    if (!kv) return c.json({ error: "KV binding not configured" }, 503);

    const value = await kv.get(userCacheKey(actor.userId, key.data));
    return c.json({ value });
  });

  app.put("/api/cache/:key", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "read"))
      return c.json({ error: "API key lacks required scope" }, 403);
    const key = cacheKeySchema.safeParse(c.req.param("key"));
    const body = cachePutRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!key.success || !body.success) return c.json({ error: "invalid cache request" }, 400);

    const kv = getEnv().KV;
    if (!kv) return c.json({ error: "KV binding not configured" }, 503);

    const cacheKey = userCacheKey(actor.userId, key.data);
    await kv.put(cacheKey, body.data.value, { expirationTtl: 3600 });
    const current = await getStore().users.find(actor.userId);
    if (!current || current.deletionStartedAt !== null) {
      await kv.delete(cacheKey);
      return c.json({ error: "account unavailable" }, 401);
    }
    return c.json({ ok: true });
  });
}
