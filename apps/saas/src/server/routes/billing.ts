import { planLimits } from "../../config/entitlements";
import { recordGrowth } from "../analytics/growth";
import { checkoutRequestSchema, idempotencyKeySchema } from "../api";
import { getStore } from "../data";
import { isPendingCustomerPlaceholder } from "../data/reconciliation";
import { deferDataWork } from "../data/context";
import { sendReceiptEmail } from "../emails";
import { consumeCredits, getOrCreateEntitlement } from "../entitlements";
import { getEnv } from "../env";
import { fileQuota } from "../files";
import type { ApiApp, AppContext } from "../http-context";
import { actorHasScope, notifyLater, requireActor, requireUser, track } from "../http-context";
import { getProvider, WebhookVerificationError } from "../payments";
import { getCatalog } from "../payments/catalog";
import {
  billingConfigured,
  configuredPaymentProviders,
  enabledPaymentProviders,
} from "../payments/config";
import {
  CheckoutConflict,
  createOrderCheckout,
  listOrders,
  ownedOrder,
  publicOrder,
} from "../payments/orders";
import { reconcilePaymentEvent } from "../payments/reconcile";
import { clientIp } from "../rate-limit";

type SupportedWebhookProvider = "stripe" | "creem" | "alipay" | "wechat";

function webhookAck(c: AppContext, provider: SupportedWebhookProvider, deduplicated = false) {
  if (provider === "alipay") {
    return c.text("success", 200);
  }
  if (provider === "wechat") {
    return c.json({ code: "SUCCESS", message: "OK" }, 200);
  }
  return c.json(deduplicated ? { received: true, deduplicated: true } : { received: true });
}

function webhookNack(
  c: AppContext,
  provider: SupportedWebhookProvider,
  status: 400 | 404 | 500,
  message: string,
) {
  if (provider === "alipay") {
    return c.text("failure", status);
  }
  if (provider === "wechat") {
    return c.json({ code: "FAIL", message }, status);
  }
  return c.json({ error: message }, status);
}

async function processProviderWebhook(c: AppContext, expectedProvider: SupportedWebhookProvider) {
  if (!enabledPaymentProviders(getEnv()).includes(expectedProvider)) {
    return webhookNack(
      c,
      expectedProvider,
      404,
      `${expectedProvider} is not an enabled payment provider`,
    );
  }
  try {
    const event = await getProvider(expectedProvider).handleWebhook(c.req.raw);
    const seen = await getStore().billing.eventSeen(event.id);
    if (seen) return webhookAck(c, expectedProvider, true);
    const applied = await reconcilePaymentEvent(event, c.res.headers.get("X-Request-Id")!);
    if (
      applied.grantApplied &&
      applied.order?.userId &&
      (event.action === "checkout" || event.action === "invoice") &&
      event.settlement
    ) {
      const owner = await getStore().users.find(applied.order.userId);
      if (owner)
        await sendReceiptEmail(owner.email, {
          name: owner.name,
          amountCents: event.settlement.amountCents,
          currency: applied.order.currency,
          planName: applied.order.productName,
        });
    }
    return webhookAck(c, expectedProvider);
  } catch (error) {
    if (error instanceof WebhookVerificationError)
      return webhookNack(c, expectedProvider, 400, "invalid signature");
    console.error("Payment event processing failed; provider should retry", {
      provider: expectedProvider,
      requestId: c.res.headers.get("X-Request-Id"),
    });
    return webhookNack(c, expectedProvider, 500, "handler failed");
  }
}

export function registerBillingRoutes(app: ApiApp) {
  app.get("/api/entitlement", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, ["read", "credits", "ai", "files"]))
      return c.json({ error: "API key lacks required scope" }, 403);
    const row = await getOrCreateEntitlement(actor.userId);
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
    const ready = billingConfigured(getEnv());
    const products = (await getCatalog()).map((item) => ({
      code: item.code,
      planId: item.planId,
      interval: item.interval,
      name: item.name,
      amountCents: item.amountCents,
      cnyAmountCents: item.cnyAmountCents ?? null,
      currency: item.currency,
      mode: item.mode,
      credits: item.credits,
      available: Boolean(ready && (item.channels.length > 0 || item.stripePriceId)),
      channels: ready ? item.channels : [],
    }));
    return c.json({ products });
  });

  app.get("/api/orders", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "read"))
      return c.json({ error: "API key lacks required scope" }, 403);
    return c.json({ orders: (await listOrders(actor.userId)).map(publicOrder) });
  });

  app.get("/api/orders/:id", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "read"))
      return c.json({ error: "API key lacks required scope" }, 403);
    const order = await ownedOrder(c.req.param("id"), actor.userId);
    if (!order) return c.json({ error: "not found" }, 404);
    return c.json({ order: publicOrder(order) });
  });

  app.get("/api/credits/ledger", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, ["read", "credits"]))
      return c.json({ error: "API key lacks required scope" }, 403);
    await getOrCreateEntitlement(actor.userId);
    const entries = await getStore().credits.list(actor.userId);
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
        clientIp(c.req.raw),
        parsed.data.provider,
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
    const portalProvider = configuredPaymentProviders(env).find(
      (provider) => provider === "stripe" || provider === "creem",
    );
    if (!portalProvider) {
      return c.json({ error: "billing portal unavailable for direct credit-pack provider" }, 400);
    }
    const payments = getProvider(portalProvider);
    const row = await getOrCreateEntitlement(session.user.id);
    if (!row.stripeCustomerId || isPendingCustomerPlaceholder(row.stripeCustomerId))
      return c.json({ error: "no billing account" }, 400);

    const portal = await payments.createPortal({
      customerId: row.stripeCustomerId,
      returnUrl: `${env.PUBLIC_SITE_URL}/dashboard`,
    });
    return c.json({ url: portal.url });
  });

  // The sample paywalled action: consumes 1 credit. Accepts either a session
  // cookie (dashboard button) or `Authorization: Bearer sk_live_…` (API key).
  app.post("/api/credits/consume", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "credits"))
      return c.json({ error: "API key lacks required scope" }, 403);
    const userId = actor.userId;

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

  // Raw body required for signature verification — each provider reads it before
  // any JSON parse, normalizes the event, and deduplicates by provider event id.
  app.post("/api/webhooks/stripe", (c) => processProviderWebhook(c, "stripe"));
  app.post("/api/webhooks/creem", (c) => processProviderWebhook(c, "creem"));
  app.post("/api/webhooks/alipay", (c) => processProviderWebhook(c, "alipay"));
  app.post("/api/webhooks/wechat", (c) => processProviderWebhook(c, "wechat"));
}
