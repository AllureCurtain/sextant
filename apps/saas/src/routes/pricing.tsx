import { capabilities } from "@sextant/site-config";
import { SIGNUP_CREDITS } from "#/config/entitlements";
import { useT } from "#/lib/i18n";
import { useHydrated } from "#/lib/use-hydrated";
import { isTemplateSite } from "#/lib/site-mode";
import { notFound, createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { authClient } from "#/lib/auth-client";
import { Button } from "#/components/ui/button";
import { SiteHeader } from "#/components/site-header";
import {
  buildPlans,
  formatCurrencyAmount,
  formatPlanPrice,
  intervalLabel,
  type Plan,
} from "#/config/pricing";
import { useAppConfig } from "#/lib/api";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";

type PaymentChannel = "stripe" | "creem" | "alipay" | "wechat";

const PROVIDER_LABELS: Record<PaymentChannel, string> = {
  stripe: "Card",
  creem: "Creem",
  alipay: "Alipay",
  wechat: "WeChat Pay",
};

interface QrCheckoutModalState {
  orderId: string;
  url: string;
  provider: PaymentChannel;
  qrCodeSvg: string;
  status: string;
}

export const Route = createFileRoute("/pricing")({
  beforeLoad: () => {
    if (!capabilities.billing) throw notFound();
  },
  component: Pricing,
});

function buildPricingFaq(paymentProvider: PaymentChannel | null | undefined) {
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

function checkoutKeyName(productCode: string, provider: PaymentChannel | null) {
  return provider ? `checkout:${productCode}:${provider}` : `checkout:${productCode}`;
}

function createCheckoutKey(productCode: string, provider: PaymentChannel | null) {
  const key = crypto.randomUUID();
  sessionStorage.setItem(checkoutKeyName(productCode, provider), key);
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
  const [chosenProvider, setChosenProvider] = useState<PaymentChannel | null>(null);
  const [qrModal, setQrModal] = useState<QrCheckoutModalState | null>(null);

  const availableProviders: PaymentChannel[] =
    config?.paymentProviders && config.paymentProviders.length > 0
      ? config.paymentProviders
      : config?.paymentProvider
        ? [config.paymentProvider]
        : [];
  const selectedProvider: PaymentChannel | null =
    chosenProvider && availableProviders.includes(chosenProvider)
      ? chosenProvider
      : (availableProviders[0] ?? null);
  const isDirectCnyProvider = selectedProvider === "alipay" || selectedProvider === "wechat";

  const plans = buildPlans(config?.prices ?? { pro: null, creditPack: null });
  const pricingFaq = buildPricingFaq(selectedProvider ?? config?.paymentProvider);

  useEffect(() => {
    if (
      !qrModal ||
      qrModal.status === "paid" ||
      qrModal.status === "failed" ||
      qrModal.status === "expired"
    ) {
      return;
    }
    let active = true;
    const orderId = qrModal.orderId;
    const poll = async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
          headers: { Accept: "application/json" },
        });
        if (!res.ok || !active) return;
        const body = await res.json<{ order?: { status?: string } }>();
        const status = body.order?.status;
        if (!status || !active) return;
        setQrModal((current) =>
          current && current.orderId === orderId ? { ...current, status } : current,
        );
        if (status === "paid") {
          window.location.assign(`/dashboard?order=${encodeURIComponent(orderId)}`);
        }
      } catch {
        // Keep polling on transient network errors while the dialog remains open.
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [qrModal]);

  function isPlanAvailable(plan: Plan): boolean {
    if (plan.id === "free") return true;
    if (
      selectedProvider &&
      config?.productChannels &&
      Object.hasOwn(config.productChannels, plan.id)
    ) {
      return config.productChannels[plan.id].includes(selectedProvider);
    }
    if (isDirectCnyProvider && plan.interval !== "once") return false;
    return Boolean(plan.stripePriceId);
  }

  function displayPrice(plan: Plan): string {
    if (isDirectCnyProvider && plan.interval === "once") {
      const cnyCents = config?.cnyPrices?.[plan.id] ?? plan.cnyPriceCents;
      if (typeof cnyCents === "number" && cnyCents > 0) {
        return formatCurrencyAmount(cnyCents, "cny");
      }
    }
    return formatPlanPrice(plan);
  }

  async function checkout(plan: Plan) {
    setError(null);
    if (!checkoutReady) return;
    if (!session) {
      await navigate({ to: "/signup" });
      return;
    }
    if (!isPlanAvailable(plan)) {
      await navigate({ to: plan.cta.to });
      return;
    }
    const keyStorageName = checkoutKeyName(plan.id, selectedProvider);
    setLoadingPlan(plan.id);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key":
            sessionStorage.getItem(keyStorageName) ?? createCheckoutKey(plan.id, selectedProvider),
        },
        body: JSON.stringify({
          productCode: plan.id,
          ...(selectedProvider ? { provider: selectedProvider } : {}),
        }),
      });
      const data = await res.json<{
        url?: string;
        orderId?: string;
        provider?: PaymentChannel;
        checkoutMode?: "redirect" | "qrcode";
        qrCodeSvg?: string;
        error?: string;
        retryWithNewKey?: boolean;
      }>();
      if (res.status === 409 && data.retryWithNewKey === true)
        sessionStorage.removeItem(keyStorageName);
      if (!res.ok || !data.url) throw new Error(data.error ?? "Checkout failed");
      sessionStorage.removeItem(keyStorageName);
      if ((data.checkoutMode === "qrcode" || data.url.startsWith("weixin://")) && data.orderId) {
        setQrModal({
          orderId: data.orderId,
          url: data.url,
          provider: data.provider ?? selectedProvider ?? "wechat",
          qrCodeSvg: data.qrCodeSvg ?? "",
          status: "pending",
        });
        setLoadingPlan(null);
        return;
      }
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
                {(selectedProvider ?? config.paymentProvider) === "creem"
                  ? t("pricing.creemTestBanner")
                  : (selectedProvider ?? config.paymentProvider) === "alipay"
                    ? t("pricing.alipayTestBanner")
                    : (selectedProvider ?? config.paymentProvider) === "wechat"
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

          {availableProviders.length > 1 && (
            <div className="mx-auto mb-8 flex flex-col items-center gap-2">
              <div
                role="group"
                aria-label="Payment method"
                className="glass-surface inline-flex flex-wrap items-center justify-center gap-1 rounded-full p-1"
              >
                {availableProviders.map((provider) => {
                  const active = selectedProvider === provider;
                  return (
                    <button
                      key={provider}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setError(null);
                        setChosenProvider(provider);
                      }}
                      className={
                        active
                          ? "rounded-full bg-coral-500 px-4 py-1.5 text-sm font-semibold text-white shadow-xs transition-colors dark:text-zinc-950"
                          : "rounded-full px-4 py-1.5 text-sm font-medium text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink-1"
                      }
                    >
                      {PROVIDER_LABELS[provider]}
                    </button>
                  );
                })}
              </div>
              {isDirectCnyProvider && selectedProvider && (
                <p className="text-xs text-ink-3">
                  {PROVIDER_LABELS[selectedProvider]} supports one-time credit packs in CNY.
                </p>
              )}
            </div>
          )}

          <h2 className="sr-only">Subscription plans</h2>
          <div
            className={
              subscriptionPlans.length >= 3
                ? "mx-auto grid max-w-5xl items-stretch gap-6 md:grid-cols-2 lg:grid-cols-3"
                : "mx-auto grid max-w-3xl items-stretch gap-6 sm:grid-cols-2"
            }
          >
            {subscriptionPlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                priceLabel={displayPrice(plan)}
                available={isPlanAvailable(plan)}
                unavailableLabel={isDirectCnyProvider ? "One-time packs only" : "Unavailable"}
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
            <div
              className={`mx-auto mt-10 ${subscriptionPlans.length >= 3 ? "max-w-5xl" : "max-w-3xl"}`}
            >
              <h2 className="label-caps text-center text-ink-3">{t("pricing.oneTimeCredits")}</h2>
              <div className="mt-4 grid gap-4">
                {oneTimePlans.map((plan) => (
                  <CreditPackCard
                    key={plan.id}
                    plan={plan}
                    priceLabel={displayPrice(plan)}
                    available={isPlanAvailable(plan)}
                    unavailableLabel="Unavailable"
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

      {qrModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-checkout-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="glass-surface w-full max-w-sm rounded-[24px] p-6 text-center shadow-xl">
            <h2 id="qr-checkout-title" className="display-type text-xl font-bold text-ink-1">
              Scan with {PROVIDER_LABELS[qrModal.provider]}
            </h2>
            <p className="mt-1.5 text-sm text-ink-2">
              Open {PROVIDER_LABELS[qrModal.provider]} on your phone and scan the QR code to
              complete your order.
            </p>
            <div className="mx-auto mt-5 flex h-60 w-60 items-center justify-center rounded-2xl border border-border bg-white p-3">
              {qrModal.qrCodeSvg ? (
                <img
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrModal.qrCodeSvg)}`}
                  alt="Payment QR code"
                  className="h-full w-full"
                />
              ) : (
                <p className="text-xs break-all text-zinc-700">{qrModal.url}</p>
              )}
            </div>
            <p role="status" className="mt-4 text-sm font-medium text-ink-2">
              {qrModal.status === "paid"
                ? "Payment confirmed. Redirecting to dashboard…"
                : qrModal.status === "failed" || qrModal.status === "expired"
                  ? `Order ${qrModal.status}. Close this dialog to try again.`
                  : "Waiting for payment confirmation…"}
            </p>
            <div className="mt-5 flex justify-center">
              <Button
                variant="outline"
                className="h-10 px-6"
                onClick={() => {
                  setQrModal(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface PlanCardProps {
  plan: Plan;
  priceLabel: string;
  available: boolean;
  unavailableLabel: string;
  highlighted?: boolean;
  mostPopularLabel?: string;
  loading: boolean;
  ready: boolean;
  loggedIn: boolean;
  onCheckout: () => void;
}

function PlanCard({
  plan,
  priceLabel,
  available,
  unavailableLabel,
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
          ? "glass-surface relative flex h-full flex-col rounded-[26px] border-coral-500/45 shadow-md ring-1 ring-coral-500/25"
          : "glass-surface flex h-full flex-col rounded-[26px]"
      }
    >
      {highlighted && (
        <span className="absolute -top-3 left-6 inline-flex items-center rounded-full bg-coral-500 px-3 py-0.5 text-xs font-semibold text-white shadow-xs dark:text-zinc-950">
          {mostPopularLabel}
        </span>
      )}
      <CardHeader className="pb-4">
        <CardTitle className="text-xl">{plan.name}</CardTitle>
        <CardDescription className="sm:min-h-[2.75rem]">{plan.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="display-type text-4xl font-extrabold text-ink-1 tabular-nums">
          {priceLabel}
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
      <CardFooter className="mt-auto pt-2">
        {paid ? (
          <Button
            variant="primary"
            className="h-11 w-full"
            onClick={onCheckout}
            disabled={loading || !ready || !available}
          >
            {loading
              ? "Redirecting…"
              : !available
                ? unavailableLabel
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
function CreditPackCard({
  plan,
  priceLabel,
  available,
  unavailableLabel,
  loading,
  ready,
  loggedIn,
  onCheckout,
}: PlanCardProps) {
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
            {priceLabel}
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
              disabled={loading || !ready || !available}
            >
              {loading
                ? "Redirecting…"
                : !available
                  ? unavailableLabel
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
