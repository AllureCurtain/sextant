import type { Env } from "../env";

type StripeEnvironment = Pick<
  Env,
  | "STRIPE_MODE"
  | "STRIPE_SECRET_KEY"
  | "STRIPE_API_BASE_URL"
  | "APP_ENV"
  | "PUBLIC_SITE_URL"
  | "PAYMENT_PROVIDER"
>;

/** Live billing requires an explicit production configuration; credentials never select it. */
export function stripeMode(env: StripeEnvironment): "test" | "live" {
  const mode = env.STRIPE_MODE ?? "test";
  if (mode !== "test" && mode !== "live") throw new Error("Invalid Stripe mode");
  if (!new RegExp(`^(sk|rk)_${mode}_.+$`).test(env.STRIPE_SECRET_KEY ?? ""))
    throw new Error("Stripe key does not match the configured mode");
  if (mode === "live") {
    let origin: URL;
    try {
      origin = new URL(env.PUBLIC_SITE_URL);
    } catch {
      throw new Error("Invalid live payment origin");
    }
    if (
      env.APP_ENV !== "production" ||
      env.STRIPE_API_BASE_URL ||
      origin.protocol !== "https:" ||
      ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
    )
      throw new Error(
        "Live Stripe mode requires a production HTTPS deployment without a provider double",
      );
  }
  return mode;
}

export function stripeConfigured(env: StripeEnvironment): boolean {
  if (env.PAYMENT_PROVIDER === "none") return false;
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
