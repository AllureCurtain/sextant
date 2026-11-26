import { createFileRoute } from "@tanstack/react-router";
import { Code, DocsPageIntro, SectionHeading } from "./index";

export const Route = createFileRoute("/docs/billing")({
  component: DocsBilling,
});

function DocsBilling() {
  return (
    <div className="min-w-0 max-w-2xl">
      <DocsPageIntro
        kicker="Docs"
        title="Billing"
        blurb="Stripe checkout, the payment-provider abstraction, and how webhook events become entitlements."
      />

      <section className="mt-14">
        <SectionHeading id="stripe-setup">Stripe setup</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Payments default to test mode. Production requires STRIPE_MODE=live, APP_ENV=production,
          HTTPS and matching live keys. Keep test and production databases separate. While
          developing, use test keys and never charge a real card.
        </p>
        <div className="mt-5 space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              1. Create test keys
            </p>
            <p className="text-sm leading-relaxed text-ink-2">
              In the{" "}
              <a
                href="https://dashboard.stripe.com/test/apikeys"
                className="font-medium text-accent-700 transition-colors hover:text-accent-800"
              >
                Stripe dashboard → Developers → API keys
              </a>
              , copy the <em>Secret key</em> (starts with{" "}
              <code className="font-mono text-xs">sk_test_</code>) into{" "}
              <code className="font-mono text-xs">STRIPE_SECRET_KEY</code>.
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              2. Create the price
            </p>
            <p className="text-sm leading-relaxed text-ink-2">
              Under <em>Products</em>, create a product with a recurring price. Copy the price id (
              <code className="font-mono text-xs">price_...</code>) into{" "}
              <code className="font-mono text-xs">STRIPE_PRICE_ID</code>. The checkout flow in{" "}
              <code className="font-mono text-xs">src/server/payments/stripe.ts</code> builds a
              subscription checkout session with this price.
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              3. Webhook secret
            </p>
            <p className="mb-2 text-sm leading-relaxed text-ink-2">
              For local dev, the Stripe CLI prints a signing secret when you start forwarding:
            </p>
            <Code>{`stripe listen --forward-to localhost:3000/api/webhooks/stripe
# > Ready! Your webhook signing secret is whsec_...
# put whsec_... in .dev.vars as STRIPE_WEBHOOK_SECRET`}</Code>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">
              In production, create a webhook endpoint in the Stripe dashboard pointing at{" "}
              <code className="font-mono text-xs">https://your-worker/api/webhooks/stripe</code> and
              use its signing secret instead.
            </p>
          </div>
        </div>
      </section>

      <section className="mt-14">
        <SectionHeading id="webhook-to-entitlement">
          Orders, settled payments and credit ledger
        </SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Checkout accepts a server-owned product code and a UUID Idempotency-Key header. The order
          stores its owner, product snapshot and Checkout Session. The dashboard polls the current
          user’s current order until the signed payment notification arrives.
        </p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-2">
          <li>
            One-time credit packs grant 100 credits only after the payment intent is settled for USD
            9.
          </li>
          <li>
            The first paid Pro invoice and each paid renewal grant 1,000 credits for USD 19.
            Checkout completion and subscription state events never grant subscription credits.
          </li>
          <li>
            Signatures are checked against the original body. Current Stripe resources establish
            ownership, price and settlement. Event ids, payment intents and invoice ids provide
            separate deduplication boundaries.
          </li>
          <li>
            D1 batches commit payment records, ledger changes and event markers together. Ledger
            triggers update balances and usage atomically. A failed batch is safe to retry.
          </li>
          <li>
            Subscription state is reconciled from the current provider resource. Cancellation
            preserves paid credits; stale events cannot revive a canceled subscription.
          </li>
        </ol>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Partial refunds reverse the cumulative proportional credit grant, rounded down. A full
          refund reverses all credits from that payment. Spent credits become recorded debt and
          later grants repay that debt first. Available credits never go below zero. The dashboard
          shows orders, refund status and credit ledger entries.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading id="payment-provider">Payment provider abstraction</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          <code className="font-mono text-xs">src/server/payments/</code> is a provider registry.{" "}
          <code className="font-mono text-xs">PAYMENT_PROVIDER</code> (default{" "}
          <code className="font-mono text-xs">"stripe"</code>) selects the implementation at
          runtime; every provider implements the same{" "}
          <code className="font-mono text-xs">PaymentProvider</code> interface —{" "}
          <code className="font-mono text-xs">createCustomer</code>,{" "}
          <code className="font-mono text-xs">createCheckout</code>,{" "}
          <code className="font-mono text-xs">createPortal</code>, and{" "}
          <code className="font-mono text-xs">handleWebhook</code> returning a normalized event.
        </p>
        <div className="mt-5">
          <Code>{`// src/server/payments/index.ts
const providers: Record<string, PaymentProvider> = {
  stripe: stripeProvider,
  // add yours here, then set PAYMENT_PROVIDER=<key>
};`}</Code>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          To add a provider (e.g. Creem or Paddle): implement{" "}
          <code className="font-mono text-xs">PaymentProvider</code> in a sibling file, register it
          in <code className="font-mono text-xs">providers</code>, and set{" "}
          <code className="font-mono text-xs">PAYMENT_PROVIDER</code>. Only Stripe is currently
          implemented. A new provider also needs catalog, signature, reconciliation, refund and
          idempotency acceptance; matching the interface alone does not establish support.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading id="testing">Testing locally</SectionHeading>
        <div className="mt-3">
          <Code>{`# terminal 1
pnpm dev:saas

# terminal 2 — forward webhooks to the dev server
stripe listen --forward-to localhost:3000/api/webhooks/stripe

# test a checkout with Stripe's test card
# 4242 4242 4242 4242, any future expiry, any CVC`}</Code>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          After checkout completes, the webhook grants the plan and credits; check the user's row in
          the <code className="font-mono text-xs">entitlement</code> table or the settings page.
        </p>
      </section>
    </div>
  );
}
