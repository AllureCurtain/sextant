# Commerce configuration

Edit `apps/saas/src/config/commerce.ts`. `defineCommerce` validates safe integer
amounts/credits, stable unique product codes and price variables, known plan IDs,
monthly/yearly subscriptions and one-time credit packs. `free` is the fallback
plan. Plan limits and signup credits drive pricing and server policy. Products
reference a plan by `planId`; multiple monthly/yearly products may share a plan.
Credit packs have no plan/interval and never upgrade resource entitlements.
Subscriptions can grant zero credits; packs require a positive grant.

Prices are cents in the supported two-decimal currencies (USD, EUR, GBP, CAD,
AUD, NZD, CHF, SGD, HKD, CNY). Other currency minor-unit rules require explicit support
before use. Each product declares a unique `STRIPE_*_PRICE_ID` variable. Set its
matching active Stripe price in the Worker; do not put secrets in the public
catalog. Duplicate provider price IDs are rejected. Missing IDs make a product
unavailable. Checkout accepts a product code and server-generated terms only.

The default `pro` code and `STRIPE_PRICE_ID` remain monthly USD 19 / 1,000 credits.
`credit-pack` retains USD 9 / 100 credits and `STRIPE_CREDIT_PACK_PRICE_ID`. The
optional `pro-yearly` uses `STRIPE_PRO_YEARLY_PRICE_ID`, yearly USD 190 / 12,000
credits. Annual credits are granted once per paid annual invoice; there is no
monthly installment grant. Public prices use product codes, with `creditPack`
retained as a compatibility alias.

## Provider selection and concurrent checkout

For backward-compatible single-provider billing, set `PAYMENT_PROVIDER` to
`stripe`, `creem`, `alipay`, or `wechat`. To offer multiple configured
providers at once, set `PAYMENT_PROVIDERS` to a comma-separated priority list,
for example `stripe,alipay,wechat`. The list overrides `PAYMENT_PROVIDER`. Set
it to `none` to disable billing. `GET /api/config` exposes configured providers
and the provider channels available for each product. The pricing page lets the
customer choose a channel. `POST /api/checkout` accepts that choice in its
`provider` field and continues to accept requests without it.

Alipay and WeChat Pay are direct CNY channels for one-time credit packs. Set
each product's optional `cnyAmountCents` to its explicit price in fen when its
catalog price uses another currency. A product with an existing CNY price can
use that price directly. Direct CNY channels do not offer recurring
subscriptions. Alipay can use redirect or QR mode through
`ALIPAY_CHECKOUT_MODE`; WeChat Pay uses QR by default and accepts H5 checkout
through `WECHAT_CHECKOUT_MODE=h5`. QR checkout appears in a page dialog and
checks the existing order status every two seconds until settlement.

## Stripe checkout flags and Creem Merchant of Record

A verified promotion on a single Stripe price grants the full advertised credits
when the customer pays a positive amount. Order history shows the list price.
Each receipt and alert uses the amount actually paid. For a USD 9.00 pack of
100 credits discounted to USD 7.20, a cumulative USD 3.60 refund reverses 50
credits and a full USD 7.20 refund reverses all 100. Initial and recurring
invoices settle separately. Use promotion codes that leave a payable balance.
Free checkouts, added tax or shipping, prorations, account balance adjustments
and split payments are outside this settlement policy. Review unexpected totals
before retrying the provider event.

- **Stripe Checkout options:** Set `STRIPE_ALLOW_PROMOTION_CODES=true` to allow
  Stripe promotion codes in Checkout, and `STRIPE_INVOICE_CREATION=true` to enable
  PDF invoice creation on one-time credit-pack checkouts. Run `pnpm stripe:catalog`
  (or `pnpm stripe:catalog --verify`) to check configured Stripe price variables.
- **Creem Merchant of Record (powered by `@paykeel/provider-creem`):** Map the same catalog
  slots to `CREEM_PRO_PRODUCT_ID`, optional `CREEM_PRO_YEARLY_PRODUCT_ID`, and
  `CREEM_CREDIT_PACK_PRODUCT_ID`. Verify product IDs against the Creem API with
  `pnpm creem:catalog`. Signed webhooks land on `/api/webhooks/creem` (HMAC-SHA256
  with `CREEM_WEBHOOK_SECRET`, supporting comma-separated rotated secrets), deduplicate by event ID, and reconcile
  `refund.created` events against the atomic credit ledger. See
  [Payment modes](PAYMENT-MODES.md) for mode and key-prefix rules.
- **Alipay OpenAPI V3 (`PAYMENT_PROVIDER=alipay`) & WeChat Pay API V3 (`PAYMENT_PROVIDER=wechat`):** Powered by zero-Node-dependency `@paykeel/provider-alipay` and `@paykeel/provider-wechat` WebCrypto adapters. Both gateways process direct CNY (`currency: "cny"`) one-time credit-pack checkouts (`mode: "payment"`) without external catalog product IDs, automatically mark recurring subscription cards unavailable via `ALIPAY_CAPABILITIES` / `WECHATPAY_CAPABILITIES`, verify raw RSA2 / AEAD_AES_256_GCM notifications at `/api/webhooks/alipay` (plain-text `"success"`) and `/api/webhooks/wechat` (`{ "code": "SUCCESS", "message": "OK" }`), and reconcile full or partial refunds against the credit ledger.

## Alternate business

`tests/fixtures/commerce.ts` provides Starter/Studio, monthly and yearly EUR
subscriptions without credit grants, and two sizes of credit pack. Copy its
configuration object into the exported `commerce` in the public configuration
file; preserve the local schema import. No handler, menu component or billing
adapter changes are needed. Configure those price variables in the Worker and
repeat the controlled provider acceptance before production use.

## Existing purchases and retired products

Apply D1 `0012_catalog-snapshots` / PostgreSQL `0009_catalog-snapshots` before the
new code. Migrations backfill historical subscription orders with `plan_id=pro`
and `interval=month`, preserving all money and credit fields. New orders snapshot
plan, interval, provider price, name, currency, amount and grant. Checkout retries,
renewals and refunds use those terms even after catalog edits. The legacy product
table no longer authorizes new sales or supplies mutable settlement policy.

Set a product's `active` to false to stop new sales; do not reuse its code for a
different business meaning. Keep plan entries while any subscriber still needs
their entitlements. Removing a plan makes its unknown identity fall back to Free.
Existing known-price subscriptions continue settling from their order snapshots
even after a product is retired. Unknown or changed price IDs/intervals fail
closed. Portal plan switching/proration is deliberately unsupported; cancel and
start a new subscription, or implement an explicit audited migration first.
One unresolved subscription checkout per account remains enforced across plans.

## Credit lots, expiration, and redemption codes (#283)

Credits are tracked as individual grant lots alongside the immutable credit
ledger and entitlement balance/debt summary (`GET /api/credits/lots`).

- **FIFO consumption order:** Debits allocate across active lots in strict
  deterministic order: earliest non-null `expires_at` first, then earliest
  `created_at`, then lexicographical `id`, with perpetual lots (`expires_at IS
NULL`) consumed last.
- **Expiration materialization:** Lots past `expires_at` are materialized lazily
  on balance/lot reads and before debits, moving remaining credits into
  `expired_amount` and appending corresponding expiration ledger entries so the
  cached `credits` balance always matches the sum of unexpired lot remainders.
- **Non-resurrecting AI task release:** When a failed or timed-out AI task
  releases reserved credits, credits return only to allocations whose originating
  lot is still unexpired at settlement time. Allocations drawn from lots that
  have since expired are not resurrected.
- **Payment-origin refund clawback and debt invariants:** Refund and chargeback
  reversals claw back remaining credits from lots originating from the refunded
  payment first, then spill into other active lots or increment `credit_debt`
  when the user has already spent the refunded credits. Subsequent positive
  grants settle outstanding `credit_debt` before creating spendable lot
  remainder.
- **Bounded credit redemption codes:** Administrators can mint bounded
  promotional or support redemption codes (`POST /api/admin/redemption-codes`)
  with per-code credit amount, total claim cap, per-user claim cap, optional
  code expiration, and optional granted-lot TTL. Only the normalized SHA-256
  digest is stored; raw codes are returned once at creation and excluded from
  databases, audit logs, receipts, and application logs. Account holders redeem
  codes via `POST /api/credits/redeem` with a UUID `Idempotency-Key` (replaying
  the same key returns `200` with the original receipt rather than double
  granting) and inspect their non-secret receipt history via
  `GET /api/credits/redemptions`. Invalid, expired, exhausted, or revoked codes
  return a single generic `400` error to prevent code enumeration.
