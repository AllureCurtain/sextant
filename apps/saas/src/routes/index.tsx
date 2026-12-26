import { DualWorkerFlow } from "#/components/home/dual-worker-flow";
import { HeroWorkbenchStage } from "#/components/home/hero-workbench-stage";
import { CapabilitiesShowcase } from "#/components/home/capabilities-showcase";
import {
  EngineeringProofGrid,
  IntegrationEcosystemStrip,
  PresetLaunchMatrix,
} from "#/components/home/marketing-blocks";
import { ProductHome } from "#/components/product-home";
import { SiteHeader } from "#/components/site-header";
import { SocialLinks } from "#/components/social-links";
import { useT } from "#/lib/i18n";
import { isTemplateSite } from "#/lib/site-mode";
import { siteConfig, visibleSiteLinks } from "@sextant/site-config";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Copy } from "lucide-react";
import { useState, type PointerEvent } from "react";

export const Route = createFileRoute("/")({ component: Home });

const COMPARISON_ROWS = [
  {
    starter: "Sextant",
    license: "MIT ($0)",
    stack: "TanStack Start + Hono + Astro",
    content: "Dedicated Astro Worker (guides, Pagefind, RSS, llms.txt)",
    database: "D1 or PostgreSQL (Hyperdrive)",
    agentOps: "Governed /admin/* + L3 approvals, CLI, Dual MCP & OpenAPI 3.1",
    highlight: true,
  },
  {
    starter: "TanStarter",
    license: "Commercial ($199)",
    stack: "TanStack Start",
    content: "Content Collections inside SaaS app",
    database: "D1 (Drizzle)",
    agentOps: "None built-in",
    highlight: false,
  },
  {
    starter: "Saasflare",
    license: "MIT ($0)",
    stack: "TanStack Web + Hono API",
    content: "Single web app",
    database: "D1 (oRPC + Alchemy)",
    agentOps: "None built-in",
    highlight: false,
  },
  {
    starter: "Makerkit Cloudflare",
    license: "Commercial",
    stack: "React / Vite on Cloudflare",
    content: "Built-in marketing pages",
    database: "PostgreSQL (Hyperdrive)",
    agentOps: "None built-in",
    highlight: false,
  },
  {
    starter: "Open SaaS",
    license: "MIT ($0)",
    stack: "Wasp (React + Node/Prisma)",
    content: "Integrated blog & docs",
    database: "PostgreSQL (Node server)",
    agentOps: "None built-in",
    highlight: false,
  },
];

const ADOPTION_NOTES = [
  {
    title: "Agent-native control plane",
    description:
      "Operate your SaaS through a governed Admin Console with L3 human-in-the-loop approvals, the sextant-admin CLI, Dual MCP (/api/mcp and /api/admin/mcp), and a self-hosted /docs/api explorer.",
    to: "/docs/api" as const,
    label: "Inspect OpenAPI & MCP",
  },
  {
    title: "Independent SEO & SaaS Workers",
    description:
      "Astro serves your public guides, Pagefind search, RSS, and llms.txt on its own Worker, while TanStack Start + Hono runs auth, billing, and private tools. Deploy each Worker on its own schedule.",
    to: "/docs/deployment" as const,
    label: "Review deployment",
  },
  {
    title: "D1 or PostgreSQL + multi-provider billing",
    description:
      "Run on 31-table Cloudflare D1 or PostgreSQL with RLS parity behind one typed store contract, paired with FIFO expiring credit lots, bounded redemption codes, and Stripe or Paykeel (Creem, Alipay V3, WeChat Pay V3).",
    to: "/docs/database" as const,
    label: "Review database options",
  },
];

const FAQ_ITEMS = [
  {
    q: "How do AI agents operate a Sextant app safely?",
    a: "Sextant ships a Dual-Plane Remote MCP architecture: end-user agents connect to /api/mcp with scoped sk_live_* keys, while operational agents connect to /api/admin/mcp with scoped sk_admin_* keys. Mutating admin calls require Idempotency-Key headers and support dryRun previews, high-risk L3 actions queue for human-in-the-loop approval with side-by-side audit diffs, and HUMAN_ONLY red lines always require an interactive admin session.",
  },
  {
    q: "How does Sextant compare to TanStarter?",
    a: "Both build on TanStack Start, Better Auth, and Cloudflare Workers. Sextant is MIT open source ($0 license fee), supports both D1 and PostgreSQL (Hyperdrive) behind one store contract, pairs Stripe with Paykeel adapters (Creem, Alipay V3, and WeChat Pay V3), includes FIFO expiring credit lots and bounded redemption codes, ships a governed Admin Console with Dual MCP and OpenAPI 3.1, and separates public SEO/GEO publishing into an independent Astro Worker.",
  },
  {
    q: "Is this really production-ready?",
    a: "Yes. Auth (passwords, Magic Link, Google/GitHub OAuth), multi-provider billing webhooks (Stripe, Creem, Alipay V3, WeChat Pay V3), FIFO expiring credit lots and bounded redemption codes, a governed Admin Console with Dual MCP and OpenAPI 3.1, R2 file quotas, queues, and automated D1/PostgreSQL integration suites are implemented and tested. Bring your own Cloudflare account, domains, and provider keys before accepting live users.",
  },
  {
    q: "Do I need a demo subscription to use the template?",
    a: "No. Sextant is free under the MIT license. The hosted plans and credits on this site only demonstrate billing flows. Create your own project with pnpm create sextant.",
  },
  {
    q: "Can I use this for commercial projects?",
    a: "Yes. MIT licensing covers client work, commercial SaaS products, and internal tools. Third-party dependencies keep their own licenses as listed in THIRD_PARTY_NOTICES.md.",
  },
  {
    q: "How do I deploy?",
    a: "Run pnpm create sextant my-saas --yes to scaffold locally, then use pnpm deploy:setup and pnpm project:launch to provision Cloudflare resources, run migrations, and deploy both Workers.",
  },
  {
    q: "What if I need a feature that isn't included?",
    a: "You own the full source code. Add new endpoints and modules the same way existing features are built: Zod schema in server/api.ts, Hono handler, typed store method, and React route.",
  },
  {
    q: "Does it work outside Cloudflare?",
    a: "Sextant is designed natively for Cloudflare Workers, D1/Hyperdrive, R2, KV, Queues, and Workers AI. Moving to Vercel or a traditional Node host requires replacing those Cloudflare bindings.",
  },
];

function Home() {
  const t = useT();
  const [copiedCli, setCopiedCli] = useState(false);
  const [heroOffset, setHeroOffset] = useState({ x: 0, y: 0 });

  if (!isTemplateSite) return <ProductHome />;

  const copyCreateCommand = () => {
    void navigator.clipboard?.writeText("pnpm create sextant my-saas --yes");
    setCopiedCli(true);
    setTimeout(() => setCopiedCli(false), 1800);
  };

  const handleHeroMove = (e: PointerEvent<HTMLElement>) => {
    if (
      typeof window !== "undefined" &&
      !window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 28;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 18;
    setHeroOffset({ x, y });
  };

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in flex-1">
        {/* ── Atmospheric Hero bleeding cleanly to y=0 ─────────────── */}
        <section
          onPointerMove={handleHeroMove}
          onPointerLeave={() => setHeroOffset({ x: 0, y: 0 })}
          className="hero-band relative -mt-16 overflow-hidden pt-28 pb-16 sm:pt-36 sm:pb-24"
        >
          {/* Layered silver and warm maritime brass studio glow */}
          <div
            aria-hidden="true"
            className="glow pointer-events-none absolute inset-0 bg-[radial-gradient(68%_52%_at_50%_0%,var(--hb-glow-a),transparent_72%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(48%_40%_at_80%_28%,var(--hb-glow-b),transparent_70%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(42%_34%_at_18%_42%,var(--hb-glow-c),transparent_72%)]"
          />

          {/* Subtle curved Sextant astrolabe arcs with gentle pointer parallax */}
          <div
            aria-hidden="true"
            style={{
              transform: `translate3d(${heroOffset.x.toFixed(1)}px, ${heroOffset.y.toFixed(1)}px, 0)`,
            }}
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 transition-transform duration-700 ease-out"
          >
            <svg
              viewBox="0 0 1200 680"
              className="h-[640px] w-[1200px] opacity-[0.22] dark:opacity-[0.18]"
              fill="none"
            >
              <g className="orbit-slow">
                <circle
                  cx="600"
                  cy="250"
                  r="340"
                  stroke="currentColor"
                  strokeWidth="0.75"
                  strokeDasharray="4 10"
                  className="text-ink-3"
                />
                <path
                  d="M 330 60 A 340 340 0 0 1 870 60"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  className="text-coral-500/70 dark:text-coral-500/60"
                />
              </g>
              <g className="orbit-reverse">
                <circle
                  cx="600"
                  cy="250"
                  r="470"
                  stroke="currentColor"
                  strokeWidth="0.75"
                  strokeDasharray="2 14"
                  className="text-ink-3"
                />
              </g>
            </svg>
          </div>

          <div className="relative mx-auto max-w-6xl px-4 text-center sm:px-6">
            <h1 className="display-type clip-reveal mx-auto max-w-4xl text-[clamp(2.85rem,6.4vw,5.4rem)] leading-[0.98] font-extrabold tracking-[-0.038em] text-ink-1">
              <span>{t("home.hero.titleA")} </span>
              <span className="font-editorial editorial-shimmer clip-reveal-delay block bg-gradient-to-r from-ink-1 via-ink-2 to-coral-600 bg-clip-text font-normal text-transparent dark:from-white dark:via-zinc-200 dark:to-coral-500 sm:inline">
                {t("home.hero.titleB")}
              </span>
            </h1>

            <p className="rise stagger-1 mx-auto mt-6 max-w-2xl text-base leading-relaxed text-ink-2 sm:text-lg">
              {t("home.hero.subtitle")}
            </p>

            {/* Primary CTA with specular sheen + frosted copyable CLI pill */}
            <div className="rise stagger-2 mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                to="/docs"
                data-template-action="setup"
                className="hb-cta btn-sheen group inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 text-[15px] font-semibold shadow-md transition-[transform,opacity] duration-200 hover:-translate-y-0.5"
              >
                {t("home.hero.getStarted")}
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>

              <div className="glass-pill inline-flex h-12 items-center gap-3 rounded-full px-4 font-mono text-xs text-ink-2 sm:text-sm">
                <span className="select-all">pnpm create sextant my-saas --yes</span>
                <button
                  type="button"
                  onClick={copyCreateCommand}
                  aria-label="Copy create command"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-panel-2 px-2.5 py-1 font-sans text-xs font-medium text-ink-1 transition-colors hover:bg-panel"
                >
                  {copiedCli ? (
                    <>
                      <Check className="check-pop h-3.5 w-3.5 text-up" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Quiet secondary links (preserving E2E accessible contracts) */}
            <p className="rise stagger-3 mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-ink-3">
              {siteConfig.contact.github && (
                <a
                  href={siteConfig.contact.github}
                  data-template-action="source"
                  className="font-medium text-ink-2 underline decoration-border-strong underline-offset-4 transition-colors hover:text-ink-1"
                >
                  {t("home.hero.viewSource")}
                </a>
              )}
              <Link
                to="/signup"
                className="font-medium text-ink-2 underline decoration-border-strong underline-offset-4 transition-colors hover:text-ink-1"
              >
                Try the demo
              </Link>
              <Link
                to="/pricing"
                className="font-medium text-ink-2 underline decoration-border-strong underline-offset-4 transition-colors hover:text-ink-1"
              >
                Demo pricing
              </Link>
              <Link
                to="/login"
                className="font-medium text-ink-2 underline decoration-border-strong underline-offset-4 transition-colors hover:text-ink-1"
              >
                {t("home.hero.login")}
              </Link>
              <Link
                to="/docs/api"
                className="font-medium text-ink-2 underline decoration-border-strong underline-offset-4 transition-colors hover:text-ink-1"
              >
                API Explorer
              </Link>
              {siteConfig.content?.origin && (
                <a
                  href={`${siteConfig.content.origin}/guides/choose-sextant/`}
                  className="inline-flex items-center gap-1 font-medium text-ink-2 underline decoration-border-strong underline-offset-4 transition-colors hover:text-ink-1"
                >
                  Cloudflare SaaS starter guides <span aria-hidden="true">↗</span>
                </a>
              )}
            </p>

            <p className="rise stagger-3 mt-3 text-xs text-ink-3">{t("home.hero.badge")}</p>

            {/* Above-the-fold living interactive product workbench */}
            <HeroWorkbenchStage />
          </div>
        </section>

        {/* ── Verified Edge Primitives Strip ───────────────────────── */}
        <IntegrationEcosystemStrip />

        {/* ── Curved Dual-Worker Architecture Topology ─────────────── */}
        <DualWorkerFlow />

        {/* ── Interactive Bento Capabilities Showcase ────────────── */}
        <CapabilitiesShowcase />

        {/* ── Three Launch Presets Matrix ────────────────────────── */}
        <PresetLaunchMatrix />

        {/* ── Engineering & Production Proof Grid ────────────────── */}
        <EngineeringProofGrid />

        {/* ── Honest Comparison Table ────────────────────────────── */}
        <section className="scroll-float py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="display-type text-3xl font-bold text-ink-1 sm:text-4xl">
                How Sextant compares
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-2">
                An honest breakdown against commercial and open-source starter kits. Team workspaces
                and seat billing remain outside the default scope.
              </p>
            </div>

            <div className="glass-surface mt-8 overflow-hidden rounded-[26px]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-panel-2/60 text-[13px] font-semibold text-ink-2">
                      <th className="px-6 py-4">Starter</th>
                      <th className="px-5 py-4">License / Price</th>
                      <th className="px-5 py-4">Stack</th>
                      <th className="px-5 py-4">Content &amp; SEO</th>
                      <th className="px-5 py-4">Database</th>
                      <th className="px-6 py-4">Agent Ops &amp; API</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {COMPARISON_ROWS.map((row) => (
                      <tr
                        key={row.starter}
                        className={
                          row.highlight
                            ? "bg-accent-soft/60 font-medium text-ink-1"
                            : "text-ink-2 transition-colors hover:bg-panel-2/40"
                        }
                      >
                        <td className="px-6 py-4 font-semibold text-ink-1">{row.starter}</td>
                        <td className="px-5 py-4 tabular-nums">{row.license}</td>
                        <td className="px-5 py-4">{row.stack}</td>
                        <td className="px-5 py-4">{row.content}</td>
                        <td className="px-5 py-4">{row.database}</td>
                        <td className="px-6 py-4">{row.agentOps}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-8 grid gap-5 sm:grid-cols-3">
              {ADOPTION_NOTES.map((fact, idx) => (
                <article
                  key={fact.title}
                  className={`glass-surface flex flex-col justify-between rounded-[22px] p-6 transition-transform duration-200 hover:-translate-y-1 scroll-stagger-${idx + 1}`}
                >
                  <div>
                    <h3 className="text-lg font-semibold text-ink-1">{fact.title}</h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-ink-2">{fact.description}</p>
                  </div>
                  <Link
                    to={fact.to}
                    className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-1 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                  >
                    {fact.label} <ArrowRight className="h-4 w-4" />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── Smooth Native FAQ Accordion ────────────────────────── */}
        <section className="scroll-float py-20 sm:py-24">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <div className="mb-10 text-center">
              <h2 className="display-type text-3xl font-bold text-ink-1 sm:text-4xl">
                Frequently asked questions
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-2">
                Straight answers about Sextant&apos;s architecture, licensing, and trade-offs.
              </p>
            </div>
            <div className="space-y-3">
              {FAQ_ITEMS.map((item) => (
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
          </div>
        </section>

        {/* ── Sculpted Closing CTA Band ──────────────────────────── */}
        <section className="px-4 pb-20 sm:px-6 sm:pb-24">
          <div className="hero-band glass-surface relative mx-auto max-w-6xl overflow-hidden rounded-[32px] px-6 py-16 text-center sm:px-12 sm:py-20">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(65%_65%_at_50%_100%,var(--hb-glow-a),transparent_72%)]"
            />
            <div className="relative mx-auto max-w-2xl">
              <h2 className="display-type text-3xl font-bold text-ink-1 sm:text-4xl">
                Start from working code,{" "}
                <span className="font-editorial font-normal">not a tutorial</span>
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-ink-2">
                Scaffold a fresh Cloudflare SaaS and Astro content workspace in one command, with
                Better Auth, Stripe or Creem, R2, and D1 or PostgreSQL already wired.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  to="/docs"
                  data-template-action="setup"
                  className="hb-cta inline-flex h-12 items-center justify-center rounded-full px-7 text-[15px] font-semibold shadow-md transition-[transform,opacity] duration-200 hover:-translate-y-0.5"
                >
                  Create your project
                </Link>
                <Link
                  to="/signup"
                  className="hb-ghost inline-flex h-12 items-center justify-center rounded-full border px-7 text-[15px] font-medium transition-[transform,background-color] duration-200 hover:-translate-y-0.5"
                >
                  Try the demo
                </Link>
              </div>
              {siteConfig.widgets.waitlist && <WaitlistForm />}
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
              <Link
                key={link.to}
                to={link.to}
                className="transition-colors duration-150 hover:text-ink-1"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <SocialLinks />
        </div>
      </footer>
    </div>
  );
}

function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function join(e: React.FormEvent) {
    e.preventDefault();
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
    return <p className="mt-10 text-sm font-medium text-ink-1">You&apos;re on the waitlist.</p>;
  }

  return (
    <div className="mx-auto mt-10 max-w-md border-t border-border pt-8">
      <p className="text-sm text-ink-3">Follow template updates by email.</p>
      <form
        onSubmit={(e) => {
          void join(e);
        }}
        className="mt-4 flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor="template-updates-email" className="sr-only">
          Email address
        </label>
        <input
          id="template-updates-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="h-11 flex-1 rounded-full border border-border-strong bg-panel/80 px-4 text-sm text-ink-1 placeholder:text-ink-3 focus:border-accent-600 focus:ring-2 focus:ring-accent-600/20 focus:outline-none dark:focus:border-accent-500"
        />
        <button
          type="submit"
          disabled={state === "busy" || !email.trim()}
          className="hb-cta inline-flex h-11 cursor-pointer items-center justify-center rounded-full px-6 text-sm font-medium transition-opacity duration-150 disabled:opacity-50"
        >
          {state === "busy" ? "Joining…" : "Join waitlist"}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-down">{error}</p>}
    </div>
  );
}
