import { resolveChatConfig } from "../lib/chat-config";
import { CONSENT_AGE_MS } from "@sextant/analytics";
import { analyticsHandoffSchema, analyticsPreferenceSchema } from "./api";
import { growthConfig, recordGrowth } from "./analytics/growth";
import { createHandoff, redeemHandoff } from "./analytics/handoff";
import { capabilities, apiCapability } from "@sextant/site-config";
import { stripeConfigured, stripeMode } from "./payments/config";
import { planLimits } from "../config/entitlements";
import { authMethods } from "./auth-methods";
import { retryPaymentAlert } from "./payment-alerts";

import { currentAvatar } from "./avatar";
import { ownedImage } from "./generation-image-input";
import { avatarRequestSchema } from "./api";
import { adminUsersQuerySchema, adminUserActionSchema } from "./api";
import { AccountDeletionError, deleteAccount } from "./account-deletion";
import { searchAvailable } from "./generation-search";
import { generationAvailable, submitGeneration, publicTask } from "./generations";
import { readiness, authorizedMonitor } from "./readiness";
import { retryJob } from "./jobs";

import {
  cleanupFiles,
  deleteFile,
  FileError,
  fileQuota,
  readUpload,
  uploadFile,
  uploadPolicy,
  listFilePage,
} from "./files";
import { deferDataWork } from "./data/context";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { requestLogEntry } from "./request-log";
import type { Context } from "hono";
import { getAuth } from "./auth";
import { getStore, databaseConfigured } from "./data";
import { sendReceiptEmail } from "./emails";
import { getEnv, getRevision } from "./env";
import { handleAuthRequest } from "./auth-diagnostics";
import { getProvider, WebhookVerificationError } from "./payments";
import { requestNewsletter, retryNewsletter } from "./newsletter";
import { newsletterRequestSchema, newsletterRetrySchema } from "./api";
import { cors } from "hono/cors";
import { getAnalytics } from "./analytics";
import { consumeCredits, getOrCreateEntitlement } from "./entitlements";
import { getCatalog, catalogPrices } from "./payments/catalog";
import {
  CheckoutConflict,
  createOrderCheckout,
  listOrders,
  ownedOrder,
  publicOrder,
} from "./payments/orders";
import { reconcilePaymentEvent } from "./payments/reconcile";
import { clientIp, rateLimit } from "./rate-limit";
import { userCacheKey } from "./cache";
import { CACHE_TTL, createCacheKey, getOrSetCache } from "./server-cache";
import {
  generationRequestSchema,
  deleteAccountRequestSchema,
  retryJobRequestSchema,
  fileCleanupRequestSchema,
  publicConfigSchema,
  paymentAlertRetrySchema,
  paymentAlertPublicSchema,
  cacheKeySchema,
  cachePutRequestSchema,
  checkoutRequestSchema,
  idempotencyKeySchema,
  createKeyRequestSchema,
  waitlistRequestSchema,
} from "./api";
import type { Env } from "./env";

/**
 * Hono app for the SaaS API.
 *
 * Mounted in the custom server entry (`src/server-entry.ts`):
 *   - `/api/auth/*`    → Better Auth handler (sign-up, sign-in, OAuth, sessions)
 *   - `/api/webhooks/stripe` → Stripe webhook (raw body, signature verified)
 *   - `/api/*`         → the app's own JSON API (see api.ts routes table)
 *
 * Everything else falls through to the TanStack Start SSR handler.
 */

type Bindings = { Bindings: Env };
const app = new Hono<Bindings>();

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

// ── Rate limiting ───────────────────────────────────────────────────────────
// Abuse-prone endpoints get a per-IP cap. In production this also consults the
// Cloudflare Rate Limiting binding; in dev an in-memory sliding window
// enforces the same policy (see src/server/rate-limit.ts).

async function limitOrReply(c: Context, key: string, limit: number) {
  const result = await rateLimit(key, limit);
  if (result === null) return null;
  return c.json(
    { error: result.status === 429 ? "rate limit exceeded" : "service temporarily unavailable" },
    result.status,
    { "Retry-After": String(result.retryAfter) },
  );
}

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
  { match: (p: string) => p.startsWith("/api/admin/"), key: "admin", limit: 10, user: true },
  { match: (p: string) => p.startsWith("/api/auth/"), key: "auth", limit: 30, user: false },
  {
    match: (p: string) => p === "/api/keys" || p.startsWith("/api/keys/"),
    key: "keys",
    limit: 20,
    user: true,
  },
  { match: (p: string) => p === "/api/credits/consume", key: "credits", limit: 10, user: true },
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
  if (module === "billing" && getEnv().PAYMENT_PROVIDER === "none")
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
      const userId =
        (rule.key === "credits" ? await verifyApiKey(c.req.raw) : null) ??
        (await requireUser(c.req.raw))?.user.id;
      if (userId) {
        const response = await limitOrReply(c, `user:${rule.key}:${userId}`, rule.limit);
        if (response) return response;
      }
    }
  }
  await next();
});

// ── Auth (Better Auth) ────────────────────────────────────────────────────
// Better Auth owns every method under /api/auth/*. We mount it with `on` so
// GET (session fetch, OAuth callbacks) and POST (sign-up, sign-in, sign-out)
// all reach the same handler.
app.on(["GET", "POST"], "/api/auth/*", (c) => {
  if (c.req.path.startsWith("/api/auth/admin/"))
    return c.json({ error: "Use the application administration policy" }, 403);
  const env = getEnv();
  return handleAuthRequest(
    c.req.raw,
    {
      requestId: c.res.headers.get("X-Request-Id")!,
      environment: env.APP_ENV ?? "development",
      revision: getRevision(),
    },
    {
      google: authMethods(env).googleOAuth,
      github: authMethods(env).githubOAuth,
    },
    (diagnostics) => getAuth(diagnostics).handler(c.req.raw),
  );
});

// Explicit account lifecycle; generic auth deletion remains disabled.
app.post(
  "/api/account/delete",
  bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
  async (c) => {
    c.header("Cache-Control", "no-store");
    if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
      return c.json({ error: "invalid origin" }, 403);
    const input = deleteAccountRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Confirm deletion with DELETE" }, 400);
    const auth = getAuth();
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: "unauthorized" }, 401);
    if (input.data.password) {
      try {
        await auth.api.verifyPassword({
          headers: c.req.raw.headers,
          body: { password: input.data.password },
        });
      } catch {
        return c.json({ error: "Current password could not be verified" }, 400);
      }
    } else if (Date.now() - new Date(session.session.createdAt).getTime() >= 300_000) {
      return c.json({ error: "Enter your current password or sign in again before deleting" }, 403);
    }
    try {
      await deleteAccount(session.user.id);
      return c.json({ deleted: true });
    } catch (error) {
      if (error instanceof AccountDeletionError)
        return c.json({ error: error.message }, error.status);
      return c.json({ error: "Account cleanup could not finish. Please retry deletion." }, 503);
    }
  },
);

// Preferences are separate from auth and never make an account usable.
app.get("/api/analytics/preferences", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ userId: null, granted: false, campaign: null });
  const preference = await getStore().analytics.preference(session.user.id);
  return c.json({
    userId: session.user.id,
    granted: Boolean(preference?.granted && Date.now() - preference.updatedAt <= CONSENT_AGE_MS),
    campaign: preference?.campaign ?? null,
  });
});
app.post("/api/analytics/preferences", bodyLimit({ maxSize: 2048 }), async (c) => {
  if (c.req.header("origin") !== new URL(getEnv().PUBLIC_SITE_URL).origin)
    return c.json({ error: "invalid origin" }, 403);
  const parsed = analyticsPreferenceSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid preference" }, 400);
  const session = await requireUser(c.req.raw);
  if (session)
    await getStore().analytics.setPreference(
      session.user.id,
      parsed.data.granted,
      parsed.data.campaign ?? null,
    );
  return c.json({ saved: true, userId: session?.user.id ?? null });
});
app.post("/api/analytics/handoff", bodyLimit({ maxSize: 2048 }), async (c) => {
  const limited = await limitOrReply(
    c,
    `growth-handoff:${c.req.header("CF-Connecting-IP") ?? "local"}`,
    30,
  );
  if (limited) return limited;
  try {
    const env = getEnv();
    if (!growthConfig(env) || !env.POSTHOG_CONTENT_ORIGIN)
      return c.json({ error: "unavailable" }, 404);
    const parsed = analyticsHandoffSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "invalid handoff" }, 400);
    const audience = new URL(env.PUBLIC_SITE_URL).origin;
    const origin = c.req.header("origin");
    if (parsed.data.action === "create") {
      if (origin !== env.POSTHOG_CONTENT_ORIGIN) return c.json({ error: "invalid origin" }, 403);
      return c.json({
        token: await createHandoff(
          env.BETTER_AUTH_SECRET,
          audience,
          parsed.data.anonymousId,
          parsed.data.campaign,
        ),
      });
    }
    if (origin !== audience) return c.json({ error: "invalid origin" }, 403);
    return c.json(await redeemHandoff(env.BETTER_AUTH_SECRET, audience, parsed.data.token));
  } catch {
    return c.json({ error: "invalid or expired handoff" }, 400);
  }
});

// ── Helpers ────────────────────────────────────────────────────────────────

async function requireUser(request: Request) {
  const auth = getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return null;
  const user = await getStore().users.find(session.user.id);
  if (
    !user ||
    user.deletionStartedAt !== null ||
    (user.banned && (!user.banExpires || user.banExpires.getTime() > Date.now()))
  )
    return null;
  return { ...session, user: { ...session.user, role: user.role } };
}

function isAdmin(session: Awaited<ReturnType<typeof requireUser>>): boolean {
  if (!session) return false;
  const role = (session.user as { role?: string | null }).role ?? "";
  return role.split(",").includes("admin");
}

/**
 * Insert an in-app notification for a user. Fire-and-forget safe: callers may
 * `void` the promise — failures are logged, never surfaced to the request.
 */
async function notify(
  userId: string,
  type: "info" | "success" | "warning" | "billing" | "system",
  title: string,
  body?: string,
) {
  await getStore().notifications.create({
    id: crypto.randomUUID(),
    userId,
    type,
    title,
    body: body ?? null,
  });
}

/** Fire-and-forget wrapper — notification writes never fail the request. */
function notifyLater(
  userId: string,
  type: "info" | "success" | "warning" | "billing" | "system",
  title: string,
  body?: string,
) {
  deferDataWork(
    notify(userId, type, title, body).catch(() => console.error("notification insert failed")),
  );
}

/**
 * Fire-and-forget analytics event — resolves the provider once per call and
 * never throws into the request path.
 */
function track(
  name: string,
  opts?: { userId?: string; props?: Record<string, string | number | boolean | undefined> },
) {
  Promise.resolve(
    getAnalytics().trackEvent({ name, userId: opts?.userId, props: opts?.props }),
  ).catch((err) => console.error("[analytics] trackEvent failed", err));
}

// ── API keys ───────────────────────────────────────────────────────────────
// Keys look like `sk_live_` + 32 hex chars. Only the SHA-256 hash is stored;
// the raw key is returned exactly once at creation.

const API_KEY_PREFIX = "sk_live_";

async function hashApiKey(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateApiKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return API_KEY_PREFIX + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Verify `Authorization: Bearer sk_live_…`. Returns the owning user id, or null
 * when the header is missing/malformed, the key is unknown, or it was revoked.
 * A valid lookup also bumps `lastUsedAt`.
 */
async function verifyApiKey(request: Request): Promise<string | null> {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const raw = header.slice("Bearer ".length).trim();
  if (!raw.startsWith(API_KEY_PREFIX)) return null;

  const store = getStore();
  const row = await store.keys.findByHash(await hashApiKey(raw));
  if (!row || row.revokedAt) return null;
  const owner = await store.users.find(row.userId);
  if (
    !owner ||
    owner.deletionStartedAt !== null ||
    (owner.banned && (!owner.banExpires || owner.banExpires.getTime() > Date.now()))
  )
    return null;

  await store.keys.touch(row.id);
  return row.userId;
}

// ── JSON API ───────────────────────────────────────────────────────────────

app.get("/api/session", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  return c.json({ user: session.user, isAdmin: isAdmin(session) });
});

// Public runtime config — which optional integrations are actually configured.
// Cached in KV for 60s when the binding is present.
app.get("/api/config", async (c) => {
  const env = getEnv();
  const config = {
    capabilities,
    ai: capabilities.ai && generationAvailable(),
    aiSearch: capabilities.ai && searchAvailable(env) && generationAvailable(),
    ...authMethods(env),
    stripe: capabilities.billing && stripeConfigured(env),
    paymentMode: capabilities.billing && stripeConfigured(env) ? stripeMode(env) : null,
    resend: Boolean(env.RESEND_API_KEY),
    requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION === "true",
    // Public (not a secret): Crisp puts the website id in the page anyway.
    crisp: resolveChatConfig(env).provider === "crisp" ? (env.CRISP_WEBSITE_ID ?? null) : null,
    chat: resolveChatConfig(env),
    // Availability information for marketing; checkout accepts product codes only.
    prices: capabilities.billing
      ? { ...catalogPrices(env), creditPack: catalogPrices(env)["credit-pack"] ?? null }
      : {},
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

// ── Cache demo (KV) ────────────────────────────────────────────────────────
// Session-required demo endpoints over the KV binding. Returns 503 when the
// namespace isn't bound (e.g. a fresh clone before wrangler.jsonc applies).

app.get("/api/cache/:key", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  const key = cacheKeySchema.safeParse(c.req.param("key"));
  if (!key.success) return c.json({ error: "invalid cache key" }, 400);

  const kv = getEnv().KV;
  if (!kv) return c.json({ error: "KV binding not configured" }, 503);

  const value = await kv.get(userCacheKey(session.user.id, key.data));
  return c.json({ value });
});

app.put("/api/cache/:key", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  const key = cacheKeySchema.safeParse(c.req.param("key"));
  const body = cachePutRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!key.success || !body.success) return c.json({ error: "invalid cache request" }, 400);

  const kv = getEnv().KV;
  if (!kv) return c.json({ error: "KV binding not configured" }, 503);

  const cacheKey = userCacheKey(session.user.id, key.data);
  await kv.put(cacheKey, body.data.value, { expirationTtl: 3600 });
  const current = await getStore().users.find(session.user.id);
  if (!current || current.deletionStartedAt !== null) {
    await kv.delete(cacheKey);
    return c.json({ error: "account unavailable" }, 401);
  }
  return c.json({ ok: true });
});

app.get("/api/entitlement", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  const row = await getOrCreateEntitlement(session.user.id);
  return c.json({
    limits: {
      ...planLimits(row),
      storageBytes: Math.min(planLimits(row).storageBytes, fileQuota(getEnv()).bytes),
      storageFiles: Math.min(planLimits(row).storageFiles, fileQuota(getEnv()).files),
    },
    plan: row.plan,
    status: row.status,
    credits: row.credits,
    creditDebt: row.creditDebt,
    stripeCustomerId: row.stripeCustomerId,
  });
});

app.get("/api/products", async (c) => {
  const products = (await getCatalog()).map((item) => ({
    code: item.code,
    planId: item.planId,
    interval: item.interval,
    name: item.name,
    amountCents: item.amountCents,
    currency: item.currency,
    mode: item.mode,
    credits: item.credits,
    available: Boolean(item.stripePriceId && stripeConfigured(getEnv())),
  }));
  return c.json({ products });
});

app.get("/api/orders", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  return c.json({ orders: (await listOrders(session.user.id)).map(publicOrder) });
});

app.get("/api/orders/:id", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  const order = await ownedOrder(c.req.param("id"), session.user.id);
  if (!order) return c.json({ error: "not found" }, 404);
  return c.json({ order: publicOrder(order) });
});

app.get("/api/credits/ledger", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  await getOrCreateEntitlement(session.user.id);
  const entries = await getStore().credits.list(session.user.id);
  return c.json({
    entries: entries.map(
      ({ id, amount, kind, orderId, action, balanceAfter, debtAfter, createdAt }) => ({
        id,
        amount,
        kind,
        orderId,
        action,
        balanceAfter,
        debtAfter,
        createdAt,
      }),
    ),
  });
});

app.post("/api/checkout", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  const parsed = checkoutRequestSchema.safeParse(await c.req.json().catch(() => null));
  const key = idempotencyKeySchema.safeParse(c.req.header("Idempotency-Key"));
  if (!parsed.success || !key.success)
    return c.json({ error: "Product code and UUID Idempotency-Key required" }, 400);
  try {
    const checkout = await createOrderCheckout(
      session.user,
      parsed.data.productCode,
      key.data,
      c.res.headers.get("X-Request-Id")!,
    );
    if (getEnv().POSTHOG_ENABLED === "true")
      deferDataWork(
        recordGrowth(session.user.id, "checkout.started", `checkout:${checkout.orderId}`, {
          product: parsed.data.productCode,
        }),
      );
    return c.json(checkout);
  } catch (error) {
    if (error instanceof CheckoutConflict)
      return c.json({ error: error.message, retryWithNewKey: error.retryWithNewKey }, 409);
    const details = error as { type?: string; code?: string; param?: string };
    console.error("Checkout creation failed; retry with the same idempotency key", {
      requestId: c.res.headers.get("X-Request-Id"),
      type: details.type,
      code: details.code,
      param: details.param,
    });
    return c.json({ error: "Checkout unavailable; retry your request" }, 503);
  }
});

app.post("/api/billing-portal", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  const env = getEnv();
  const payments = getProvider();
  const row = await getOrCreateEntitlement(session.user.id);
  if (!row.stripeCustomerId) return c.json({ error: "no billing account" }, 400);

  const portal = await payments.createPortal({
    customerId: row.stripeCustomerId,
    returnUrl: `${env.PUBLIC_SITE_URL}/dashboard`,
  });
  return c.json({ url: portal.url });
});

// The sample paywalled action: consumes 1 credit. Accepts either a session
// cookie (dashboard button) or `Authorization: Bearer sk_live_…` (API key).
app.post("/api/credits/consume", async (c) => {
  let userId = await verifyApiKey(c.req.raw);
  if (!userId) {
    const session = await requireUser(c.req.raw);
    userId = session?.user.id ?? null;
  }
  if (!userId) return c.json({ error: "unauthorized" }, 401);

  const key = c.req.header("Idempotency-Key");
  if (key && !idempotencyKeySchema.safeParse(key).success)
    return c.json({ error: "invalid idempotency key" }, 400);
  const result = await consumeCredits(userId, 1, "paywalled-action", key);
  if (!result.ok) {
    return c.json({ error: "insufficient credits", credits: result.credits }, 402);
  }

  track("credits.consume", {
    userId,
    props: { action: "paywalled-action", remaining: result.credits },
  });
  if (result.credits === 0) {
    notifyLater(
      userId,
      "warning",
      "Credits exhausted",
      "You've used all your credits. Upgrade to keep going.",
    );
  }

  return c.json({ ok: true, credits: result.credits });
});

// ── API keys ────────────────────────────────────────────────────────────────
// Session-only management endpoints. Raw keys are never stored — the hash is —
// and never returned after creation.

app.post("/api/keys", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  const body = await c.req.json().catch(() => null);
  const parsed = createKeyRequestSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "invalid request" }, 400);

  const raw = generateApiKey();
  const id = crypto.randomUUID();
  const row = await getStore().keys.create({
    id,
    userId: session.user.id,
    name: parsed.data.name,
    keyHash: await hashApiKey(raw),
    prefix: raw.slice(0, 8),
  });

  if (!row)
    return c.json(
      { error: "API key limit reached; revoke an unused key or upgrade your plan" },
      409,
    );

  track("key.create", { userId: session.user.id });
  notifyLater(
    session.user.id,
    "success",
    "API key created",
    "Store it safely — we won't show it again.",
  );

  return c.json(
    {
      id,
      name: parsed.data.name,
      key: raw, // shown once — never stored, never returned again
      prefix: raw.slice(0, 8),
      createdAt: row?.createdAt instanceof Date ? row.createdAt.getTime() : Date.now(),
    },
    201,
  );
});

app.get("/api/keys", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  const rows = await getStore().keys.list(session.user.id);

  return c.json({
    keys: rows.map((k) => ({
      ...k,
      lastUsedAt: k.lastUsedAt instanceof Date ? k.lastUsedAt.getTime() : null,
      createdAt: k.createdAt instanceof Date ? k.createdAt.getTime() : Number(k.createdAt),
      revokedAt: k.revokedAt instanceof Date ? k.revokedAt.getTime() : null,
    })),
  });
});

app.delete("/api/keys/:id", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  const row = await getStore().keys.findOwned(c.req.param("id"), session.user.id);
  if (!row) return c.json({ error: "not found" }, 404);
  if (row.revokedAt) return c.json({ ok: true }); // already revoked — idempotent

  await getStore().keys.revoke(row.id, session.user.id);
  return c.json({ ok: true });
});

app.get("/api/usage", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  const rows = await getStore().usage.list(session.user.id);

  return c.json({
    events: rows.map((e) => ({
      ...e,
      createdAt: e.createdAt instanceof Date ? e.createdAt.getTime() : Number(e.createdAt),
    })),
  });
});

// ── Notifications ─────────────────────────────────────────────────────────
// In-app notifications shown in the topbar bell. Session-only.

app.get("/api/notifications", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  const rows = await getStore().notifications.list(session.user.id);

  const notifications = rows.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    readAt: n.readAt instanceof Date ? n.readAt.getTime() : n.readAt ? Number(n.readAt) : null,
    createdAt: n.createdAt instanceof Date ? n.createdAt.getTime() : Number(n.createdAt),
  }));

  return c.json({
    notifications,
    unreadCount: notifications.filter((n) => n.readAt === null).length,
  });
});

app.post("/api/notifications/:id/read", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  const row = await getStore().notifications.findOwned(c.req.param("id"), session.user.id);
  if (!row) return c.json({ error: "not found" }, 404);
  if (row.readAt) return c.json({ ok: true }); // already read — idempotent

  await getStore().notifications.read(row.id, session.user.id);
  return c.json({ ok: true });
});

app.post("/api/notifications/read-all", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  await getStore().notifications.readAll(session.user.id);
  return c.json({ ok: true });
});

// ── Admin ─────────────────────────────────────────────────────────────────

app.get("/api/admin/users", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
  const input = adminUsersQuerySchema.safeParse(c.req.query());
  if (!input.success) return c.json({ error: "Invalid search or pagination" }, 400);
  return c.json(await getStore().admin.list(input.data));
});

app.get("/api/admin/users/:id", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
  const user = await getStore().admin.detail(c.req.param("id"));
  return user ? c.json({ user }) : c.json({ error: "Account not found" }, 404);
});

app.post(
  "/api/admin/users/:id/actions",
  bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
  async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session || !isAdmin(session)) return c.json({ error: "forbidden" }, 403);
    if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
      return c.json({ error: "invalid origin" }, 403);
    const input = adminUserActionSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Confirm a valid action, reason and expiry" }, 400);
    const changed = await getStore().admin.act(
      session.user.id,
      session.session.id,
      c.req.param("id"),
      input.data,
    );
    if (!changed)
      return c.json(
        {
          error:
            "Account unavailable or protected. Refresh the list; you cannot modify your own account.",
        },
        409,
      );
    return c.json({ ok: true });
  },
);

// ── Payment webhook ────────────────────────────────────────────────────────
// Raw body required for signature verification — the provider reads it before
// any JSON parse. The provider normalizes the event; the handler translates it
// into one entitlement change and dedups by provider event id.
app.post("/api/webhooks/stripe", async (c) => {
  try {
    const event = await getProvider().handleWebhook(c.req.raw);
    const seen = await getStore().billing.eventSeen(event.id);
    if (seen) return c.json({ received: true, deduplicated: true });
    const applied = await reconcilePaymentEvent(event, c.res.headers.get("X-Request-Id")!);
    if (applied.grantApplied && applied.order?.userId) {
      const owner = await getStore().users.find(applied.order.userId);
      if (owner)
        await sendReceiptEmail(owner.email, {
          name: owner.name,
          amountCents: applied.order.amountCents,
          currency: applied.order.currency,
          planName: applied.order.productName,
        });
    }
    return c.json({ received: true });
  } catch (error) {
    if (error instanceof WebhookVerificationError)
      return c.json({ error: "invalid signature" }, 400);
    console.error("Payment event processing failed; provider should retry", {
      requestId: c.res.headers.get("X-Request-Id"),
    });
    return c.json({ error: "handler failed" }, 500);
  }
});

// ── Newsletter ─────────────────────────────────────────────────────────────

// Public opt-in endpoints accept no cookies and expose no account data. CORS is
// intentionally scoped to these two routes so the independent content app works.
for (const path of ["/api/newsletter/subscribe", "/api/newsletter/unsubscribe"]) {
  app.post(
    path,
    bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      const input = newsletterRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!input.success) return c.json({ error: "Enter a valid email address" }, 400);
      try {
        const result = await requestNewsletter(input.data.email, path.endsWith("/subscribe"));
        return c.json(result, result.status === "pending" ? 202 : 200);
      } catch {
        return c.json(
          { error: "Newsletter subscription is unavailable. Please try again later." },
          503,
        );
      }
    },
  );
}
app.get("/api/admin/newsletter", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
  return c.json({
    entries: (await getStore().newsletter.failures()).map((row) => ({
      id: row.id,
      email: row.email,
      provider: row.syncProvider,
      status: row.syncStatus,
      attempts: row.syncAttempts,
      subscribed: row.unsubscribedAt === null,
    })),
  });
});
app.post("/api/admin/newsletter/:id/retry", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
  if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
    return c.json({ error: "invalid origin" }, 403);
  const input = newsletterRetrySchema.safeParse(await c.req.json().catch(() => null));
  if (!input.success || !idempotencyKeySchema.safeParse(c.req.param("id")).success)
    return c.json({ error: "Confirm retry with RETRY" }, 400);
  try {
    return (await retryNewsletter(c.req.param("id")))
      ? c.json({ ok: true, status: "pending" }, 202)
      : c.json(
          { error: "Sync is active, unavailable or belongs to a different provider configuration" },
          409,
        );
  } catch {
    return c.json({ error: "Newsletter synchronization unavailable" }, 503);
  }
});

app.post("/api/waitlist", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = waitlistRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "invalid email" }, 400);
  }
  const { email } = parsed.data;
  const source = parsed.data.source ?? null;

  const created = await getStore().waitlist.join(email, source);
  return c.json({ ok: true }, created ? 201 : 200);
});

// Private profile images never expose a public R2 URL or fetch a remote image.
app.get("/api/account/avatar", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  return c.json(await currentAvatar(getStore(), session.user.id));
});
app.post(
  "/api/account/avatar",
  bodyLimit({ maxSize: 1024, onError: (c) => c.json({ error: "request too large" }, 413) }),
  async (c) => {
    if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
      return c.json({ error: "invalid origin" }, 403);
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);
    const input = avatarRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "invalid avatar selection" }, 400);
    const store = getStore();
    if (input.data.fileId) {
      try {
        await ownedImage(store.files, getEnv().BUCKET, session.user.id, input.data.fileId);
      } catch {
        return c.json(
          { error: "Choose an available owned PNG, JPEG or WebP image up to 4 MiB" },
          400,
        );
      }
    }
    if (!(await store.users.setAvatar(session.user.id, input.data.fileId)))
      return c.json({ error: "Avatar selection changed; refresh and retry" }, 409);
    return c.json(await currentAvatar(store, session.user.id));
  },
);
app.get("/api/account/avatar/image", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  const store = getStore();
  const avatar = await currentAvatar(store, session.user.id);
  if (!avatar.fileId || avatar.fileId !== c.req.query("fileId"))
    return c.json({ error: "not found" }, 404);
  try {
    const image = await ownedImage(store.files, getEnv().BUCKET, session.user.id, avatar.fileId);
    return new Response(image.bytes, {
      headers: {
        "Content-Type": image.contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        Vary: "Cookie",
      },
    });
  } catch {
    return c.json({ error: "image unavailable" }, 404);
  }
});

// ── File storage (R2) ──────────────────────────────────────────────────────

app.post("/api/files/upload", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  try {
    const { file, folder } = await readUpload(c.req.raw, uploadPolicy(getEnv()));
    const result = await uploadFile(
      getStore().files,
      getEnv().BUCKET,
      session.user.id,
      file,
      fileQuota(getEnv()),
      folder,
    );
    track("file.upload", { userId: session.user.id, props: { contentType: file.type } });
    return c.json(result, 201);
  } catch (error) {
    if (error instanceof FileError) return c.json({ error: error.message }, error.status);
    throw error;
  }
});

app.get("/api/files", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  try {
    return c.json(
      await listFilePage(getStore().files, session.user.id, c.req.query(), uploadPolicy(getEnv())),
    );
  } catch (error) {
    if (error instanceof FileError) return c.json({ error: error.message }, error.status);
    throw error;
  }
});

app.get("/api/files/:id/download", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  const row = await getStore().files.findOwned(c.req.param("id"), session.user.id);
  if (!row || row.status !== "ready") return c.json({ error: "not found" }, 404);

  const env = getEnv();
  const object = await env.BUCKET.get(row.key);
  if (!object) return c.json({ error: "file missing" }, 404);

  const headers = new Headers();
  headers.set("Content-Type", row.contentType);
  headers.set("Content-Disposition", `attachment; filename="${encodeURIComponent(row.name)}"`);
  headers.set("ETag", object.httpEtag);
  return new Response(object.body, { headers });
});

app.delete("/api/files/:id", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);

  try {
    if (!(await deleteFile(getStore().files, getEnv().BUCKET, c.req.param("id"), session.user.id)))
      return c.json({ error: "not found" }, 404);
    return c.json({ ok: true });
  } catch (error) {
    if (error instanceof FileError) return c.json({ error: error.message }, error.status);
    throw error;
  }
});

app.post("/api/admin/storage/cleanup", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
  const body = fileCleanupRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: "invalid request" }, 400);
  try {
    return c.json(await cleanupFiles(getStore().files, getEnv().BUCKET, body.data.cursor));
  } catch {
    return c.json({ error: "maintenance temporarily unavailable" }, 503);
  }
});

app.post("/api/admin/jobs/:id/retry", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
  const id = idempotencyKeySchema.safeParse(c.req.param("id"));
  if (!id.success || !retryJobRequestSchema.safeParse(await c.req.json().catch(() => null)).success)
    return c.json({ error: "invalid request" }, 400);
  try {
    const status = await retryJob(id.data);
    if (status === "missing") return c.json({ error: "not found" }, 404);
    if (status !== "queued") return c.json({ error: "job is active or expired" }, 409);
    return c.json({ status });
  } catch {
    return c.json({ error: "retry temporarily unavailable" }, 503);
  }
});

// Durable tasks require caller-generated UUID keys; retries return the same job.
app.post(
  "/api/ai/tasks",
  bodyLimit({
    maxSize: 65536,
    onError: (c) => c.json({ error: "generation request too large" }, 413),
  }),
  async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);
    const key = idempotencyKeySchema.safeParse(c.req.header("Idempotency-Key"));
    const input = generationRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!key.success || !input.success) return c.json({ error: "invalid request" }, 400);
    if (!generationAvailable()) return c.json({ error: "AI binding not configured" }, 503);
    if (input.data.kind === "search" && !searchAvailable(getEnv()))
      return c.json({ error: "Web search gateway not configured" }, 503);
    c.header("Cache-Control", "no-store");
    let result;
    try {
      result = await submitGeneration(session.user.id, input.data, key.data);
    } catch {
      console.error(JSON.stringify({ event: "generation_submit_unavailable" }));
      return c.json({ error: "generation temporarily unavailable" }, 503);
    }
    if ("conflict" in result)
      return c.json({ error: "idempotency key already used for different input" }, 409);
    if (!result.task)
      return c.json(
        {
          error:
            result.reason === "credits" ? "insufficient credits" : "generation capacity reached",
        },
        result.reason === "credits" ? 402 : 429,
      );
    return c.json(publicTask(result.task), 202);
  },
);
app.get("/api/ai/tasks", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  c.header("Cache-Control", "no-store");
  try {
    return c.json((await getStore().tasks.list(session.user.id)).map(publicTask));
  } catch {
    console.error(JSON.stringify({ event: "generation_read_unavailable" }));
    return c.json({ error: "generation temporarily unavailable" }, 503);
  }
});
app.get("/api/ai/tasks/:id", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!session) return c.json({ error: "unauthorized" }, 401);
  const id = idempotencyKeySchema.safeParse(c.req.param("id"));
  if (!id.success) return c.json({ error: "not found" }, 404);
  c.header("Cache-Control", "no-store");
  try {
    const task = await getStore().tasks.find(id.data, session.user.id);
    return task ? c.json(publicTask(task)) : c.json({ error: "not found" }, 404);
  } catch {
    console.error(JSON.stringify({ event: "generation_read_unavailable" }));
    return c.json({ error: "generation temporarily unavailable" }, 503);
  }
});

// Legacy synchronous calls cannot bypass task reservations or the inference budget.
for (const path of ["summarize", "translate", "chat", "image", "edit-image"]) {
  app.post(`/api/ai/${path}`, async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);
    return c.json(
      { error: "Use /api/ai/tasks with an Idempotency-Key. Image editing is not supported." },
      410,
    );
  });
}

app.get("/api/admin/payment-alerts", async (c) => {
  const session = await requireUser(c.req.raw);
  if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
  return c.json({
    entries: (await getStore().paymentAlerts.failures()).map((row) =>
      paymentAlertPublicSchema.parse(row),
    ),
  });
});
app.post(
  "/api/admin/payment-alerts/retry",
  bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
  async (c) => {
    const session = await requireUser(c.req.raw);
    if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
    if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
      return c.json({ error: "invalid origin" }, 403);
    const input = paymentAlertRetrySchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success)
      return c.json({ error: "Acknowledge possible duplicate delivery before retrying" }, 400);
    try {
      if (!(await retryPaymentAlert(input.data.id)))
        return c.json(
          {
            error:
              "Alert is unavailable, still processing or targets another provider configuration",
          },
          409,
        );
    } catch {
      return c.json(
        { error: "Configure the original payment alert destination before retrying" },
        409,
      );
    }
    return c.json({ ok: true });
  },
);

export default app;
export type { Env };
