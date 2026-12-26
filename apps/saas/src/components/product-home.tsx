import { SIGNUP_CREDITS } from "#/config/entitlements";
import { translateSiteLinkLabel, useLocale, useT } from "#/lib/i18n";
import { capabilities, siteConfig, visibleSiteLinks } from "@sextant/site-config";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  FolderLock,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState, type FormEvent, type PointerEvent } from "react";
import { SiteHeader } from "./site-header";
import { SocialLinks } from "./social-links";

type PreviewStageKey = "account" | "ai" | "billing" | "files";

/**
 * Flagship starting landing page for adopted downstream products (`pnpm create sextant`).
 * Every heading, CTA, section, and interactive preview tab adapts automatically to
 * `siteConfig`, enabled `capabilities`, and active `locale`, while preserving all
 * Playwright E2E contracts.
 */
export function ProductHome() {
  const locale = useLocale();
  const t = useT();
  const [heroOffset, setHeroOffset] = useState({ x: 0, y: 0 });

  const stageTabs: {
    key: PreviewStageKey;
    label: string;
    eyebrow: string;
    headline: string;
    detail: string;
    bullets: string[];
  }[] = [
    {
      key: "account",
      label: t("productHome.stages.accountLabel"),
      eyebrow: t("productHome.stages.accountEyebrow"),
      headline: t("productHome.stages.accountHeadline"),
      detail: t("productHome.stages.accountDetail"),
      bullets: [
        "Same-origin protected session management",
        "Instant dark and light theme synchronization",
        ...(capabilities.apiKeys ? ["Personal SHA-256 hashed API keys with one-click revoke"] : []),
      ],
    },
    ...(capabilities.ai
      ? [
          {
            key: "ai" as const,
            label: t("productHome.stages.aiLabel"),
            eyebrow: t("productHome.stages.aiEyebrow"),
            headline: t("productHome.stages.aiHeadline"),
            detail: t("productHome.stages.aiDetail"),
            bullets: [
              "Idempotent request keys prevent duplicate charges",
              "Automatic credit release on terminal inference failure",
              "Saved results remain accessible across devices",
            ],
          },
        ]
      : []),
    ...(capabilities.credits || capabilities.billing
      ? [
          {
            key: "billing" as const,
            label: capabilities.billing
              ? t("productHome.stages.billingLabel")
              : t("productHome.stages.creditsOnlyLabel"),
            eyebrow: t("productHome.stages.billingEyebrow"),
            headline: capabilities.credits
              ? t("productHome.stages.billingHeadlineCredits", { credits: SIGNUP_CREDITS })
              : t("productHome.stages.billingHeadlinePlans"),
            detail: t("productHome.stages.billingDetail"),
            bullets: [
              ...(capabilities.credits
                ? [`${SIGNUP_CREDITS} starter credits included on account creation`]
                : []),
              ...(capabilities.billing
                ? ["Self-serve plan upgrades and billing portal access"]
                : []),
              "Real-time usage history and balance tracking",
            ],
          },
        ]
      : []),
    ...(capabilities.files
      ? [
          {
            key: "files" as const,
            label: t("productHome.stages.filesLabel"),
            eyebrow: t("productHome.stages.filesEyebrow"),
            headline: t("productHome.stages.filesHeadline"),
            detail: t("productHome.stages.filesDetail"),
            bullets: [
              "Zero public bucket exposure by default",
              "Per-plan byte and file-count quota enforcement",
              "Cursor-paginated asset browser in Settings",
            ],
          },
        ]
      : []),
  ];

  const [activeStage, setActiveStage] = useState<PreviewStageKey>("account");
  const currentStage = stageTabs.find((tab) => tab.key === activeStage) ?? stageTabs[0];

  const features = [
    {
      icon: ShieldCheck,
      eyebrow: "Identity",
      title: "Your account",
      description: "Sign in to manage your profile, active sessions, and security preferences.",
    },
    ...(capabilities.apiKeys
      ? [
          {
            icon: KeyRound,
            eyebrow: "Programmatic",
            title: "API access",
            description:
              "Issue personal Bearer keys hashed at rest and revoke unused credentials in one click.",
          },
        ]
      : []),
    ...(capabilities.files
      ? [
          {
            icon: FolderLock,
            eyebrow: "Storage",
            title: "Private files",
            description:
              "Store uploaded documents and media inside your account's private Cloudflare R2 vault.",
          },
        ]
      : []),
    ...(capabilities.ai
      ? [
          {
            icon: Sparkles,
            eyebrow: "Intelligence",
            title: "AI workspace",
            description:
              "Stream multi-turn chat or generate and persist results across text, audio, vision, and search tools.",
          },
        ]
      : []),
    ...(capabilities.credits
      ? [
          {
            icon: CheckCircle2,
            eyebrow: "Metering",
            title: "Usage credits",
            description: `Start with ${SIGNUP_CREDITS} credits and track every action in your real-time credit ledger.`,
          },
        ]
      : []),
    ...(capabilities.billing
      ? [
          {
            icon: CreditCard,
            eyebrow: "Subscriptions",
            title: "Flexible plans",
            description:
              "Compare transparent plans, top up credit packs, and manage billing anytime.",
          },
        ]
      : []),
  ];

  const handleHeroMove = (event: PointerEvent<HTMLElement>) => {
    if (
      typeof window !== "undefined" &&
      !window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches
    ) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * 24;
    const y = ((event.clientY - rect.top) / rect.height - 0.5) * 16;
    setHeroOffset({ x, y });
  };

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in flex-1">
        {/* ── Atmospheric Studio Hero ─────────────────────────────────── */}
        <section
          onPointerMove={handleHeroMove}
          onPointerLeave={() => setHeroOffset({ x: 0, y: 0 })}
          className="hero-band relative -mt-16 overflow-hidden pt-32 pb-20 sm:pt-40 sm:pb-28"
        >
          <div
            aria-hidden="true"
            className="glow pointer-events-none absolute inset-0 bg-[radial-gradient(68%_52%_at_50%_0%,var(--hb-glow-a),transparent_72%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(46%_38%_at_82%_26%,var(--hb-glow-b),transparent_70%)]"
          />

          {/* Precision geometric arcs */}
          <div
            aria-hidden="true"
            style={{
              transform: `translate3d(${heroOffset.x.toFixed(1)}px, ${heroOffset.y.toFixed(1)}px, 0)`,
            }}
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 transition-transform duration-700 ease-out"
          >
            <svg
              viewBox="0 0 1200 640"
              className="h-[580px] w-[1160px] opacity-[0.2] dark:opacity-[0.16]"
              fill="none"
            >
              <circle
                cx="600"
                cy="240"
                r="330"
                stroke="currentColor"
                strokeWidth="0.75"
                strokeDasharray="4 10"
                className="text-ink-3"
              />
              <path
                d="M 335 72 A 330 330 0 0 1 865 72"
                stroke="currentColor"
                strokeWidth="1.2"
                className="text-coral-500/70"
              />
            </svg>
          </div>

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-3xl">
              <p className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-ink-2">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-coral-500" />
                <span>{siteConfig.brand.name}</span>
              </p>

              <h1 className="display-type mt-6 text-[clamp(2.55rem,5.6vw,4.65rem)] leading-[1.01] font-extrabold tracking-[-0.036em] text-ink-1">
                {siteConfig.brand.tagline}
              </h1>

              {siteConfig.seo.saasDescription.trim() !== siteConfig.brand.tagline.trim() && (
                <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink-2 sm:text-lg">
                  {siteConfig.seo.saasDescription}
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/signup"
                  className="hb-cta btn-sheen group inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 text-[15px] font-semibold shadow-md transition-[transform,opacity] duration-200 hover:-translate-y-0.5"
                >
                  {t("productHome.getStarted")}
                  <ArrowRight
                    aria-hidden="true"
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  />
                </Link>
                {capabilities.billing && (
                  <Link
                    to="/pricing"
                    className="hb-ghost inline-flex h-12 items-center justify-center rounded-full border px-7 text-[15px] font-medium transition-[transform,background-color] duration-200 hover:-translate-y-0.5"
                  >
                    {t("productHome.viewPlans")}
                  </Link>
                )}
              </div>

              {siteConfig.content?.origin && (
                <p className="mt-5 text-sm text-ink-3">
                  <a
                    href={`${siteConfig.content.origin}/guides/choose-sextant/`}
                    className="inline-flex items-center gap-1 font-medium text-ink-2 underline decoration-border-strong underline-offset-4 transition-colors hover:text-ink-1"
                  >
                    Cloudflare SaaS starter guides <span aria-hidden="true">↗</span>
                  </a>
                </p>
              )}
            </div>

            {/* Interactive Capability Workbench Preview */}
            <div className="glass-surface mt-14 overflow-hidden rounded-[26px]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-panel-2/65 px-5 py-3">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-coral-500" />
                  <span className="ml-1.5 font-mono text-xs text-ink-3">
                    {siteConfig.brand.name} {t("productHome.workspaceSuffix")}
                  </span>
                </div>
                <div
                  role="tablist"
                  aria-label="Workspace capabilities preview"
                  className="flex flex-wrap gap-1"
                >
                  {stageTabs.map((tab) => {
                    const selected = currentStage.key === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveStage(tab.key)}
                        className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                          selected
                            ? "bg-panel text-ink-1 shadow-xs ring-1 ring-border"
                            : "text-ink-3 hover:text-ink-1"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7">
                  <p className="label-caps text-coral-600 dark:text-coral-500">
                    {currentStage.eyebrow}
                  </p>
                  <h2 className="display-type mt-2 text-2xl font-bold tracking-[-0.028em] text-ink-1 sm:text-3xl">
                    {currentStage.headline}
                  </h2>
                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-2 sm:text-base">
                    {currentStage.detail}
                  </p>
                </div>
                <ul className="space-y-2.5 rounded-2xl border border-border bg-panel-2/55 p-5 text-sm text-ink-1 lg:col-span-5">
                  {currentStage.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-coral-500"
                      />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {siteConfig.widgets.waitlist && <ProductWaitlistForm />}
          </div>
        </section>

        {/* ── Sculpted Capability Bento Grid ───────────────────────────── */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="label-caps text-coral-600 dark:text-coral-500">
                {t("productHome.builtForWork")}
              </p>
              <h2 className="display-type mt-2 text-3xl font-bold tracking-[-0.03em] text-ink-1 sm:text-4xl">
                {t("productHome.focusedTitleA")}{" "}
                <span className="font-editorial font-normal italic">
                  {t("productHome.focusedTitleB")}
                </span>
              </h2>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => (
                <article
                  key={feature.title}
                  className="glass-surface group rounded-[22px] p-6 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="label-caps text-ink-3">{feature.eyebrow}</span>
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-panel-2/70 text-coral-600 dark:text-coral-500">
                      <feature.icon aria-hidden="true" className="h-4 w-4" />
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-ink-1">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{feature.description}</p>
                </article>
              ))}
            </div>

            {/* Closing Conversion Card (distinct CTA label keeps primary hero link unique for E2E) */}
            <div className="glass-surface mt-14 flex flex-col items-start justify-between gap-6 rounded-[26px] p-7 sm:flex-row sm:items-center sm:p-10">
              <div>
                <p className="label-caps text-coral-600 dark:text-coral-500">
                  {t("productHome.readyEyebrow")}
                </p>
                <h2 className="display-type mt-1.5 text-2xl font-bold tracking-[-0.028em] text-ink-1 sm:text-3xl">
                  {t("productHome.openWorkspace", { brand: siteConfig.brand.name })}
                </h2>
                <p className="mt-2 max-w-xl text-sm text-ink-2">
                  {capabilities.credits
                    ? t("productHome.startWithCredits", { credits: SIGNUP_CREDITS })
                    : t("productHome.startImmediate")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/signup"
                  className="hb-cta btn-sheen inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold shadow-sm transition-[transform,opacity] duration-200 hover:-translate-y-0.5"
                >
                  {t("productHome.createAccount")}
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center justify-center rounded-full border border-border-strong bg-panel px-5 text-sm font-medium text-ink-1 transition-colors hover:bg-panel-2"
                >
                  {t("productHome.signIn")}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-panel/40 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-ink-3 sm:px-6">
          <p>
            {siteConfig.brand.name} — {siteConfig.brand.tagline}
          </p>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-5">
            {visibleSiteLinks(siteConfig.navigation.footer, siteConfig).map((link) => (
              <Link key={link.to} to={link.to} className="transition-colors hover:text-ink-1">
                {translateSiteLinkLabel(link.to, link.label, locale, t)}
              </Link>
            ))}
          </nav>
          <SocialLinks />
        </div>
      </footer>
    </div>
  );
}

function ProductWaitlistForm() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function join(event: FormEvent) {
    event.preventDefault();
    setState("busy");
    setError(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), source: "homepage" }),
      });
      const data = await res.json<{ ok?: boolean; error?: string }>();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        setState("error");
        return;
      }
      setState("done");
    } catch {
      setError("Something went wrong");
      setState("error");
    }
  }

  if (state === "done") {
    return <p className="mt-10 text-sm font-medium text-ink-1">{t("productHome.waitlistDone")}</p>;
  }

  return (
    <div className="mt-10 max-w-md border-t border-border pt-8">
      <p className="text-sm text-ink-3">{t("productHome.waitlistPrompt")}</p>
      <form
        onSubmit={(event) => {
          void join(event);
        }}
        className="mt-4 flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor="product-updates-email" className="sr-only">
          Email address
        </label>
        <input
          id="product-updates-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="h-11 flex-1 rounded-full border border-border-strong bg-panel/80 px-4 text-sm text-ink-1 placeholder:text-ink-3 focus:border-coral-500 focus:ring-2 focus:ring-coral-500/20 focus:outline-none"
        />
        <button
          type="submit"
          disabled={state === "busy" || !email.trim()}
          className="hb-cta inline-flex h-11 cursor-pointer items-center justify-center rounded-full px-6 text-sm font-medium transition-opacity duration-150 disabled:opacity-50"
        >
          {state === "busy" ? t("productHome.waitlistJoining") : t("productHome.waitlistSubmit")}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-down">{error}</p>}
    </div>
  );
}
