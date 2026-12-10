import type { Env } from "../env";

type StripeEnvironment = Pick<
  Env,
  "STRIPE_MODE" | "STRIPE_API_BASE_URL" | "APP_ENV" | "PUBLIC_SITE_URL" | "PAYMENT_PROVIDER"
> & { STRIPE_SECRET_KEY?: string; STRIPE_WEBHOOK_SECRET?: string };

type CreemEnvironment = Pick<
  Env,
  | "CREEM_MODE"
  | "CREEM_API_KEY"
  | "CREEM_WEBHOOK_SECRET"
  | "CREEM_API_BASE_URL"
  | "APP_ENV"
  | "PUBLIC_SITE_URL"
  | "PAYMENT_PROVIDER"
>;

export type BillingEnvironment = StripeEnvironment & CreemEnvironment;

function validateLoopbackOverride(baseUrl: string | undefined, appEnv: string | undefined) {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (
    appEnv !== "test" ||
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.protocol !== "http:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("Provider test endpoint is restricted to loopback in test mode");
}

function validateLiveOrigin(
  publicSiteUrl: string,
  appEnv: string | undefined,
  baseUrl: string | undefined,
  providerLabel: string,
) {
  let origin: URL;
  try {
    origin = new URL(publicSiteUrl);
  } catch {
    throw new Error("Invalid live payment origin");
  }
  if (
    appEnv !== "production" ||
    baseUrl ||
    origin.protocol !== "https:" ||
    ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
  )
    throw new Error(
      `Live ${providerLabel} mode requires a production HTTPS deployment without a provider double`,
    );
}

/** Live billing requires an explicit production configuration; credentials never select it. */
export function stripeMode(env: StripeEnvironment): "test" | "live" {
  const mode = env.STRIPE_MODE ?? "test";
  if (mode !== "test" && mode !== "live") throw new Error("Invalid Stripe mode");
  if (!new RegExp(`^(sk|rk)_${mode}_.+$`).test(env.STRIPE_SECRET_KEY ?? ""))
    throw new Error("Stripe key does not match the configured mode");
  validateLoopbackOverride(env.STRIPE_API_BASE_URL, env.APP_ENV);
  if (mode === "live") {
    validateLiveOrigin(env.PUBLIC_SITE_URL, env.APP_ENV, env.STRIPE_API_BASE_URL, "Stripe");
  }
  return mode;
}

export function stripeConfigured(env: StripeEnvironment): boolean {
  if (
    (env.PAYMENT_PROVIDER || "stripe") !== "stripe" ||
    !/^whsec_\S+$/.test(env.STRIPE_WEBHOOK_SECRET ?? "")
  )
    return false;
  try {
    stripeMode(env);
    return true;
  } catch {
    return false;
  }
}

export function assertStripeMode(item: { livemode: boolean }, env: StripeEnvironment) {
  if (item.livemode !== (stripeMode(env) === "live"))
    throw new Error("Stripe object does not match the configured mode");
}

/** Creem Merchant-of-Record mode validation (`creem_test_*` vs `creem_live_*`). */
export function creemMode(env: CreemEnvironment): "test" | "live" {
  const mode = env.CREEM_MODE ?? "test";
  if (mode !== "test" && mode !== "live") throw new Error("Invalid Creem mode");
  if (!new RegExp(`^creem_${mode}_\\S+$`).test(env.CREEM_API_KEY ?? ""))
    throw new Error("Creem API key does not match the configured mode");
  validateLoopbackOverride(env.CREEM_API_BASE_URL, env.APP_ENV);
  if (mode === "live") {
    validateLiveOrigin(env.PUBLIC_SITE_URL, env.APP_ENV, env.CREEM_API_BASE_URL, "Creem");
  }
  return mode;
}

export function creemConfigured(env: CreemEnvironment): boolean {
  if (env.PAYMENT_PROVIDER !== "creem" || !/^\S{12,}$/.test(env.CREEM_WEBHOOK_SECRET ?? ""))
    return false;
  try {
    creemMode(env);
    return true;
  } catch {
    return false;
  }
}

/** Provider-agnostic billing readiness check covering Stripe (default) and Creem (MoR). */
export function billingConfigured(env: BillingEnvironment): boolean {
  const active = env.PAYMENT_PROVIDER || "stripe";
  if (active === "stripe") return stripeConfigured(env);
  if (active === "creem") return creemConfigured(env);
  return false;
}

export function billingMode(env: BillingEnvironment): "test" | "live" | null {
  const active = env.PAYMENT_PROVIDER || "stripe";
  if (active === "stripe" && stripeConfigured(env)) return stripeMode(env);
  if (active === "creem" && creemConfigured(env)) return creemMode(env);
  return null;
}
