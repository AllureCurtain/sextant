# Payment modes (Stripe and Creem)

Payment mode is an explicit server deployment choice. `STRIPE_MODE=test` is the
default, including when the variable is absent. Both secret and restricted keys
are supported, provided their prefix matches the selected mode. Invalid modes,
missing/mismatched keys and mixed canonical resources fail closed. Public config
reports Stripe unavailable when its mode/key configuration is invalid.

New-checkout availability also requires the default/selected Stripe provider and
a `whsec_...` endpoint signing secret. Missing/malformed signing configuration or
an unsupported provider marks public payment configuration/products unavailable
and readiness billing `unconfigured`. Direct checkout returns the existing generic
503 before creating an order/customer or contacting Stripe. Provider-double URLs
must be bare loopback HTTP origins in `APP_ENV=test`; client construction and
availability use the same validation. Existing portal and webhook handling do not
depend on the new-checkout guard.

This is a local configuration check, not proof that the secret matches a registered
endpoint, that Stripe credentials work, or that a payment can be fulfilled. Complete
a signed sandbox purchase/replay/refund acceptance for each deployment. Dependency
readiness can remain `ready: true` while optional billing is unconfigured.

`STRIPE_MODE=live` additionally requires `APP_ENV=production`, an HTTPS public
origin and no `STRIPE_API_BASE_URL`. Local development, staging acceptance and
provider doubles cannot select live mode. Staging/test harnesses explicitly pin
`test`. The webhook signature remains mandatory in both modes; a correctly
signed event with the wrong mode returns 400 before any accounting effects.

## Operator production setup

1. Finish the test-mode purchase, renewal, cancellation, refund, ownership and
   replay checks. Confirm the catalog amounts, currency, credits and intervals.
2. Prepare a dedicated production deployment and database. Do not switch an
   existing test database in place: Stripe customer, price, session and
   subscription identifiers belong to their original mode. Preserve test staging
   for future acceptance. Apply the schema migrations to production.
3. In the owner's Stripe production account, create the matching live catalog
   and production webhook endpoint. Configure the event list documented in
   `development.md`. Use that endpoint's own signing secret, never a test/CLI
   endpoint secret. Confirm the production billing portal configuration.
4. Set production secrets and price IDs in the Worker, plus `STRIPE_MODE=live`,
   `APP_ENV=production` and the exact HTTPS `PUBLIC_SITE_URL`. Omit the provider
   double URL. Keep all secret values outside Git and browser configuration.
5. Review readiness, checkout returns, webhook delivery visibility, integer
   accounting and operational recovery. The owner then separately authorizes a
   real purchase/refund acceptance if desired. Code fixture success does not
   establish real card processing or commercial readiness.

## Rollback

Deploy the last known-good application revision while preserving its production
mode, keys, database and webhook endpoint. Keep handling existing live events
so retries, refunds and renewals can reconcile. Never change a live database to
test mode as a rollback: it will reject production events and cannot use its
live customer references. If payment writes must stop, use the provider's
checkout controls and record/reconcile pending events before resuming. Preserve
financial records and provider event history; do not delete them to clear an
error. Mode mismatches require correcting configuration, then replaying the
original provider event after the matching endpoint is restored.

## Verification boundary

Unit tests cover explicit mode selection, production-only restrictions, key
prefixes and canonical resource mismatch. Real local HMAC signatures exercise
valid, invalid and mixed-mode webhook envelopes for test and live fixtures.
Worker integration verifies a rejected signed live-mode event leaves no event
marker or credit grant in a test deployment and that a subsequent matching event
settles once. These fixtures initiate no live API requests or charges.

On 2026-11-26, 312 unit tests and both complete Worker integration suites passed
(93 passed / 8 environment-specific skips per adapter). Format, lint, typecheck
and SaaS build passed; lint retains two unrelated pre-existing warnings.

## Creem Merchant-of-Record modes

When `PAYMENT_PROVIDER=creem`, `CREEM_MODE` follows the same explicit mode
boundary:

- `CREEM_MODE=test` is the default and requires a `creem_test_*` API key
  (`https://test-api.creem.io`).
- `CREEM_MODE=live` requires a `creem_live_*` API key (`https://api.creem.io`),
  `APP_ENV=production`, an HTTPS `PUBLIC_SITE_URL`, and no `CREEM_API_BASE_URL`.
- New-checkout availability requires a non-empty `CREEM_WEBHOOK_SECRET` (at least
  12 non-whitespace characters). `/api/webhooks/creem` verifies HMAC-SHA256
  signatures and rejects foreign-origin metadata.
- `CREEM_API_BASE_URL` is restricted to bare loopback HTTP origins in
  `APP_ENV=test` and is rejected in live/production mode.
- Run `pnpm creem:catalog` to verify configured `CREEM_*_PRODUCT_ID` values
  against the selected Creem environment before testing checkout.

## Alipay OpenAPI V3 and WeChat Pay API V3 modes

When `PAYMENT_PROVIDER=alipay` or `PAYMENT_PROVIDER=wechat`, Sextant routes one-time CNY credit-pack checkouts and webhooks through `paykeel/alipay` and `paykeel/wechat`:

- `ALIPAY_MODE=test` (default) targets the Alipay sandbox gateway (`https://openapi-sandbox.dl.alipaydev.com`); `ALIPAY_MODE=live` targets `https://openapi.alipay.com` and requires `APP_ENV=production`, an HTTPS `PUBLIC_SITE_URL`, and no `ALIPAY_API_BASE_URL`. `ALIPAY_PUBLIC_KEY` accepts `||`-separated RSA2 public keys for zero-downtime key rotation.
- `WECHAT_MODE=test` (default) is intended for local loopback doubles (`WECHAT_API_BASE_URL` in `APP_ENV=test`) or sandbox testing; `WECHAT_MODE=live` requires `APP_ENV=production`, an HTTPS `PUBLIC_SITE_URL`, no `WECHAT_API_BASE_URL`, a 32-byte `WECHAT_API_V3_KEY`, and `WECHAT_PUBLIC_KEY` + `WECHAT_PUBLIC_KEY_ID`.
- Recurring subscriptions and hosted billing portals are disabled automatically by provider capability metadata (`subscription: false`, `customerPortal: false`), while active `currency: "cny"` credit packs remain available and settle atomically through `/api/webhooks/alipay` and `/api/webhooks/wechat`.
