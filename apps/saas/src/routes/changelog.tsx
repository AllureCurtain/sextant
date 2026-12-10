import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "#/components/site-header";

export const Route = createFileRoute("/changelog")({ component: Changelog });

type Release = {
  version: string;
  date: string;
  entries: string[];
};

const RELEASES: Release[] = [
  {
    version: "0.2.0",
    date: "2026-11-14",
    entries: [
      "AI playground — Workers AI summarize, translate, chat, and image generation",
      "Blog, docs, changelog, and showcase pages",
      "Light/dark theme toggle persisted to localStorage",
      "Settings split into Profile / API Keys / Files / Usage tabs",
      "User profile: update name, change password, delete account",
      "Waitlist endpoint and homepage signup form",
      "OpenGraph + Twitter Card meta on all pages",
      "SiteHeader public nav expanded",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-11-01",
    entries: [
      "Initial scaffold: TanStack Start + Hono on Cloudflare Workers",
      "Better Auth with email/password and Google OAuth",
      "Stripe test-mode checkout, webhooks, billing portal",
      "Integer credit balances with a paywalled demo action",
      "API keys: sk_live_ + 32 hex, SHA-256 hashed, one-time reveal",
      "R2 file storage with per-user namespacing",
      "D1 + Drizzle migrations for users, entitlements, keys, files",
      "Admin console with user list and entitlement controls",
      "In-memory rate limiter with Cloudflare binding in prod",
    ],
  },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function Changelog() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-2xl flex-1 px-4 py-16 sm:px-6">
        <div className="mb-12">
          <h1 className="display-type rise text-3xl font-extrabold text-ink-1 sm:text-4xl">
            What&apos;s new
          </h1>
          <p className="rise stagger-1 mt-3 text-base leading-relaxed text-ink-2">
            Sample release entries for your product changelog. The versions and dates below are
            examples, not a published Sextant release history.
          </p>
        </div>
        <ol className="relative space-y-8 border-l border-border pl-8">
          {RELEASES.map((release) => (
            <li key={release.version} className="glass-surface relative rounded-[22px] p-6">
              <span
                aria-hidden="true"
                className="absolute top-7 -left-[39px] h-3.5 w-3.5 rounded-full border-2 border-page bg-coral-500"
              />
              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="display-type text-xl font-bold text-ink-1">
                  Example v{release.version}
                </h2>
                <time dateTime={release.date} className="text-xs font-medium text-ink-3">
                  {formatDate(release.date)}
                </time>
              </div>
              <ul className="mt-4 space-y-2.5">
                {release.entries.map((entry) => (
                  <li key={entry} className="flex items-start gap-2.5 text-sm text-ink-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-coral-500/80" />
                    {entry}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
