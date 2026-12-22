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

type AlipayEnvironment = Pick<
  Env,
  | "ALIPAY_MODE"
  | "ALIPAY_APP_ID"
  | "ALIPAY_PRIVATE_KEY"
  | "ALIPAY_PUBLIC_KEY"
  | "ALIPAY_SELLER_ID"
  | "ALIPAY_CHECKOUT_MODE"
  | "ALIPAY_REDIRECT_TARGET"
  | "ALIPAY_API_BASE_URL"
  | "APP_ENV"
  | "PUBLIC_SITE_URL"
  | "PAYMENT_PROVIDER"
>;

type WechatEnvironment = Pick<
  Env,
  | "WECHAT_MODE"
  | "WECHAT_APP_ID"
  | "WECHAT_MCH_ID"
  | "WECHAT_MCH_SERIAL_NO"
  | "WECHAT_PRIVATE_KEY"
  | "WECHAT_API_V3_KEY"
  | "WECHAT_PUBLIC_KEY"
  | "WECHAT_PUBLIC_KEY_ID"
  | "WECHAT_CHECKOUT_MODE"
  | "WECHAT_API_BASE_URL"
  | "APP_ENV"
  | "PUBLIC_SITE_URL"
  | "PAYMENT_PROVIDER"
>;

export type BillingEnvironment = StripeEnvironment &
  CreemEnvironment &
  AlipayEnvironment &
  WechatEnvironment;

export function splitRotatedSecrets(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** Split rotated PEM or bare-Base64 RSA keys separated by `||` without breaking multi-line PEM blocks. */
export function splitRotatedPemKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split("||")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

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
  if (env.PAYMENT_PROVIDER !== "creem") return false;
  const secrets = splitRotatedSecrets(env.CREEM_WEBHOOK_SECRET);
  if (secrets.length === 0 || !secrets.every((secret) => /^\S{12,}$/.test(secret))) return false;
  try {
    creemMode(env);
    return true;
  } catch {
    return false;
  }
}

/** Alipay OpenAPI V3 mode validation (`test` uses Alipay sandbox gateway; `live` uses production gateway). */
export function alipayMode(env: AlipayEnvironment): "test" | "live" {
  const mode = env.ALIPAY_MODE ?? "test";
  if (mode !== "test" && mode !== "live") throw new Error("Invalid Alipay mode");
  if (!/^\S{8,64}$/.test(env.ALIPAY_APP_ID ?? ""))
    throw new Error("Alipay app ID is missing or malformed");
  if (!(env.ALIPAY_PRIVATE_KEY ?? "").trim()) throw new Error("Alipay private key is required");
  if (
    env.ALIPAY_CHECKOUT_MODE &&
    env.ALIPAY_CHECKOUT_MODE !== "redirect" &&
    env.ALIPAY_CHECKOUT_MODE !== "qrcode"
  )
    throw new Error("Invalid Alipay checkout mode");
  if (
    env.ALIPAY_REDIRECT_TARGET &&
    env.ALIPAY_REDIRECT_TARGET !== "page" &&
    env.ALIPAY_REDIRECT_TARGET !== "wap"
  )
    throw new Error("Invalid Alipay redirect target");
  validateLoopbackOverride(env.ALIPAY_API_BASE_URL, env.APP_ENV);
  if (mode === "live") {
    validateLiveOrigin(env.PUBLIC_SITE_URL, env.APP_ENV, env.ALIPAY_API_BASE_URL, "Alipay");
  }
  return mode;
}

export function alipayConfigured(env: AlipayEnvironment): boolean {
  if (env.PAYMENT_PROVIDER !== "alipay") return false;
  const publicKeys = splitRotatedPemKeys(env.ALIPAY_PUBLIC_KEY);
  if (publicKeys.length === 0 || publicKeys.some((key) => key.length < 32)) return false;
  try {
    alipayMode(env);
    return true;
  } catch {
    return false;
  }
}

/** WeChat Pay API V3 mode validation (`test` requires loopback double in `APP_ENV=test`; `live` uses production gateway). */
export function wechatMode(env: WechatEnvironment): "test" | "live" {
  const mode = env.WECHAT_MODE ?? "test";
  if (mode !== "test" && mode !== "live") throw new Error("Invalid WeChat Pay mode");
  if (!/^\S{6,64}$/.test(env.WECHAT_APP_ID ?? ""))
    throw new Error("WeChat Pay app ID is missing or malformed");
  if (!/^\S{6,64}$/.test(env.WECHAT_MCH_ID ?? ""))
    throw new Error("WeChat Pay merchant ID is missing or malformed");
  if (!/^[A-Fa-f0-9]{8,64}$/.test(env.WECHAT_MCH_SERIAL_NO ?? ""))
    throw new Error("WeChat Pay merchant certificate serial number is missing or malformed");
  if (!(env.WECHAT_PRIVATE_KEY ?? "").trim())
    throw new Error("WeChat Pay merchant private key is required");
  if (
    env.WECHAT_CHECKOUT_MODE &&
    env.WECHAT_CHECKOUT_MODE !== "qrcode" &&
    env.WECHAT_CHECKOUT_MODE !== "h5"
  )
    throw new Error("Invalid WeChat Pay checkout mode");
  validateLoopbackOverride(env.WECHAT_API_BASE_URL, env.APP_ENV);
  if (mode === "live") {
    validateLiveOrigin(env.PUBLIC_SITE_URL, env.APP_ENV, env.WECHAT_API_BASE_URL, "WeChat Pay");
  }
  return mode;
}

export function wechatConfigured(env: WechatEnvironment): boolean {
  if (env.PAYMENT_PROVIDER !== "wechat") return false;
  const apiV3Key = env.WECHAT_API_V3_KEY ?? "";
  if (new TextEncoder().encode(apiV3Key).byteLength !== 32 || /\s/.test(apiV3Key)) return false;
  if (!(env.WECHAT_PUBLIC_KEY ?? "").trim() || !/^\S{4,128}$/.test(env.WECHAT_PUBLIC_KEY_ID ?? ""))
    return false;
  try {
    wechatMode(env);
    return true;
  } catch {
    return false;
  }
}

/** Provider-agnostic billing readiness check covering Stripe, Creem MoR, Alipay V3, and WeChat Pay V3. */
export function billingConfigured(env: BillingEnvironment): boolean {
  const active = env.PAYMENT_PROVIDER || "stripe";
  if (active === "stripe") return stripeConfigured(env);
  if (active === "creem") return creemConfigured(env);
  if (active === "alipay") return alipayConfigured(env);
  if (active === "wechat") return wechatConfigured(env);
  return false;
}

export function billingMode(env: BillingEnvironment): "test" | "live" | null {
  const active = env.PAYMENT_PROVIDER || "stripe";
  if (active === "stripe" && stripeConfigured(env)) return stripeMode(env);
  if (active === "creem" && creemConfigured(env)) return creemMode(env);
  if (active === "alipay" && alipayConfigured(env)) return alipayMode(env);
  if (active === "wechat" && wechatConfigured(env)) return wechatMode(env);
  return null;
}
