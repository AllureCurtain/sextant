import { capabilities } from "@sextant/site-config";
import { SIGNUP_CREDITS } from "#/config/entitlements";
import { useT } from "#/lib/i18n";
import { useHydrated } from "#/lib/use-hydrated";
import { isTemplateSite } from "#/lib/site-mode";
import { notFound, createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Check } from "lucide-react";
import { authClient } from "#/lib/auth-client";
import { Button } from "#/components/ui/button";
import { SiteHeader } from "#/components/site-header";
import { buildPlans, formatPlanPrice, intervalLabel, type Plan } from "#/config/pricing";
import { useAppConfig } from "#/lib/api";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";

export const Route = createFileRoute("/pricing")({
  beforeLoad: () => {
    if (!capabilities.billing) throw notFound();
  },
  component: Pricing,
});

function buildPricingFaq(
  paymentProvider: "stripe" | "creem" | "alipay" | "wechat" | null | undefined,
) {
  return [
    {
      q: "Is this a subscription?",
      a: capabilities.credits
        ? "Subscription cards show their billing interval. Credit packs are one-time purchases that add credits to your existing plan."
        : "Subscription cards show their billing interval and included limits. Choose monthly or yearly billing for the same plan.",
    },
    {
      q: "How are billing changes handled?",
      a: capabilities.credits
        ? "Refunds reverse credits in proportion to the refunded amount. Spent credits become a credit debt, repaid by future purchases. Canceling a subscription keeps previously purchased credits."
        : "Manage your subscription through the billing portal. Your account reflects confirmed payment and subscription changes. Contact support about refunds.",
    },
    {
      q: "What payment methods do you accept?",
      a:
        paymentProvider === "creem"
          ? "Creem acts as Merchant of Record, handling major cards, local payment methods, and global VAT/sales tax compliance automatically. In sandbox mode, no real charges are made."
          : paymentProvider === "alipay"
            ? "Alipay OpenAPI V3 processes direct CNY one-time credit-pack purchases via PC/WAP redirect or QR code, settled asynchronously against the credit ledger."
            : paymentProvider === "wechat"
              ? "WeChat Pay API V3 processes direct CNY one-time credit-pack purchases via Native QR code or H5 mobile checkout, settled asynchronously against the credit ledger."
              : "Whatever Stripe Checkout supports for your account: cards, Apple Pay, Google Pay, local payment methods, and optional promotion codes or tax invoices. In test mode, use Stripe's 4242 test card — no real money moves.",
    },
    ...(isTemplateSite
      ? [
          {
            q: "Do I own the code?",
            a: "The template is MIT licensed and requires no purchase. Preserve the required license and copyright notices. Third-party dependencies and services retain their own terms; see LICENSE and THIRD_PARTY_NOTICES.md in the source repository.",
          },
        ]
      : []),
  ];
}

function createCheckoutKey(productCode: string) {
  const key = crypto.randomUUID();
  sessionStorage.setItem(`checkout:${productCode}`, key);
  return key;
}

function Pricing() {
  const t = useT();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const hydrated = useHydrated();
  const { data: config } = useAppConfig();
  const checkoutReady = hydrated && !sessionPending && config?.stripe === true;
  const navigate = useNavigate();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const plans = buildPlans(config?.prices ?? { pro: null, creditPack: null });
  const pricingFaq = buildPricingFaq(config?.paymentProvider);

  async function checkout(plan: Plan) {
    setError(null);
    if (!checkoutReady) return;
    if (!session) {
      await navigate({ to: "/signup" });
      return;
    }
    if (!plan.stripePriceId) {
      await navigate({ to: plan.cta.to });
      return;
    }
    setLoadingPlan(plan.id);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key":
            sessionStorage.getItem(`checkout:${plan.id}`) ?? createCheckoutKey(plan.id),
        },
        body: JSON.stringify({ productCode: plan.id }),
      });
      const data = await res.json<{
        url?: string;
        error?: string;
        retryWithNewKey?: boolean;
      }>();
      if (res.status === 409 && data.retryWithNewKey === true)
        sessionStorage.removeItem(`checkout:${plan.id}`);
      if (!res.ok || !data.url) throw new Error(data.error ?? "Checkout failed");
      sessionStorage.removeItem(`checkout:${plan.id}`);
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setLoadingPlan(null);
    }
  }

  const [subscriptionPlans, oneTimePlans] = [
    plans.filter((p) => p.interval !== "once"),
    plans.filter((p) => p.interval === "once"),
  ];

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in flex-1">
        {/* ── Atmospheric Hero Band (zero pre-heading eyebrow pill) ── */}
        <section className="hero-band relative -mt-16 overflow-hidden">
          <div
            aria-hidden="true"
            className="glow pointer-events-none absolute inset-0 bg-[radial-gradient(68%_54%_at_50%_0%,var(--hb-glow-a),transparent_72%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_40%_at_75%_85%,var(--hb-glow-b),transparent_70%)]"
          />
          <div className="relative mx-auto max-w-4xl px-4 pt-32 pb-14 text-center sm:px-6 sm:pt-38">
            <h1 className="display-type rise hb-ink-1 text-[clamp(2.4rem,5vw,4rem)] leading-[1.04] font-extrabold tracking-[-0.035em]">
              {isTemplateSite ? t("pricing.demoHeading") : t("pricing.heading")}
            </h1>
            <p className="rise stagger-1 hb-ink-2 mx-auto mt-4 max-w-xl text-base leading-relaxed sm:text-lg">
              {capabilities.credits
                ? t("pricing.subtitleCredits", { credits: SIGNUP_CREDITS })
                : t("pricing.subtitlePlans")}
            </p>
            {config?.paymentMode === "test" && (
              <p className="rise stagger-2 hb-ink-3 mt-4 inline-flex items-center gap-2 text-xs font-medium">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-coral-500" />
                {config.paymentProvider === "creem"
                  ? t("pricing.creemTestBanner")
                  : config.paymentProvider === "alipay"
                    ? t("pricing.alipayTestBanner")
                    : config.paymentProvider === "wechat"
                      ? t("pricing.wechatTestBanner")
                      : t("pricing.stripeTestBanner")}
              </p>
            )}
            {isTemplateSite && (
              <p className="hb-ink-2 mx-auto mt-4 max-w-xl text-sm leading-relaxed">
                These plans demonstrate the app&apos;s billing flow. They are not a price for the
                open-source template. Hosting and configured providers have separate costs.{" "}
                <Link
                  to="/docs"
                  data-template-action="setup"
                  className="font-medium text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                >
                  Create your own project
                </Link>
                .
              </p>
            )}
          </div>
        </section>

        <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6">
          {config?.stripe === false && (
            <p
              role="status"
              className="glass-surface mx-auto mb-8 max-w-xl rounded-full px-5 py-2.5 text-center text-sm text-ink-2"
            >
              {t("pricing.unavailable")}
            </p>
          )}

          <h2 className="sr-only">Subscription plans</h2>
          <div className="mx-auto grid max-w-3xl items-stretch gap-6 sm:grid-cols-2">
            {subscriptionPlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                highlighted={plan.highlighted}
                mostPopularLabel={t("pricing.mostPopular")}
                loading={loadingPlan === plan.id}
                ready={checkoutReady}
                loggedIn={Boolean(session)}
                onCheckout={() => {
                  void checkout(plan);
                }}
              />
            ))}
          </div>

          {/* ── One-time credits ─────────────────────────────────── */}
          {oneTimePlans.length > 0 && (
            <div className="mx-auto mt-10 max-w-3xl">
              <h2 className="label-caps text-center text-ink-3">{t("pricing.oneTimeCredits")}</h2>
              <div className="mt-4 grid gap-4">
                {oneTimePlans.map((plan) => (
                  <CreditPackCard
                    key={plan.id}
                    plan={plan}
                    loading={loadingPlan === plan.id}
                    ready={checkoutReady}
                    loggedIn={Boolean(session)}
                    onCheckout={() => {
                      void checkout(plan);
                    }}
                  />
                ))}
              </div>
            </div>
          )}
          {error && <p className="mt-5 text-center text-sm font-medium text-down">{error}</p>}

          {/* ── Smooth Native Pricing FAQ ────────────────────────── */}
          <section className="mx-auto mt-20 max-w-3xl">
            <h2 className="display-type text-center text-2xl font-bold text-ink-1 sm:text-3xl">
              {t("pricing.faqHeading")}
            </h2>
            <div className="mt-8 space-y-3">
              {pricingFaq.map((item) => (
                <details
                  key={item.q}
                  className="faq-item glass-surface group rounded-[20px] transition-shadow duration-200 open:shadow-md"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4.5 text-[15px] font-semibold text-ink-1 transition-colors hover:text-coral-600 dark:hover:text-coral-500 [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-panel-2 text-base font-normal text-ink-2 transition-transform duration-200 group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="px-6 pb-5 text-[15px] leading-relaxed text-ink-2">{item.a}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

interface PlanCardProps {
  plan: Plan;
  highlighted?: boolean;
  mostPopularLabel?: string;
  loading: boolean;
  ready: boolean;
  loggedIn: boolean;
  onCheckout: () => void;
}

function PlanCard({
  plan,
  highlighted,
  mostPopularLabel = "Most popular",
  loading,
  ready,
  loggedIn,
  onCheckout,
}: PlanCardProps) {
  const paid = plan.id !== "free";
  return (
    <Card
      className={
        highlighted
          ? "glass-surface relative flex flex-col justify-between rounded-[26px] border-coral-500/45 shadow-md ring-1 ring-coral-500/25"
          : "glass-surface flex flex-col justify-between rounded-[26px]"
      }
    >
      {highlighted && (
        <span className="absolute -top-3 left-6 inline-flex items-center rounded-full bg-coral-500 px-3 py-0.5 text-xs font-semibold text-white shadow-xs dark:text-zinc-950">
          {mostPopularLabel}
        </span>
      )}
      <div>
        <CardHeader className="pb-4">
          <CardTitle className="text-xl">{plan.name}</CardTitle>
          <CardDescription>{plan.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="display-type text-4xl font-extrabold text-ink-1 tabular-nums">
            {formatPlanPrice(plan)}
            <span className="ml-1 font-sans text-base font-normal text-ink-3">
              {intervalLabel(plan.interval)}
            </span>
          </p>
          <ul className="mt-6 space-y-3 text-sm text-ink-2">
            {plan.features.map((f) => (
              <li key={f} className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-coral-500" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </div>
      <CardFooter className="pt-2">
        {paid ? (
          <Button
            variant="primary"
            className="h-11 w-full"
            onClick={onCheckout}
            disabled={loading || !ready || !plan.stripePriceId}
          >
            {loading
              ? "Redirecting…"
              : !plan.stripePriceId
                ? "Unavailable"
                : loggedIn
                  ? plan.cta.label
                  : `Sign up & ${plan.cta.label.toLowerCase()}`}
          </Button>
        ) : (
          <Link
            to={plan.cta.to}
            className="inline-flex h-11 w-full items-center justify-center rounded-full border border-border-strong bg-panel/85 px-5 text-sm font-semibold text-ink-1 shadow-xs transition-[transform,background-color,border-color] duration-200 hover:-translate-y-px hover:border-ink-3/60 hover:bg-panel-2"
          >
            {plan.cta.label}
          </Link>
        )}
      </CardFooter>
    </Card>
  );
}

/** Sculpted horizontal card for one-time purchases (e.g. credit packs). */
function CreditPackCard({ plan, loading, ready, loggedIn, onCheckout }: PlanCardProps) {
  const paid = plan.id !== "free";
  return (
    <Card className="glass-surface rounded-[24px]">
      <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h3 className="display-type text-lg font-semibold text-ink-1">{plan.name}</h3>
            <p className="text-sm text-ink-3">{plan.description}</p>
          </div>
          <p className="display-type mt-1.5 text-3xl font-extrabold text-ink-1 tabular-nums">
            {formatPlanPrice(plan)}
            <span className="ml-1 font-sans text-sm font-normal text-ink-3">
              {intervalLabel(plan.interval)}
            </span>
          </p>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-ink-2">
            {plan.features.map((f) => (
              <li key={f} className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-coral-500" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="shrink-0 sm:self-center">
          {paid ? (
            <Button
              variant="outline"
              className="h-11 px-6"
              onClick={onCheckout}
              disabled={loading || !ready || !plan.stripePriceId}
            >
              {loading
                ? "Redirecting…"
                : !plan.stripePriceId
                  ? "Unavailable"
                  : loggedIn
                    ? plan.cta.label
                    : `Sign up & buy`}
            </Button>
          ) : (
            <Link
              to={plan.cta.to}
              className="inline-flex h-11 items-center justify-center rounded-full border border-border-strong bg-panel/85 px-6 text-sm font-semibold text-ink-1 shadow-xs transition-[background-color,border-color] duration-200 hover:bg-panel-2"
            >
              {plan.cta.label}
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}
