import { planLimits } from "../../config/entitlements";
import { recordGrowth } from "../analytics/growth";
import { checkoutRequestSchema, idempotencyKeySchema } from "../api";
import { getStore } from "../data";
import { deferDataWork } from "../data/context";
import { sendReceiptEmail } from "../emails";
import { consumeCredits, getOrCreateEntitlement } from "../entitlements";
import { getEnv } from "../env";
import { fileQuota } from "../files";
import type { ApiApp, AppContext } from "../http-context";
import { notifyLater, requireActor, requireUser, track } from "../http-context";
import { getProvider, WebhookVerificationError } from "../payments";
import { getCatalog } from "../payments/catalog";
import { billingConfigured } from "../payments/config";
import {
  CheckoutConflict,
  createOrderCheckout,
  listOrders,
  ownedOrder,
  publicOrder,
} from "../payments/orders";
import { reconcilePaymentEvent } from "../payments/reconcile";

async function processProviderWebhook(c: AppContext, expectedProvider: "stripe" | "creem") {
  const active = getEnv().PAYMENT_PROVIDER || "stripe";
  if (active !== expectedProvider) {
    return c.json({ error: `${expectedProvider} is not the active payment provider` }, 404);
  }
  try {
    const event = await getProvider(expectedProvider).handleWebhook(c.req.raw);
    const seen = await getStore().billing.eventSeen(event.id);
    if (seen) return c.json({ received: true, deduplicated: true });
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
    return c.json({ received: true });
  } catch (error) {
    if (error instanceof WebhookVerificationError)
      return c.json({ error: "invalid signature" }, 400);
    console.error("Payment event processing failed; provider should retry", {
      provider: expectedProvider,
      requestId: c.res.headers.get("X-Request-Id"),
    });
    return c.json({ error: "handler failed" }, 500);
  }
}

export function registerBillingRoutes(app: ApiApp) {
  app.get("/api/entitlement", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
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
      currency: item.currency,
      mode: item.mode,
      credits: item.credits,
      available: Boolean(item.stripePriceId && ready),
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
    if (!row.stripeCustomerId || row.stripeCustomerId.startsWith("creem_pending_"))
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
    const userId = actor?.userId ?? null;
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

  // Raw body required for signature verification — each provider reads it before
  // any JSON parse, normalizes the event, and deduplicates by provider event id.
  app.post("/api/webhooks/stripe", (c) => processProviderWebhook(c, "stripe"));
  app.post("/api/webhooks/creem", (c) => processProviderWebhook(c, "creem"));
}
