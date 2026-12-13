import {
  Check,
  Copy,
  CreditCard,
  Database,
  Globe2,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useState } from "react";

const ECOSYSTEM_PRIMITIVES = [
  "Cloudflare Workers",
  "TanStack Start + Hono",
  "D1 & Hyperdrive PostgreSQL",
  "Better Auth + Magic Link",
  "Stripe & Creem MoR",
  "Workers AI SSE Stream",
  "Private R2 Quotas",
  "Astro + Pagefind GEO",
] as const;

export interface ProofCardItem {
  category: string;
  headline: string;
  detail: string;
  evidence: string;
}

export const ENGINEERING_PROOF_CARDS: ProofCardItem[] = [
  {
    category: "Financial & Credit Safety",
    headline: "Atomic DB triggers prevent double charges and orphan holds",
    detail:
      "Every AI task and streaming chat turn reserves 1 integer credit inside the database transaction and automatically refunds on inference failure — across Stripe and Creem MoR.",
    evidence: "drizzle/0007_generation-tasks.sql · D1 & Postgres verified",
  },
  {
    category: "Zero-Leak Privacy & Typography",
    headline: "Self-hosted WOFF2 fonts and zero unconsented third-party calls",
    detail:
      "Subsetted Plus Jakarta Sans and Instrument Serif serve directly from Workers assets with CI-enforced DESIGN.md token guards and consent-gated analytics handoffs.",
    evidence: "pnpm check:design · 0 external font requests",
  },
  {
    category: "Decoupled Content Velocity",
    headline: "Publish SEO & GEO guides without redeploying your SaaS backend",
    detail:
      "The independent Astro Worker builds static guides, Pagefind search, RSS, and llms.txt on its own schedule while sharing your brand tokens and theme state.",
    evidence: "apps/content · CI import-boundary isolated",
  },
];

const LAUNCH_PRESETS = [
  {
    id: "free-tool",
    badge: "Acquisition Utility",
    title: "Free Tool Preset",
    command: "pnpm create sextant my-tool --preset free-tool",
    summary:
      "Ships Better Auth, SHA-256 API keys, and browser-native Canvas utilities (OG card, Logo monogram, 720p60 Video intro) without billing or AI overhead.",
    icon: Terminal,
  },
  {
    id: "subscription-saas",
    badge: "Recurring Revenue",
    title: "Subscription SaaS",
    command: "pnpm create sextant my-saas --preset subscription-saas",
    summary:
      "Enables recurring monthly/yearly plans via Stripe or Creem MoR, promotion codes, private R2 file storage with plan quotas, and admin account controls.",
    icon: CreditCard,
  },
  {
    id: "ai-credit",
    badge: "Full AI Stack",
    title: "AI Credit Workspace",
    command: "pnpm create sextant my-ai --preset ai-credit",
    summary:
      "Full stack with multi-turn SSE streaming chat, durable Workers AI image/speech/search jobs, integer credit packs, newsletter sync, and KV server caching.",
    icon: Sparkles,
  },
] as const;

/** Compact pill strip showcasing verified edge primitives without fabricated client logos. */
export function IntegrationEcosystemStrip() {
  return (
    <section aria-label="Integrated platform primitives" className="py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <p className="text-center font-mono text-[11px] font-semibold tracking-widest text-ink-3 uppercase">
          Built on verified edge primitives · Zero vendor lock-in wrappers
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {ECOSYSTEM_PRIMITIVES.map((item) => (
            <span
              key={item}
              className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-ink-2"
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-coral-500" />
              {item}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Reusable 3-column proof / testimonial grid. Ships with verifiable engineering
 * guarantees for the template storefront and gives downstream SaaS products a
 * structured card layout ready for real customer quotes.
 */
export function EngineeringProofGrid({
  heading = "Engineered for production audits",
  subheading = "Every subsystem is backed by deterministic unit, database-trigger, and Playwright acceptance contracts rather than decorative mockups.",
  items = ENGINEERING_PROOF_CARDS,
}: {
  heading?: string;
  subheading?: string;
  items?: ProofCardItem[];
}) {
  const icons = [ShieldCheck, Globe2, Database];
  return (
    <section className="scroll-float py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="display-type text-3xl font-bold text-ink-1 sm:text-4xl">{heading}</h2>
          <p className="mt-3 text-base leading-relaxed text-ink-2">{subheading}</p>
        </div>
        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {items.map((card, index) => {
            const Icon = icons[index % icons.length]!;
            return (
              <article
                key={card.headline}
                className="glass-surface flex flex-col justify-between rounded-[24px] p-6"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-coral-600 dark:text-coral-500">
                    <Icon className="h-4 w-4" />
                    <span>{card.category}</span>
                  </div>
                  <h3 className="display-type mt-3 text-lg font-bold text-ink-1">
                    {card.headline}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-2">{card.detail}</p>
                </div>
                <p className="mt-5 border-t border-border pt-3.5 font-mono text-[11px] text-ink-3">
                  {card.evidence}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Interactive 3-preset CLI blueprint cards for instant project scaffolding. */
export function PresetLaunchMatrix() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  function copyCmd(id: string, cmd: string) {
    void navigator.clipboard?.writeText(cmd);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  }

  return (
    <section className="scroll-float py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="display-type text-3xl font-bold text-ink-1 sm:text-4xl">
            Three launch presets,{" "}
            <span className="font-editorial font-normal">one clean codebase</span>
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-2">
            Disable unused modules cleanly at scaffold time. Disabled capabilities return 404 at the
            edge before authentication or database work runs.
          </p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {LAUNCH_PRESETS.map((preset) => {
            const Icon = preset.icon;
            const copied = copiedId === preset.id;
            return (
              <div
                key={preset.id}
                className="glass-surface flex flex-col justify-between rounded-[24px] p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-soft text-ink-1">
                      <Icon className="h-5 w-5 text-coral-500" />
                    </span>
                    <span className="rounded-full bg-panel-2 px-3 py-0.5 text-[11px] font-semibold text-ink-2 ring-1 ring-border">
                      {preset.badge}
                    </span>
                  </div>
                  <h3 className="display-type mt-4 text-lg font-bold text-ink-1">{preset.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{preset.summary}</p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 rounded-xl border border-border bg-[#0c0c0e] px-3 py-2 font-mono text-[11px] text-zinc-200">
                  <span className="truncate select-all">{preset.command}</span>
                  <button
                    type="button"
                    onClick={() => copyCmd(preset.id, preset.command)}
                    aria-label={`Copy ${preset.title} command`}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2 py-1 font-sans text-[11px] font-medium text-white transition-colors hover:bg-white/20"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
