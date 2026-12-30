/**
 * Typed access to the Worker environment (bindings + secrets).
 *
 * In TanStack Start server functions and the Hono API, Cloudflare bindings are
 * reached via `import { env } from "cloudflare:workers"`. This module types that
 * import once so the rest of the server code gets autocompletion and a single
 * place to document each variable.
 */

import { env } from "cloudflare:workers";

declare const __SEXTANT_REVISION__: string;

export interface Env {
  APP_ENV?: string;
  APP_REVISION?: string;
  NO_INDEX?: string;
  /** Dedicated monitoring credential; never shared with browser clients. */
  OPS_TOKEN?: string;
  EMAIL_FROM?: string;
  /** Resend on staging may send only to this designated acceptance inbox. */
  EMAIL_TEST_RECIPIENT?: string;
  /** D1 database binding (configured in wrangler.jsonc). */
  DB?: D1Database;
  DATABASE_PROVIDER?: "d1" | "postgres";
  /** Local development only. Hosted PostgreSQL uses Hyperdrive. */
  DATABASE_URL?: string;
  HYPERDRIVE?: Hyperdrive;
  /** R2 bucket for user file storage. */
  BUCKET: R2Bucket;
  JOBS?: Queue<{ version: 1; id: string; kind?: "generation" | "newsletter" | "payment-alert" }>;

  /** Required on hosted deployments; approximate per-location abuse controls. */
  RATE_LIMIT_10?: RateLimit;
  RATE_LIMIT_20?: RateLimit;
  RATE_LIMIT_30?: RateLimit;
  RATE_LIMIT_120?: RateLimit;

  FILE_MAX_BYTES?: string;
  FILE_ALLOWED_EXTENSIONS?: string;
  FILE_QUOTA_BYTES?: string;
  FILE_QUOTA_COUNT?: string;
  /** Cloudflare Workers AI binding (optional — see wrangler.jsonc). */
  AI?: Ai;
  /** Explicit gateway opt-in for Web Search; provider credentials live on the gateway. */
  AI_SEARCH_GATEWAY_ID?: string;
  AI_SEARCH_BYOK_ALIAS?: string;
  /** Loopback-only deterministic inference fixture; never configure on hosted Workers. */
  AI_TEST_BASE_URL?: string;
  /** Workers KV namespace for cache/demo endpoints (optional — see wrangler.jsonc). */
  KV?: KVNamespace;
  /** Analytics Engine dataset for server-side event tracking (optional — see wrangler.jsonc). */
  ANALYTICS_ENGINE?: AnalyticsEngineDataset;

  // Secrets / vars — see .dev.vars.example
  BETTER_AUTH_SECRET: string;
  AUTH_CREDENTIALS_ENABLED?: string;
  AUTH_GOOGLE_ENABLED?: string;
  AUTH_GITHUB_ENABLED?: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  /** Local OIDC double; rejected outside a loopback APP_ENV=test deployment. */
  GOOGLE_OAUTH_TEST_BASE_URL?: string;
  /** GitHub OAuth app credentials (optional — enables "Continue with GitHub"). */
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  /** Set to "true" to require email verification before sign-in (default off). */
  REQUIRE_EMAIL_VERIFICATION?: string;
  /** Defaults to test; live additionally requires APP_ENV=production and HTTPS. */
  STRIPE_MODE?: string;
  STRIPE_SECRET_KEY: string;
  /** Loopback-only Stripe double; rejected unless APP_ENV=test. */
  STRIPE_API_BASE_URL?: string;
  STRIPE_WEBHOOK_SECRET: string;
  STRIPE_PRICE_ID: string;
  STRIPE_PRO_YEARLY_PRICE_ID?: string;
  /** One-time price id for the credit pack (must be a non-recurring price). */
  STRIPE_CREDIT_PACK_PRICE_ID?: string;
  /** Set to "true" to display promotion / discount code input on hosted Checkout. */
  STRIPE_ALLOW_PROMOTION_CODES?: string;
  /** Set to "true" to automatically generate Stripe PDF invoices on one-time payments. */
  STRIPE_INVOICE_CREATION?: string;

  /** Creem Merchant-of-Record (MoR) payment configuration when PAYMENT_PROVIDER=creem. */
  CREEM_MODE?: string;
  CREEM_API_KEY?: string;
  CREEM_WEBHOOK_SECRET?: string;
  CREEM_PRO_PRODUCT_ID?: string;
  CREEM_PRO_YEARLY_PRODUCT_ID?: string;
  CREEM_CREDIT_PACK_PRODUCT_ID?: string;
  /** Loopback-only Creem double; rejected unless APP_ENV=test. */
  CREEM_API_BASE_URL?: string;

  /** Alipay OpenAPI V3 direct payment configuration when PAYMENT_PROVIDER=alipay (CNY one-time packs). */
  ALIPAY_MODE?: string;
  ALIPAY_APP_ID?: string;
  ALIPAY_PRIVATE_KEY?: string;
  ALIPAY_PUBLIC_KEY?: string;
  ALIPAY_SELLER_ID?: string;
  ALIPAY_CHECKOUT_MODE?: string;
  ALIPAY_REDIRECT_TARGET?: string;
  /** Loopback-only Alipay double; rejected unless APP_ENV=test. */
  ALIPAY_API_BASE_URL?: string;

  /** WeChat Pay API V3 direct payment configuration when PAYMENT_PROVIDER=wechat (CNY one-time packs). */
  WECHAT_MODE?: string;
  WECHAT_APP_ID?: string;
  WECHAT_MCH_ID?: string;
  WECHAT_MCH_SERIAL_NO?: string;
  WECHAT_PRIVATE_KEY?: string;
  WECHAT_API_V3_KEY?: string;
  WECHAT_PUBLIC_KEY?: string;
  WECHAT_PUBLIC_KEY_ID?: string;
  WECHAT_CHECKOUT_MODE?: string;
  /** Loopback-only WeChat Pay double; rejected unless APP_ENV=test. */
  WECHAT_API_BASE_URL?: string;

  RESEND_API_KEY: string;
  PUBLIC_SITE_URL: string;

  /** Active payment provider for the payments abstraction ("stripe" default, "creem", "alipay", or "wechat"). */
  PAYMENT_PROVIDER?: string;
  /** Optional comma-separated list of concurrent payment providers (e.g. "stripe,alipay,wechat"). Overrides PAYMENT_PROVIDER when non-empty. */
  PAYMENT_PROVIDERS?: string;

  /** Operator payment alerts are disabled unless a provider is explicitly selected. */
  PAYMENT_ALERT_PROVIDER?: string;
  DISCORD_WEBHOOK_URL?: string;
  FEISHU_WEBHOOK_URL?: string;
  FEISHU_WEBHOOK_SECRET?: string;
  /** Loopback-only provider double, never use in hosted deployments. */
  PAYMENT_ALERT_TEST_BASE_URL?: string;

  /** Newsletter desired-state sync: local (default), resend or beehiiv. */
  NEWSLETTER_PROVIDER?: string;
  /** Dedicated newsletter Resend account key, separate from transactional mail. */
  NEWSLETTER_RESEND_API_KEY?: string;
  BEEHIIV_API_KEY?: string;
  BEEHIIV_PUBLICATION_ID?: string;
  /** Loopback-only provider double; rejected outside APP_ENV=test. */
  NEWSLETTER_TEST_BASE_URL?: string;
  /** Analytics provider for the server-side abstraction (default "cloudflare"). */
  ANALYTICS_PROVIDER?: string;
  POSTHOG_ENABLED?: string;
  POSTHOG_PROJECT_TOKEN?: string;
  POSTHOG_HOST?: string;
  POSTHOG_CONTENT_ORIGIN?: string;
  /** Loopback-only controlled receiver, accepted only in APP_ENV=test. */
  POSTHOG_TEST_BASE_URL?: string;

  /** Crisp Chat website id (optional — when set, the widget is injected). */
  CHAT_PROVIDER?: string;
  CHATWOOT_BASE_URL?: string;
  CHATWOOT_WEBSITE_TOKEN?: string;
  CHAT_POSITION?: string;
  CHAT_INCLUDE_PATHS?: string;
  CHAT_EXCLUDE_PATHS?: string;
  CRISP_WEBSITE_ID?: string;

  /**
   * Active transactional email provider: "resend" (default) uses
   * RESEND_API_KEY via @sextant/email; "cloudflare" sends through the
   * SEND_EMAIL binding below.
   */
  EMAIL_PROVIDER?: string;
  /**
   * Cloudflare Email Service `send_email` binding (optional — configure in
   * wrangler.jsonc). Required when EMAIL_PROVIDER=cloudflare; when absent,
   * delivery fails and remains visible in the durable job lifecycle.
   */
  SEND_EMAIL?: SendEmail;
}

/**
 * The Worker env, typed. Secrets absent in local dev surface as `undefined`
 * until `.dev.vars` is filled in.
 */
export function getEnv(): Env {
  return env as unknown as Env;
}

/** Explicit test/staging revisions take precedence over the build's Git revision. */
export function getRevision(): string {
  return (
    getEnv().APP_REVISION ??
    (typeof __SEXTANT_REVISION__ === "string" ? __SEXTANT_REVISION__ : "development")
  );
}
