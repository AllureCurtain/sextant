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
  { name: "GOOGLE_CLIENT_ID", required: false, description: "Google OAuth client id" },
  { name: "GOOGLE_CLIENT_SECRET", required: false, description: "Google OAuth client secret" },
  {
    name: "STRIPE_SECRET_KEY",
    required: false,
    description: "For billing: Stripe test-mode secret key",
  },
  {
    name: "STRIPE_WEBHOOK_SECRET",
    required: false,
    description: "For billing: Stripe webhook signing secret",
  },
  {
    name: "STRIPE_PRICE_ID",
    required: false,
    description: "For billing: Stripe price id for the Pro plan",
  },
  {
    name: "PAYMENT_PROVIDER",
    required: false,
    description: 'Payment provider key (default "stripe")',
  },
  {
    name: "EMAIL_PROVIDER",
    required: false,
    description: 'Transactional email provider (default "resend"; also "cloudflare")',
  },
  {
    name: "RESEND_API_KEY",
    required: false,
    description: "Resend API key for transactional email",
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
    <h2 id={id} className="scroll-mt-24 text-2xl font-semibold tracking-tight text-ink-1">
      {children}
    </h2>
  );
}

export function Code({ children }: { children: string }) {
  // Fixed near-black surface + light ink so blocks read the same in both themes
  // (the app's neutral/accent ramps invert under `.dark`).
  return (
    <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#0f0e12] p-4 text-sm leading-relaxed text-[#e7e5e4]">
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
    <div>
      <p className="text-xs font-medium tracking-wide text-accent-700 uppercase">{kicker}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink-1 sm:text-4xl">{title}</h1>
      <p className="mt-3 text-ink-2">{blurb}</p>
    </div>
  );
}

function DocsIndex() {
  return (
    <div className="min-w-0 max-w-2xl">
      <DocsPageIntro
        kicker="Docs"
        title="Get Sextant running"
        blurb="From a clean clone to a deployed SaaS on Cloudflare Workers."
      />

      <p className="mt-6 text-sm leading-relaxed text-ink-2">
        Evaluate the template's architecture, optional services, costs and limitations in the{" "}
        <Link to="/about" className="text-accent-700 underline underline-offset-4">
          template overview
        </Link>
        . Creating your own project does not require a hosted demo account or subscription.
      </p>

      {/* Quickstart */}
      <section className="mt-14">
        <SectionHeading id="quickstart">Quickstart</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Use Node 22.23.4 or newer, Git, and the pnpm version declared in package.json. Local
          creation needs no cloud account. The creator installs dependencies, applies local D1
          migrations and generates a private signing secret.
        </p>
        <div className="mt-5 space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              1. Prepare the template
            </p>
            <Code>{`git clone https://github.com/AllureCurtain/sextant.git sextant-template
cd sextant-template
pnpm install --frozen-lockfile`}</Code>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              2. Create your project
            </p>
            <Code>{`pnpm project:create --target ../northstar --name northstar --brand "Northstar" --yes
cd ../northstar`}</Code>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">
              Read GETTING-STARTED.md in the new project. It has independent bindings and local
              state; source credentials and history are excluded. Add --git at creation for an
              independent initial commit. See docs/PROJECT-CREATION.md for resume and remote flags.
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              3. Run both apps
            </p>
            <Code>{`# separate terminals, both in the new project root
pnpm dev:saas    # http://localhost:3000
pnpm dev:content # http://localhost:4321`}</Code>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">
              Sign up locally, then customize packages/site-config/src/site.ts. Local mail stays
              private. Billing, hosted AI and external login require their provider configuration.
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-ink-3 uppercase">
              4. Prepare deployment
            </p>
            <p className="text-sm leading-relaxed text-ink-2">
              Authenticate Cloudflare and follow the deployment guide with your account and
              workers.dev subdomain. Resource quotas, provider credentials and domain ownership
              remain setup requirements. Use project:launch for reviewed origins and GitHub
              deployment configuration; generated repositories keep deployment disabled initially.
            </p>
            <Link to="/docs/deployment" className="mt-2 inline-block text-sm text-accent-700">
              Deployment guide
            </Link>
          </div>
        </div>
      </section>

      {/* Env vars */}
      <section className="mt-14">
        <SectionHeading id="env-vars">Environment variables</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Worker variables go in{" "}
          <code className="rounded bg-panel-2 px-1.5 py-0.5 text-xs font-mono text-ink-1">
            apps/saas/.dev.vars
          </code>{" "}
          for local dev, and in{" "}
          <code className="rounded bg-panel-2 px-1.5 py-0.5 text-xs font-mono text-ink-1">
            wrangler.jsonc
          </code>{" "}
          vars or Cloudflare secrets for production. Public browser build variables belong in the
          app-specific .env files; tooling credentials are supplied to the pnpm process. Follow
          docs/development.md and the example files for the complete list.
        </p>
        <div className="mt-5 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-panel-2">
                <th className="px-4 py-2.5 text-left font-medium text-ink-1">Variable</th>
                <th className="px-4 py-2.5 text-left font-medium text-ink-1">Required</th>
                <th className="px-4 py-2.5 text-left font-medium text-ink-1">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-panel">
              {ENV_VARS.map((v) => (
                <tr key={v.name}>
                  <td className="px-4 py-2.5 font-mono text-xs text-ink-1">{v.name}</td>
                  <td className="px-4 py-2.5">
                    {v.required ? (
                      <span className="rounded-full bg-coral-500/10 px-2 py-0.5 text-[11px] font-medium text-coral-600">
                        required
                      </span>
                    ) : (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-700">
                        optional
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-ink-2">{v.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-4 space-y-1.5">
          {TOC.filter((t) => t.id !== "quickstart").map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className="text-sm text-accent-700 transition-colors hover:text-accent-800"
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
    content/          # Astro content / GEO site
      src/pages/      # keyword + Q&A routes
      src/lib/        # content pipeline, SEO helpers
    saas/             # TanStack Start SaaS app
      src/routes/     # file-based routes
      src/server/     # Hono API, auth, Stripe
      src/db/         # Drizzle schema + migrations
      src/components/ # UI + site header
  packages/
    email/            # Resend wrapper + escaped HTML templates
    analytics/        # optional browser analytics adapters
    seo/              # shared SEO/GEO generators
    deploy/           # shared deploy scripts
    deploy-cli/       # create, update and launch workflows
    site-config/      # shared public identity and navigation
  docs/               # PLAN.md, development.md, decisions.md`}</Code>
        </div>
      </section>

      {/* Troubleshooting */}
      <section className="mt-14">
        <SectionHeading id="troubleshooting">Troubleshooting</SectionHeading>
        <div className="mt-5 space-y-4">
          {TROUBLESHOOTING.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-border bg-panel p-5 shadow-xs"
            >
              <h3 className="text-sm font-semibold tracking-tight text-ink-1">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-14 rounded-xl border border-border bg-panel p-6 shadow-xs">
        <h3 className="text-sm font-semibold tracking-tight text-ink-1">Still stuck?</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          Open an issue on the tracker or check{" "}
          <Link
            to="/contact"
            className="font-medium text-accent-700 transition-colors hover:text-accent-800"
          >
            the contact page
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
