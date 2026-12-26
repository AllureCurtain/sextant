import { createFileRoute } from "@tanstack/react-router";
import { Code, DocsPageIntro, SectionHeading } from "./index";

export const Route = createFileRoute("/docs/billing")({
  component: DocsBilling,
});

function DocsBilling() {
  return (
    <div className="min-w-0 max-w-3xl">
      <DocsPageIntro
        kicker="Documentation"
        title="Billing"
        blurb="Stripe Checkout (promo codes & tax invoices), Paykeel adapters (Creem MoR, Alipay V3, WeChat Pay V3), FIFO expiring credit lots, and bounded SXT-* redemption codes."
      />

      <section className="mt-14">
        <SectionHeading id="stripe-setup">Option A: Stripe setup (default)</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Payments default to <code className="font-mono text-xs">PAYMENT_PROVIDER=stripe</code> in
          test mode. Production requires <code className="font-mono text-xs">STRIPE_MODE=live</code>
          , <code className="font-mono text-xs">APP_ENV=production</code>, HTTPS, and matching live
          keys. Keep test and production databases separate.
        </p>
        <div className="mt-5 space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              1. Create test keys &amp; catalog prices
            </p>
            <p className="text-sm leading-relaxed text-ink-2">
              In the{" "}
              <a
                href="https://dashboard.stripe.com/test/apikeys"
                className="font-medium text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
              >
                Stripe dashboard → Developers → API keys
              </a>
              , copy the <em>Secret key</em> (<code className="font-mono text-xs">sk_test_...</code>
              ) into <code className="font-mono text-xs">STRIPE_SECRET_KEY</code>, then run{" "}
              <code className="font-mono text-xs">pnpm stripe:catalog</code> or create recurring and
              one-time prices manually (<code className="font-mono text-xs">STRIPE_PRICE_ID</code>,{" "}
              <code className="font-mono text-xs">STRIPE_PRO_YEARLY_PRICE_ID</code>,{" "}
              <code className="font-mono text-xs">STRIPE_CREDIT_PACK_PRICE_ID</code>).
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              2. Optional promotion codes &amp; one-time tax invoices
            </p>
            <Code>{`# apps/saas/.dev.vars
STRIPE_ALLOW_PROMOTION_CODES=true   # Enables promo/coupon input on Stripe Checkout
STRIPE_INVOICE_CREATION=true        # Generates formal PDF tax invoices on one-time credit packs`}</Code>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              3. Webhook secret
            </p>
            <Code>{`stripe listen --forward-to localhost:3000/api/webhooks/stripe
# > Ready! Your webhook signing secret is whsec_...
# put whsec_... in apps/saas/.dev.vars as STRIPE_WEBHOOK_SECRET`}</Code>
          </div>
        </div>
      </section>

      <section className="mt-14">
        <SectionHeading id="creem-setup">Option B: Creem Merchant-of-Record setup</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          When you want a Merchant of Record to handle global VAT, sales tax, and compliance out of
          the box, set <code className="font-mono text-xs">PAYMENT_PROVIDER=creem</code> (or pass{" "}
          <code className="font-mono text-xs">--payment creem</code> during{" "}
          <code className="font-mono text-xs">pnpm project:create</code>).
        </p>
        <div className="mt-4">
          <Code>{`# apps/saas/.dev.vars
PAYMENT_PROVIDER=creem
CREEM_MODE=test
CREEM_API_KEY=creem_test_...
CREEM_WEBHOOK_SECRET=whsec_creem_...
CREEM_PRO_PRODUCT_ID=prod_pro_monthly
CREEM_PRO_YEARLY_PRODUCT_ID=prod_pro_yearly
CREEM_CREDIT_PACK_PRODUCT_ID=prod_credits_100

# Validate your Creem API key and product IDs locally:
pnpm creem:catalog`}</Code>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Point your Creem webhook endpoint at{" "}
          <code className="font-mono text-xs">https://your-worker/api/webhooks/creem</code>. Sextant
          verifies <code className="font-mono text-xs">creem-signature</code> using constant-time
          Web Crypto HMAC-SHA256 over the raw request body and reconciles{" "}
          <code className="font-mono text-xs">checkout.completed</code>,{" "}
          <code className="font-mono text-xs">subscription.paid</code>,{" "}
          <code className="font-mono text-xs">subscription.*</code>, and{" "}
          <code className="font-mono text-xs">refund.created</code> events into the exact same
          integer credit ledger and refund-debt triggers as Stripe.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading id="domestic-setup">
          Option C: Alipay V3 &amp; WeChat Pay V3 (Paykeel)
        </SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          For direct CNY one-time credit packs, set{" "}
          <code className="font-mono text-xs">PAYMENT_PROVIDER=alipay</code> or{" "}
          <code className="font-mono text-xs">PAYMENT_PROVIDER=wechat</code> (or pass{" "}
          <code className="font-mono text-xs">--payment alipay|wechat</code> when scaffolding).
          Because these direct gateways target one-time purchases, recurring subscriptions and the
          hosted billing portal are disabled automatically.
        </p>
        <div className="mt-4">
          <Code>{`# Choose one provider in apps/saas/.dev.vars
# Alipay OpenAPI V3 (RSA2)
PAYMENT_PROVIDER=alipay
ALIPAY_MODE=test
ALIPAY_APP_ID=...
ALIPAY_PRIVATE_KEY=...
ALIPAY_PUBLIC_KEY=...

# WeChat Pay API V3 (RSA + AEAD_AES_256_GCM)
PAYMENT_PROVIDER=wechat
WECHAT_MODE=test
WECHAT_APP_ID=...
WECHAT_MCH_ID=...
WECHAT_MCH_SERIAL_NO=...
WECHAT_PRIVATE_KEY=...
WECHAT_API_V3_KEY=...  # 32 bytes
WECHAT_PUBLIC_KEY=...
WECHAT_PUBLIC_KEY_ID=...`}</Code>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Configure your gateway notifications to POST to{" "}
          <code className="font-mono text-xs">/api/webhooks/alipay</code> or{" "}
          <code className="font-mono text-xs">/api/webhooks/wechat</code>. Paykeel verifies every
          signed callback (including rotated keys and WeChat AEAD payloads) before reconciling the
          settlement into the shared credit ledger.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading id="webhook-to-entitlement">
          Orders, settled payments and credit ledger
        </SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Checkout accepts a server-owned product code and a UUID Idempotency-Key header. The order
          stores its owner, product snapshot, and provider checkout session. The dashboard polls the
          current order until the signed payment webhook arrives.
        </p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-2">
          <li>
            One-time credit packs grant 100 credits only after settlement is confirmed by the
            provider. Credits are tracked in FIFO expiring credit lots so usage always draws from
            the earliest-expiring active lot first.
          </li>
          <li>
            The first paid Pro cycle and each paid renewal grant 1,000 credits. Unpaid subscription
            state changes never grant subscription credits.
          </li>
          <li>
            Admins can also mint bounded <code className="font-mono text-xs">SXT-*</code> redemption
            codes (stored only as normalized SHA-256 digests with per-code claim caps and lot TTLs)
            that users redeem directly into credit lots.
          </li>
          <li>
            Signatures are checked against the raw body. Event IDs, payment IDs, and invoice/order
            IDs provide separate deduplication boundaries so duplicate webhook deliveries are
            no-ops.
          </li>
          <li>
            Partial refunds reverse the cumulative proportional credit grant, rounded down. A full
            refund reverses all credits from that payment; spent credits become recorded debt repaid
            by future grants first.
          </li>
        </ol>
      </section>

      <section className="mt-14">
        <SectionHeading id="payment-provider">Payment provider registry</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          <code className="font-mono text-xs">src/server/payments/index.ts</code> registers all four
          production adapters behind the shared{" "}
          <code className="font-mono text-xs">PaymentProvider</code> contract:
        </p>
        <div className="mt-4">
          <Code>{`// src/server/payments/index.ts
const providers: Record<string, PaymentProvider> = {
  stripe: stripeProvider,
  creem: creemProvider,
  alipay: alipayProvider,
  wechat: wechatProvider,
};`}</Code>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Run <code className="font-mono text-xs">pnpm doctor</code> anytime to verify that your{" "}
          <code className="font-mono text-xs">PAYMENT_PROVIDER</code>, API key prefix, mode flag,
          webhook secret, and product/price catalog IDs match before testing or deploying.
        </p>
      </section>
    </div>
  );
}
