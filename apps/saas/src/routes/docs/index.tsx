import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/docs/")({ component: DocsIndex });

const TOC = [
  { id: "quickstart", label: "Quickstart" },
  { id: "env-vars", label: "Environment variables" },
  { id: "structure", label: "Project structure" },
  { id: "troubleshooting", label: "Troubleshooting" },
];

const ENV_VARS: { name: string; required: boolean; description: string }[] = [
  { name: "BETTER_AUTH_SECRET", required: true, description: "Random secret for session signing" },
  {
    name: "PUBLIC_SITE_URL",
    required: true,
    description:
      "Public app URL, e.g. http://localhost:3000 — used for auth callbacks and email links",
  },
  {
    name: "DATABASE_PROVIDER",
    required: false,
    description: 'Database backend: "d1" (default) or "postgres" via Cloudflare Hyperdrive',
  },
  { name: "GOOGLE_CLIENT_ID", required: false, description: "Google OAuth client id" },
  { name: "GOOGLE_CLIENT_SECRET", required: false, description: "Google OAuth client secret" },
  { name: "GITHUB_CLIENT_ID", required: false, description: "GitHub OAuth client id" },
  { name: "GITHUB_CLIENT_SECRET", required: false, description: "GitHub OAuth client secret" },
  {
    name: "PAYMENT_PROVIDER",
    required: false,
    description:
      'Payment provider key: "stripe" (default), or Paykeel adapters "creem", "alipay", or "wechat"',
  },
  {
    name: "STRIPE_SECRET_KEY",
    required: false,
    description: "For Stripe billing: test-mode or live secret key",
  },
  {
    name: "STRIPE_WEBHOOK_SECRET",
    required: false,
    description: "For Stripe billing: webhook signing secret",
  },
  {
    name: "STRIPE_PRICE_ID",
    required: false,
    description: "For Stripe billing: price id for the Pro plan",
  },
  {
    name: "EMAIL_PROVIDER",
    required: false,
    description: 'Transactional email provider (default "resend"; also "cloudflare" or "test")',
  },
  {
    name: "RESEND_API_KEY",
    required: false,
    description: "Resend API key for transactional email",
  },
  {
    name: "SEXTANT_ADMIN_URL",
    required: false,
    description: "Target SaaS origin for the `pnpm admin` control-plane CLI",
  },
  {
    name: "SEXTANT_ADMIN_KEY",
    required: false,
    description: "Scoped `sk_admin_*` key for `pnpm admin` CLI and `/api/admin/mcp`",
  },
];

const TROUBLESHOOTING = [
  {
    title: "Google OAuth isn't working",
    body: "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .dev.vars, and add http://localhost:3000/api/auth/callback/google as an authorized redirect URI in the Google Cloud console. In production, use your deployed Worker's URL.",
  },
  {
    title: "Database not migrated",
    body: "Run `pnpm db:migrate:local` to apply migrations to the local D1 database. For the deployed database, run `pnpm db:migrate:remote` after setting the correct Cloudflare account.",
  },
  {
    title: "File uploads fail",
    body: "Check the displayed size, extension and quota limits first. For a binding failure, verify the selected project configuration and run the guided deployment setup against your own account.",
  },
  {
    title: "Stripe webhook not receiving events",
    body: "Use `stripe listen --forward-to localhost:3000/api/webhooks/stripe` in dev. The webhook secret printed by the CLI goes in .dev.vars as STRIPE_WEBHOOK_SECRET.",
  },
  {
    title: "Emails aren't sending",
    body: "Generated local projects use EMAIL_PROVIDER=test and a private local mailbox. Resend requires a valid key and sender; Cloudflare requires an onboarded sending domain and SEND_EMAIL binding. Missing delivery configuration fails the durable job; it never means a message was sent. Inspect readiness and the job state.",
  },
];

export function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="display-type scroll-mt-24 text-2xl font-bold text-ink-1">
      {children}
    </h2>
  );
}

export function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-[18px] border border-white/10 bg-[#0c0c0e] p-4 font-mono text-[13px] leading-relaxed text-zinc-200 shadow-sm">
      <code>{children}</code>
    </pre>
  );
}

export function DocsPageIntro({
  kicker,
  title,
  blurb,
}: {
  kicker: string;
  title: string;
  blurb: string;
}) {
  return (
    <div className="border-b border-border pb-7">
      <p className="label-caps text-coral-600 dark:text-coral-500">{kicker}</p>
      <h1 className="display-type mt-2.5 text-3xl font-extrabold text-ink-1 sm:text-4xl">
        {title}
      </h1>
      <p className="mt-3 text-base leading-relaxed text-ink-2">{blurb}</p>
    </div>
  );
}

function DocsIndex() {
  return (
    <div className="min-w-0 max-w-3xl">
      <DocsPageIntro
        kicker="Documentation"
        title="Get Sextant running"
        blurb="From a clean scaffold to an agent-native SaaS and Astro content site on Cloudflare Workers."
      />

      <p className="mt-6 text-sm leading-relaxed text-ink-2">
        Evaluate the template&apos;s architecture, optional services, costs and limitations in the{" "}
        <Link
          to="/about"
          className="font-medium text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
        >
          template overview
        </Link>
        . Creating your own project does not require a hosted demo account or subscription.
      </p>

      {/* Quickstart */}
      <section className="mt-12">
        <SectionHeading id="quickstart">Quickstart</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Use Node 22.23.4 or newer, Git, and the pnpm version declared in package.json. Local
          creation needs no cloud account. The scaffold installs dependencies, applies local D1
          migrations, generates a fresh signing secret, and enables a built-in test mailbox.
        </p>
        <div className="mt-5 space-y-5">
          <div>
            <p className="label-caps mb-2 text-ink-3">1. Scaffold your project</p>
            <Code>{`pnpm create sextant my-saas --yes
cd my-saas`}</Code>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-2">
              Pass <code className="font-mono text-xs">--preset</code> (
              <code className="font-mono text-xs">free-tool</code>,{" "}
              <code className="font-mono text-xs">subscription-saas</code>, or{" "}
              <code className="font-mono text-xs">ai-credit</code>) or{" "}
              <code className="font-mono text-xs">--payment</code> (
              <code className="font-mono text-xs">stripe|creem|alipay|wechat</code>) to tailor the
              generated repository. Source credentials and template git history are excluded.
            </p>
          </div>
          <div>
            <p className="label-caps mb-2 text-ink-3">2. Run both apps locally</p>
            <Code>{`# separate terminals, both in the new project root
pnpm dev:saas    # http://localhost:3000
pnpm dev:content # http://localhost:4321`}</Code>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-2">
              Sign up locally, then explore the self-hosted OpenAPI 3.1.0 explorer at{" "}
              <Link
                to="/docs/api"
                className="font-medium text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
              >
                /docs/api
              </Link>{" "}
              and machine discovery entrypoint at{" "}
              <code className="font-mono text-xs">/agent.md</code>. Customize{" "}
              <code className="font-mono text-xs">packages/site-config/src/site.ts</code> for brand
              and navigation defaults.
            </p>
          </div>
          <div>
            <p className="label-caps mb-2 text-ink-3">3. Inspect CLI &amp; pre-flight checks</p>
            <Code>{`pnpm admin --help   # Control-plane CLI for reports, mutations & L3 approvals
pnpm doctor         # Pre-flight check for config, auth, DB, and payment setup`}</Code>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-2">
              Run <code className="font-mono text-xs">pnpm admin --help</code> immediately with zero
              credentials, or mint a scoped <code className="font-mono text-xs">sk_admin_*</code>{" "}
              key in <code className="font-mono text-xs">/admin/security/keys</code> to query live
              reports and schemas.
            </p>
          </div>
          <div>
            <p className="label-caps mb-2 text-ink-3">4. Prepare deployment</p>
            <p className="text-sm leading-relaxed text-ink-2">
              Authenticate Cloudflare and follow the deployment guide with your account and
              workers.dev subdomain. Resource quotas, provider credentials and domain ownership
              remain setup requirements. Use{" "}
              <code className="font-mono text-xs">project:launch</code> for reviewed origins and
              GitHub deployment configuration; generated repositories keep deployment disabled
              initially.
            </p>
            <Link
              to="/docs/deployment"
              className="mt-2.5 inline-block text-sm font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
            >
              Deployment guide →
            </Link>
          </div>
        </div>
      </section>

      {/* Env vars */}
      <section className="mt-14">
        <SectionHeading id="env-vars">Environment variables</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Worker variables go in{" "}
          <code className="rounded-md border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-xs text-ink-1">
            apps/saas/.dev.vars
          </code>{" "}
          for local dev, and in{" "}
          <code className="rounded-md border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-xs text-ink-1">
            wrangler.jsonc
          </code>{" "}
          vars or Cloudflare secrets for production. Public browser build variables belong in the
          app-specific .env files; tooling credentials are supplied to the pnpm process. Follow
          docs/development.md and the example files for the complete list.
        </p>
        <div className="glass-surface mt-5 overflow-x-auto rounded-[20px]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-panel-2/65">
                <th className="px-4 py-3 text-left font-semibold text-ink-1">Variable</th>
                <th className="px-4 py-3 text-left font-semibold text-ink-1">Required</th>
                <th className="px-4 py-3 text-left font-semibold text-ink-1">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ENV_VARS.map((v) => (
                <tr key={v.name} className="transition-colors hover:bg-panel-2/40">
                  <td className="px-4 py-3 font-mono text-xs text-ink-1">{v.name}</td>
                  <td className="px-4 py-3">
                    {v.required ? (
                      <span className="rounded-full bg-coral-100 px-2.5 py-0.5 text-[11px] font-semibold text-coral-600 dark:text-coral-500">
                        required
                      </span>
                    ) : (
                      <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-ink-2">
                        optional
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-2">{v.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-5 flex flex-wrap gap-3">
          {TOC.filter((t) => t.id !== "quickstart").map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className="inline-flex items-center rounded-full border border-border bg-panel px-3.5 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:border-border-strong hover:text-ink-1"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* Structure */}
      <section className="mt-14">
        <SectionHeading id="structure">Project structure</SectionHeading>
        <div className="mt-5">
          <Code>{`sextant/
  apps/
    content/          # Astro SEO/GEO site (guides, Pagefind, llms.txt)
      src/data/       # publications.ts + keywords.ts
      src/pages/      # guide, topic, RSS, and sitemap routes
      src/lib/        # content pipeline & SEO helpers
    saas/             # TanStack Start SaaS app + Hono API
      src/routes/     # file-based UI routes (/docs/api, /admin/*)
      src/server/     # Hono API, Better Auth, Stripe/Paykeel, dual MCP
      src/db/         # Drizzle D1 + PostgreSQL schemas & migrations
      src/components/ # UI + site header
  packages/
    admin-cli/        # Commander-based sextant-admin CLI (pnpm admin)
    create-sextant/   # Published npm scaffold (pnpm create sextant)
    site-config/      # Shared brand identity, navigation & capability switches
    email/            # Resend / Cloudflare Email wrapper & HTML templates
    analytics/        # Optional browser analytics & consent handoff
    seo/              # Shared sitemap, robots, JSON-LD & llms.txt generators
    deploy/           # Deployment verification & discovery audit helpers
    deploy-cli/       # project:create, deploy:setup, launch & update workflows
  docs/               # DESIGN.md, ARCHITECTURE.md, ADMIN.md, MCP-CLI.md, development.md`}</Code>
        </div>
      </section>

      {/* Troubleshooting */}
      <section className="mt-14">
        <SectionHeading id="troubleshooting">Troubleshooting</SectionHeading>
        <div className="mt-5 space-y-3.5">
          {TROUBLESHOOTING.map((item) => (
            <div key={item.title} className="glass-surface rounded-[20px] p-5">
              <h3 className="text-[15px] font-semibold text-ink-1">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="glass-surface mt-12 rounded-[22px] p-6">
        <h3 className="text-[15px] font-semibold text-ink-1">Still stuck?</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          Open an issue on the tracker or check{" "}
          <Link
            to="/contact"
            className="font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
          >
            the contact page
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
