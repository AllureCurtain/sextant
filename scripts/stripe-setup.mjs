// Legacy Sextant acceptance provisioning. General projects use stripe:catalog.
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { local, rootEnv, saas, saveRootEnv, writeJson } from "./local-paths.mjs";

const Stripe = createRequire(resolve(saas, "package.json"))("stripe");
if (!process.argv.includes("--legacy-sextant-acceptance"))
  throw new Error(
    "Use stripe:catalog for a generic read-only plan, or explicitly pass --legacy-sextant-acceptance for the historical Sextant fixture",
  );
const env = rootEnv();
if (!/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY ?? ""))
  throw new Error("A saved Stripe test key is required");
const stripe = new Stripe(env.STRIPE_SECRET_KEY);
const pro = await stripe.prices.retrieve(env.STRIPE_PRICE_ID);
const reference = await stripe.prices.retrieve(
  env.STRIPE_EXISTING_CREDIT_PACK_PRICE_ID || env.STRIPE_CREDIT_PACK_PRICE_ID,
);
if (
  pro.livemode ||
  reference.livemode ||
  pro.unit_amount !== 1900 ||
  pro.currency !== "usd" ||
  pro.recurring?.interval !== "month" ||
  pro.recurring.interval_count !== 1
)
  throw new Error("Unexpected test prices");
const product = typeof reference.product === "string" ? reference.product : reference.product.id;
const creditProduct = await stripe.products.retrieve(product);
if (creditProduct.deleted || creditProduct.livemode || creditProduct.name !== "Sextant Credit Pack")
  throw new Error("Expected the existing Sextant test credit product");
if (creditProduct.description !== "100 credits, one-time")
  await stripe.products.update(product, { description: "100 credits, one-time" });
const prices = await stripe.prices.list({ product, active: true, limit: 100 });
const price =
  prices.data.find(
    (item) =>
      item.unit_amount === 900 && item.currency === "usd" && !item.recurring && !item.livemode,
  ) ??
  (await stripe.prices.create(
    {
      product,
      currency: "usd",
      unit_amount: 900,
      metadata: { sextant_scope: "phase-one-staging", productCode: "credit-pack" },
    },
    { idempotencyKey: "sextant-staging-credit-pack-usd-900-v1" },
  ));
saveRootEnv({ STRIPE_CREDIT_PACK_PRICE_ID: price.id });
const url = `${env.STAGING_SAAS_SITE_URL}/api/webhooks/stripe`;
if (!url.startsWith("https://sextant-staging-saas."))
  throw new Error("Only the dedicated staging webhook may be configured");
let endpoint = (await stripe.webhookEndpoints.list({ limit: 100 })).data.find(
  (item) => item.url === url && !item.livemode,
);
if (!endpoint) {
  endpoint = await stripe.webhookEndpoints.create(
    {
      url,
      description: "Sextant isolated staging acceptance (test mode)",
      enabled_events: [
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
        "checkout.session.async_payment_failed",
        "checkout.session.expired",
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
        "invoice.paid",
        "invoice.payment_succeeded",
        "invoice.payment_failed",
        "charge.refunded",
      ],
      metadata: { sextant_scope: "phase-one-staging" },
    },
    { idempotencyKey: "sextant-staging-webhook-v1" },
  );
  if (!endpoint.secret) throw new Error("New endpoint signing secret missing");
  saveRootEnv({ STAGING_STRIPE_WEBHOOK_SECRET: endpoint.secret });
} else if (!env.STAGING_STRIPE_WEBHOOK_SECRET)
  throw new Error("Existing endpoint secret must be restored from local configuration");
saveRootEnv({ STAGING_STRIPE_WEBHOOK_ID: endpoint.id });
if (process.argv.includes("--local")) {
  const result = spawnSync("stripe", ["listen", "--print-secret"], {
    encoding: "utf8",
    env: { ...process.env, STRIPE_API_KEY: env.STRIPE_SECRET_KEY },
    timeout: 30_000,
  });
  const secret = result.stdout?.match(/whsec_[A-Za-z0-9]+/);
  if (!secret) throw new Error("Stripe CLI local signing secret unavailable (output suppressed)");
  saveRootEnv({ STRIPE_WEBHOOK_SECRET: secret[0] });
}
writeJson(resolve(local, "acceptance/environment/stripe-setup.json"), {
  livemode: false,
  creditPack: { id: price.id, unitAmount: 900, currency: "usd" },
  pro: { id: pro.id, unitAmount: 1900, interval: "month" },
  webhook: { id: endpoint.id, url },
});
console.log(
  "Stripe test prices and dedicated webhook verified; configuration saved without printing secrets.",
);
