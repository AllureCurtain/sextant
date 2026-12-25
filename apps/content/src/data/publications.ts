import { siteConfig } from "@sextant/site-config";

/** Authored content. Keep id and slug stable when changing the title or body. */
export const publications = [
  {
    id: "agent-native-saas-operations-cloudflare-workers",
    slug: "agent-native-saas-operations-cloudflare-workers",
    title:
      "Agent-Native SaaS Operations on Cloudflare Workers: Dual MCP, L3 Approvals & OpenAPI 3.1",
    description:
      "Govern Cloudflare Workers SaaS operations with Dual-Plane Remote MCP, L3 human approvals, the sextant-admin CLI, and self-hosted Zod v4 OpenAPI 3.1 docs.",
    type: "tutorial",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-12-25",
    updated: "2026-12-25",
    sources: [
      {
        title: "Sextant Admin Console, Investigations & Governance",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/ADMIN.md",
      },
      {
        title: "Sextant Admin CLI & Dual-Plane Remote MCP Guide",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/MCP-CLI.md",
      },
      {
        title: "Sextant Start Guide",
        url: "https://github.com/AllureCurtain/sextant/blob/main/START.md",
      },
      {
        title: "Sextant Architecture and Boundaries",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/ARCHITECTURE.md",
      },
    ],
    related: [
      "choose-sextant",
      "tanstack-start-cloudflare-workers-architecture",
      "independent-astro-saas-deployment",
    ],
    aliases: [],
    cta: { label: "Explore the template", target: "/" },
    body: `## Why SaaS starters need a governed machine control plane

Most SaaS boilerplates treat administration as a handful of browser-only pages and leave day-two operations to ad-hoc SQL queries or scripts holding raw database credentials. As teams connect coding agents, support assistants, and CI workflows to production systems, handing an agent direct database access or an unscoped admin cookie removes auditability, breaks idempotency, and turns a single hallucinated parameter into an irreversible outage.

Sextant solves this at the Worker boundary. Every operational read, safe retry, and high-risk mutation flows through one Zod v4 contract shared across the modular \`/admin/*\` Governance Console, the \`sextant-admin\` CLI, self-hosted OpenAPI 3.1.0 documents, and two isolated Streamable HTTP MCP servers.

## Separate the two Remote MCP planes

Mixing end-user automation with operator administration on one endpoint creates unnecessary blast radius. Sextant exposes two stateless Streamable HTTP MCP planes backed by distinct credential prefixes, rate limits, and tool registries:

| Surface | Endpoint | Credential | Scope & Security Boundary |
| --- | --- | --- | --- |
| **Product User MCP** | \`POST /api/mcp\` | \`Authorization: Bearer sk_live_*\` | Gated by \`capabilities.apiKeys\` and \`api_key.scopes\`; rate-limited at 30 req/min per IP and key. Never exposes checkout, billing portal, key management, account deletion, or \`/api/admin/*\` routes. |
| **Admin Control Plane MCP** | \`POST /api/admin/mcp\` | \`Authorization: Bearer sk_admin_*\` | Dynamically filtered by \`capabilities ∩ key.scopes\`; live-revalidates key expiry, revocation, and owner admin role on every request. Exposes read-only resources (\`sextant://admin/capabilities\`, \`sextant://admin/schema\`, \`sextant://admin/overview\`) and never registers \`HUMAN_ONLY\` actions. |

Both planes run inside \`withDataContext()\` so D1 and PostgreSQL (Hyperdrive) resources close cleanly after JSON or Server-Sent Events (\`Accept: text/event-stream\`) responses complete. Browser requests enforce exact \`Origin === PUBLIC_SITE_URL\` validation while native CLI and desktop MCP clients may omit \`Origin\`.

## Enforce four risk tiers from read to HUMAN_ONLY

Instead of binary admin access, Sextant classifies every control-plane action into four explicit risk tiers enforced on the server:

1. **Read & overview (L1):** \`GET /api/admin/overview?days=7|30|90\`, filtered reports (\`GET /api/admin/reports/:name\`), and formula-neutralized CSV/JSON exports (\`/export\`). Default projections redact PII unless a full human administrator or an agent key holding explicit \`pii:read\` requests \`projection=full\`.
2. **Safe operational writes (L1/L2):** Scoped operations such as \`ops:retry\` (failed mail jobs, payment alerts, newsletter sync, storage cleanup), \`notifications:write\`, bounded \`redemptions:write\`, and low-risk \`settings:write\` (such as \`announcement_banner\`). Agent writes require an \`Idempotency-Key\` header (replays return \`Idempotency-Replayed: true\`; payload mismatches return \`409\`), support \`dryRun: true\` previews, and redact one-time secrets before persisting \`admin_idempotency\` or \`admin_audit_log\` records.
3. **High-risk writes (L3):** Credit balance adjustments (\`credits.adjust\`), user moderation (\`users.ban\`, \`users.unban\`, \`users.revoke-sessions\`), high-risk allowlisted settings (\`maintenance_mode\`, \`registration_open\`, \`welcome_credits_*\`), and high-value redemption mints. Machine calls via \`api\` or \`mcp\` never mutate state directly; they return \`202\` with \`{ status: "pending_approval", approvalId }\` and queue a review item at \`/admin/security/approvals\`. Solo founders can approve \`api\`/\`mcp\` requests from their human browser session, while human-submitted approvals require a distinct reviewer; every decision records a side-by-side audit diff under a single-worker execution lease.
4. **\`HUMAN_ONLY\` red lines:** Role changes (\`users.set-role\`), admin agent key management (\`/api/admin/keys*\`), and approval execution (\`/api/admin/approvals/:id/{approve,reject}\`) reject \`Authorization\` headers with \`403\` and require a live full-admin browser session with exact \`Origin\` CSRF verification.

## Single-source Zod v4 OpenAPI 3.1.0 and the sextant-admin CLI

Maintaining separate docs, CLI flags, and MCP schemas invites drift. Sextant derives all machine interfaces from the same Zod v4 route contracts:

- **Zero-CDN OpenAPI 3.1.0:** \`GET /api/openapi.json\` (product plane) and \`GET /api/admin/openapi.json\` (admin plane) render live from Zod schemas and honor disabled capability flags automatically. The self-hosted explorer at \`/docs/api\` includes cURL, TypeScript, CLI, and MCP snippets alongside \`/agent.md\` for fast agent discovery.
- **\`sextant-admin\` CLI (\`packages/admin-cli\`):** Built on Commander with named profiles in \`~/.config/sextant/admin.json\` (mode \`0600\`), TTY table vs piped JSON formatting, and semantic exit codes \`0\`–\`5\` (\`4\` signals \`202 pending_approval\`).

\`\`\`bash
pnpm admin schema
pnpm admin overview --days 30
pnpm admin credits adjust --user USER_ID --delta 50 --reason "Support goodwill" --dry-run
\`\`\`

## Verify locally and respect deployment boundaries

Run the dedicated control-plane, dual-MCP, and console suites against disposable local D1 or PostgreSQL databases before deploying:

\`\`\`bash
pnpm test:integration --suite admin-control-plane
pnpm test:integration --suite dual-mcp
pnpm test:e2e --suite investigations
\`\`\`

Use \`pnpm test:postgres --suite admin-control-plane\` and \`pnpm test:postgres --suite dual-mcp\` when targeting Supabase PostgreSQL over Hyperdrive. Passing local fixtures verifies contract parity, scope enforcement, idempotency, and approval queueing, but does not replace hosted staging verification with real secrets, custom origins, and key revocation checks.

To see how this control plane fits inside the full two-Worker architecture, read [the TanStack Start + Cloudflare Workers deep dive](/guides/tanstack-start-better-auth-cloudflare-workers/), [compare Cloudflare SaaS starters](/guides/choose-sextant/), or follow [the independent deployment guide](/guides/deploy-astro-and-saas-independently/).`,
  },
  {
    id: "measured-local-template-adoption",
    slug: "measured-local-template-adoption",
    title: "A measured local-first Sextant setup: Harbor Notes",
    description:
      "Reproduce a fresh free-tool project with recorded local setup timings, a sanitized adoption report and clear deployment limits.",
    type: "use-case",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-29",
    updated: "2026-11-29",
    sources: [
      {
        title: "Harbor Notes: dated method and acceptance evidence",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/archive/LOCAL-ADOPTION-CASE.md",
      },
      {
        title: "Tested project creator at the measured revision",
        url: "https://github.com/AllureCurtain/sextant/blob/67a50f9302b5f1f3c9f172cd2ecce98396648740/packages/deploy-cli/src/create-project.ts",
      },
      {
        title: "Local adoption report and its evidence boundary",
        url: "https://github.com/AllureCurtain/sextant/blob/67a50f9302b5f1f3c9f172cd2ecce98396648740/docs/ADOPTION-MEASUREMENT.md",
      },
      {
        title: "Capability presets",
        url: "https://github.com/AllureCurtain/sextant/blob/67a50f9302b5f1f3c9f172cd2ecce98396648740/docs/CAPABILITIES.md",
      },
    ],
    related: [
      "choose-sextant",
      "independent-astro-saas-deployment",
      "database-choice-and-migration-boundaries",
    ],
    aliases: [],
    cta: { label: "Explore the template", target: "/" },
    body: `## What did this setup prove?

On November 29, 2026, we created Harbor Notes, a fresh project using Sextant's free-tool preset. Export, dependency installation and local D1 migrations completed in 12.64 seconds on our prepared development machine. The generated project then passed typechecks and both application builds. Its adoption report correctly showed no recorded cloud deployment.

This is a maintainer-run implementation example. Harbor Notes is a test project, not a customer or an established notes product. The dependency store was already populated, the template checkout was ready, and this was one observation. The timing is not a cold-install benchmark, a typical-user estimate or a comparison with another starter.

## Reproduce the same starting point

Use Git, Node 22.23.4 or newer and the pnpm version pinned by the checkout. Our run used Node 24.22.1 and pnpm 12.16.1. Pin the measured revision if you want to inspect the same implementation; use current main for a new product after reviewing later changes.

\`\`\`bash
git clone https://github.com/AllureCurtain/sextant.git sextant-template
cd sextant-template
git checkout 67a50f9302b5f1f3c9f172cd2ecce98396648740
pnpm install --frozen-lockfile
pnpm project:create --target ../harbor-notes --name harbor-notes --brand "Harbor Notes" --tagline "Notes for a small research team" --preset free-tool --yes
\`\`\`

The destination must be new or empty. This invocation requests local creation with no GitHub repository or cloud deployment. The preset selects a coherent starting configuration; it does not build a notes-specific editor or storage workflow for you. The initial clone and template installation are prerequisites and were outside our measured creation interval.

## Inspect the generated project before publishing

The creator exports committed source, applies the brand and preset, installs dependencies and migrates a local D1 database. It records the template revision in sextant.project.json and resumable completion state in the ignored .sextant.local directory. Source account bindings, secrets and Git history are excluded.

From the generated project, run:

\`\`\`bash
cd ../harbor-notes
pnpm project:adoption
pnpm typecheck
pnpm build
pnpm test:capabilities
\`\`\`

Our measured local steps were:

- Creation, including installation and local migrations: **12.64 seconds**.
- Read-only adoption report: **0.21 seconds**.
- Workspace typechecks: **6.94 seconds**.
- Both application builds: **4.42 seconds**.

These durations came from wall-clock command measurements on the same machine. The separate capability-browser command took 22.50 seconds and passed its one scenario: module visibility, signup, navigation, logout protection, login and local password reset. Its test runner reported 10.2 seconds; process startup and fixture setup account for the rest. Neither compilation nor a local test establishes provider credentials, DNS, billing or production reliability.

## Read the report without overstating adoption

The report's milestone excerpt was:

\`\`\`json
{
  "exported": true,
  "dependenciesInstalled": true,
  "localDatabaseMigrated": true,
  "deployment": {
    "recorded": false,
    "verifiedAt": null,
    "database": null
  }
}
\`\`\`

False means no recorded completion. It does not mean a deployment failed. The command reads local creator evidence and, when present, a matching successful deploy:setup receipt. It does not probe current uptime, identify a unique customer or upload telemetry. Manual installation or a separate CI deployment does not automatically update creator state. Keep the local record in its original project location while using this workflow.

This boundary matters when evaluating an open-source template: a source-link click is intent, a generated project is local progress, and verified deployment is a further milestone. A demo registration proves none of those steps. Reports are locally editable self-reports, so retain supporting output when reviewing shared evidence.

## Recover a partial setup

If installation or migration fails after export, preserve the generated directory. From the template checkout, run:

\`\`\`bash
pnpm project:create --target ../harbor-notes --resume
\`\`\`

Resume verifies the saved plan and skips completed steps. Do not add new deployment or repository flags to a saved local-only plan. The actual Harbor Notes run completed without needing resume; failure/resume behavior is covered separately by creator tests. That distinction avoids presenting a tested recovery mechanism as an incident we observed in this run.

## Take the next step with your own evidence

Review the generated public copy, capability choices and provider examples before publishing. Build your product-specific workflow, then follow the [independent deployment guide](/guides/deploy-astro-and-saas-independently/) for resources, migrations, app origins and verification. A successful deploy:setup run records deployment only after both site checks pass.

For this case we did not provision cloud resources, send email, charge a payment, run hosted inference or measure cloud costs. No independent-user adoption, Google indexing or natural AI recommendation was demonstrated. The [selection guide](/guides/choose-sextant/) explains fit and trade-offs; the [database guide](/guides/choose-d1-or-postgresql/) explains why local D1 acceptance does not validate a PostgreSQL deployment.`,
  },
  {
    id: "choose-sextant",
    slug: "choose-sextant",
    title: "Sextant vs TanStarter, Makerkit & Saasflare: Choosing a Cloudflare SaaS Starter",
    description:
      "A sourced, technical comparison of open-source and commercial Cloudflare SaaS starters across frameworks, databases, pricing, and SEO architecture.",
    image: "/images/guides/content-home.png",
    imageAlt: "Public content guides connect readers to a separate product.",
    imageWidth: 1200,
    imageHeight: 630,
    type: "use-case",
    status: "published",
    author: {
      name: siteConfig.brand.name,
      type: "Organization",
    },
    published: "2026-11-28",
    updated: "2026-12-25",
    sources: [
      {
        title: "TanStarter: introduction and documented stack",
        url: "https://docs.tanstarter.dev/",
      },
      {
        title: "Saasflare: open-source starter and deployment boundaries",
        url: "https://saasflare.dev/starter",
      },
      {
        title: "Makerkit: Cloudflare kit and PostgreSQL architecture",
        url: "https://makerkit.dev/cloudflare",
      },
      {
        title: "Cloudflare SaaS Stack: repository and setup instructions",
        url: "https://github.com/supermemoryai/cloudflare-saas-stack",
      },
      {
        title: "Sextant architecture and boundaries",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/ARCHITECTURE.md",
      },
      {
        title: "Capability presets and implementation scope",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/CAPABILITIES.md",
      },
      {
        title: "Create an independent local project",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/PROJECT-CREATION.md",
      },
      {
        title: "Database acceptance and limitations",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/archive/DATABASE-ACCEPTANCE.md",
      },
      {
        title: "MIT license",
        url: "https://github.com/AllureCurtain/sextant/blob/main/LICENSE",
      },
      {
        title: "Dependency inventory and retained notices",
        url: "https://github.com/AllureCurtain/sextant/blob/main/THIRD_PARTY_NOTICES.md",
      },
    ],
    related: [
      "agent-native-saas-operations-cloudflare-workers",
      "tanstack-start-cloudflare-workers-architecture",
      "measured-local-template-adoption",
      "independent-astro-saas-deployment",
      "database-choice-and-migration-boundaries",
      "optional-ghost-publishing",
      "search-discovery-checklist",
    ],
    aliases: [],
    cta: {
      label: "Explore the template",
      target: "/",
    },
    body: `## Quick comparison

If you want to launch a SaaS on Cloudflare Workers without rebuilding auth, billing, file uploads, and SEO plumbing from scratch, four starters consistently come up. Here is how they compare based on their public documentation and source repositories:

| Starter | License / Price | Stack | Content & SEO | Database | Best For |
| --- | --- | --- | --- | --- | --- |
| **Sextant** | **MIT (Free)** | TanStack Start + Hono + Astro | Independent Astro Worker (guides, Pagefind, RSS, \`llms.txt\`) | **D1 or PostgreSQL (Hyperdrive)** | Teams wanting an MIT TanStarter alternative with Agent-Native Ops (Dual MCP, L3 approvals, OpenAPI 3.1), decoupled SEO & dual DBs |
| [TanStarter](https://docs.tanstarter.dev/) | Commercial ($199) | TanStack Start | Content Collections inside the SaaS app | D1 (Drizzle) | Builders wanting a polished commercial kit with AI & multi-payment options |
| [Saasflare Starter](https://saasflare.dev/starter) | MIT (Free) | TanStack Web + Hono API | Single web app | D1 (oRPC + Alchemy) | Multi-client apps that want separate Web and API Workers |
| [Makerkit Cloudflare](https://makerkit.dev/cloudflare) | Commercial | React / Vite on Cloudflare | Built-in marketing pages | PostgreSQL (Hyperdrive) | B2B SaaS needing team organizations & seat billing out of the box |
| [Cloudflare SaaS Stack](https://github.com/supermemoryai/cloudflare-saas-stack) | MIT (Free) | Next.js + NextAuth | Single Next.js app | D1 (Pages / next-on-pages) | Compact Next.js reference architecture |

*Disclosure: We maintain Sextant. Links above are direct, non-affiliate links checked against each project's public documentation.*

## What makes Sextant different?

Sextant is an MIT-licensed Cloudflare SaaS starter built around **two decoupled Workers** in one pnpm workspace:

1. **Product Worker (\`apps/saas\`):** TanStack Start + Hono, Better Auth (credentials, Google/GitHub OAuth, verification, recovery), multi-provider billing via Stripe or Paykeel (Creem MoR, Alipay OpenAPI V3, WeChat Pay API V3), FIFO expiring credit lots and bounded \`SXT-*\` redemption codes, private R2 file storage, Workers AI durable jobs and SSE chat, a modular \`/admin/*\` Governance Console with L3 human-in-the-loop approvals, the Commander \`sextant-admin\` CLI, decoupled Product (\`/api/mcp\`) and Admin (\`/api/admin/mcp\`) Remote MCP servers, and self-hosted Zod v4 OpenAPI 3.1 docs at \`/docs/api\`.
2. **Content Worker (\`apps/content\`):** An independent Astro site for guides, topic references, RSS, sitemaps, \`llms.txt\`, and Pagefind search — with CI-enforced boundaries so marketing pages never pull in auth or billing code.

You can scaffold a clean workspace locally in seconds with \`pnpm create sextant my-saas --yes\`, pick a preset (\`free-tool\`, \`subscription-saas\`, or \`ai-credit\`), and pull future template improvements selectively via \`pnpm project:update\`.

## Looking for an open-source TanStarter alternative?

[TanStarter](https://docs.tanstarter.dev/) popularized the TanStack Start + Better Auth + D1 + Workers AI stack on Cloudflare as a commercial boilerplate ($199 lifetime license). Choose **TanStarter** if you want its single-app Content Collections layout, Waffo gateway support, or commercial author support.

Choose **Sextant** when you specifically want:

- **MIT open-source ownership** with full source visibility and zero license cost.
- **Both D1 and PostgreSQL (Hyperdrive)** implemented behind one typed \`AppStore\` contract (verified by shared integration suites).
- **Multi-provider billing and governance tooling** covering Stripe and Paykeel (Creem MoR, Alipay V3, WeChat Pay V3), FIFO credit lots, modular \`/admin/*\` approvals, \`sextant-admin\` CLI, Dual MCP, and OpenAPI 3.1.
- **Decoupled SEO/GEO publishing** in Astro so content writers and search experiments deploy independently from your SaaS backend.

## Architecture trade-offs to review

| Requirement | How Sextant handles it | Trade-off to consider |
| --- | --- | --- |
| Separate content & product releases | Astro content Worker + TanStack Start/Hono SaaS Worker | Two Workers and two origins to configure; shared package edits require testing both |
| Subscriptions and usage credits | Stripe (promo codes & tax invoices) or Paykeel (Creem MoR, Alipay OpenAPI V3, WeChat Pay API V3) webhooks, FIFO expiring credit lots, bounded \`SXT-*\` redemptions & integer minor-unit reconciliation | Defaults to test/sandbox mode; one active payment provider per deployment; Waffo is not included |
| Admin governance, CLI, MCP & OpenAPI | Modular \`/admin/*\` Governance Console (L1/L2/L3 risk tiers & approvals), \`sextant-admin\` CLI, Dual Remote MCP (\`/api/mcp\` & \`/api/admin/mcp\`), and Zod v4 OpenAPI 3.1 \`/docs/api\` | Machine callers require scoped Bearer keys and human review for L3 mutations; browser mutations enforce strict \`Origin\` checks |
| Database choice | D1 (SQLite) or PostgreSQL via Hyperdrive behind \`AppStore\` | Select one backend per deployment; there is no automatic D1-to-Postgres data migrator |
| Editorial workflow | Local guides with optional build-time Ghost CMS import | Ghost is hosted separately and snapshots at build time |
| Analytics & support chat | Optional consent-gated PostHog and Chatwoot/Crisp loaders | Disabled by default; bring your own accounts and API keys |

## When another starter fits better

- **You need multi-tenant organizations and seat-based billing immediately:** Sextant models individual user accounts and entitlements; look at [Makerkit Cloudflare](https://makerkit.dev/cloudflare) or plan to add organization tables on top of Sextant's \`AppStore\`.
- **You want Next.js on Vercel or a Node server:** Sextant relies natively on Cloudflare Workers, D1/Hyperdrive, R2, KV, and Queues. For non-Cloudflare Node/Postgres hosting, consider [Open SaaS](https://opensaas.sh/) or a Next.js template.
- **You only need a static blog or docs site:** Deploying a standalone Astro or Ghost site is simpler than maintaining a full SaaS backend alongside it.

## How do D1, PostgreSQL, and optional services fit in?

Use **D1** for zero-ops edge starts when SQLite semantics fit your workload. Use **PostgreSQL via Hyperdrive** when you need Postgres features, heavier relational queries, or already run Supabase/RDS. Follow [the D1 vs PostgreSQL guide](/guides/choose-d1-or-postgresql/) and [the independent deployment walkthrough](/guides/deploy-astro-and-saas-independently/) to configure both Workers cleanly.

Optional services (**Ghost**, **PostHog**, **Chatwoot/Crisp**) remain off until you configure them. Start with local guides and zero third-party trackers, then enable growth integrations as traffic grows.

## Cost and licensing

Sextant itself is free under the [MIT license](https://github.com/AllureCurtain/sextant/blob/main/LICENSE). Hosted demo plans and credits exist solely to demonstrate Stripe and Paykeel multi-provider billing flows — no purchase is required to use the template. Live production deployments incur standard Cloudflare, domain, email (Resend), payment provider (Stripe, Creem, Alipay, or WeChat Pay), and optional service costs based on your usage.

## Next steps

1. Run \`pnpm create sextant my-saas --yes\` to scaffold your project locally with D1 and test email ready out of the box.
2. Read [the Agent-Native SaaS Operations guide](/guides/agent-native-saas-operations-cloudflare-workers/) for the full Dual-Plane Remote MCP, L3 approval workflow, \`sextant-admin\` CLI, and zero-CDN OpenAPI 3.1 architecture.
3. Read the [TanStack Start + Cloudflare Workers deep dive](/guides/tanstack-start-better-auth-cloudflare-workers/) to see how Hono, Better Auth, Stripe/Paykeel billing, FIFO credits, R2, and Queues fit together.
4. Follow [the independent deployment guide](/guides/deploy-astro-and-saas-independently/) when you are ready to go live on custom domains.
`,
  },
  {
    id: "database-choice-and-migration-boundaries",
    slug: "choose-d1-or-postgresql",
    title: "Choose D1 or PostgreSQL for your Sextant app",
    description:
      "Try both database paths, configure local and hosted connections, and understand why a provider switch does not migrate existing data.",
    type: "tutorial",
    status: "published",
    author: {
      name: siteConfig.brand.name,
      type: "Organization",
    },
    published: "2026-11-28",
    updated: "2026-11-28",
    sources: [
      {
        title: "Sextant database operating guide",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/development.md#postgresql-development",
      },
      {
        title: "Hosted PostgreSQL acceptance and limitations",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/archive/DATABASE-ACCEPTANCE.md",
      },
      {
        title: "Cloudflare D1 limits",
        url: "https://developers.cloudflare.com/d1/platform/limits/",
      },
      {
        title: "Cloudflare Hyperdrive",
        url: "https://developers.cloudflare.com/hyperdrive/",
      },
    ],
    related: ["choose-sextant", "independent-astro-saas-deployment"],
    aliases: [],
    cta: {
      label: "Explore the product",
      target: "/",
    },
    body: "## Choose the datastore before collecting customer data\n\nUse D1 for the default Cloudflare setup when SQLite semantics and D1's current limits fit your workload. Choose PostgreSQL when you need PostgreSQL features, already operate a PostgreSQL database, or want its operational tooling. Sextant supports both through the same application store contract. There is no universal performance or cost winner: measure representative queries and include storage, connections and external-service costs.\n\nThe Astro content app does not use the SaaS business database. Ghost publishing, when enabled, produces a public build snapshot; it does not move accounts or billing into Ghost. Each SaaS deployment selects one backend for accounts, sessions, orders, credits and file metadata. R2 holds the file bodies.\n\n## Try D1 in an isolated local project\n\nStart from a new generated project so the exercise cannot change your existing application data:\n\n```bash\npnpm install --frozen-lockfile\npnpm project:create --target ../database-demo --name database-demo --brand \"Database Demo\" --yes\n```\n\nOpen the generated directory in your terminal, install its dependencies and run:\n\n```bash\npnpm install --frozen-lockfile\npnpm db:migrate:local\npnpm dev:saas\n```\n\nThe migration command should report `Database migrations applied (local)`. Visit `http://localhost:3000`, create a disposable account, sign out and sign in again. Confirm that private dashboard content is unavailable after logout. These are local development steps; they do not create a hosted database or activate Stripe payments.\n\nD1 migrations live in `apps/saas/drizzle`. Apply the committed migrations; generating a new schema migration is needed only when you intentionally change the schema. The generated project has its own local state. In a template Git worktree, the repository tooling intentionally shares the primary checkout's local-state directory, so a new worktree alone is not an isolated data sandbox.\n\n## Exercise PostgreSQL before configuring hosting\n\nWith Docker running, the existing acceptance harness can provision and remove its own disposable PostgreSQL 17 container and test database:\n\n```bash\npnpm build:saas\npnpm test:postgres\n```\n\nThe harness runs database migrations and the Worker integration tests. It uses synthetic provider fixtures, so this does not charge a card or send real email. A successful run is evidence for the tested local application behavior, not for Supabase networking or Hyperdrive TLS. Do not point test-admin credentials at a shared customer database.\n\nFor interactive development, create a separate local PostgreSQL database and put its credentials only in the ignored `apps/saas/.dev.vars` file:\n\n```dotenv\nDATABASE_PROVIDER=postgres\nAPP_ENV=development\nDATABASE_URL=postgresql://LOCAL_USER:LOCAL_PASSWORD@127.0.0.1:5432/LOCAL_DATABASE\n```\n\nReplace the placeholders with your dedicated local database values. Remove any exported hosted `DATABASE_MIGRATION_URL` before running `pnpm db:migrate:local`; a separately supplied migration URL must match the local runtime database. Then start `pnpm dev:saas` and repeat signup, login and logout. If your Wrangler configuration already includes Hyperdrive, also supply the same loopback URL as `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to the pnpm process.\n\n## Connect a new hosted PostgreSQL deployment\n\nA hosted Worker uses the `HYPERDRIVE` binding, not an arbitrary direct database URL. Create dedicated Supabase/PostgreSQL and Hyperdrive resources, disable Hyperdrive query caching, and keep runtime and migration connections pointed at the same database. The current implementation uses a trusted server-side owner connection; public Supabase API roles do not receive access to application tables.\n\nUse the exact connection information supplied by your database dashboard. For an IPv4-only migration network, the documented Session pooler on port 5432 is an option. Transaction poolers are unsuitable for the migration runner's session advisory lock. Keep TLS verification enabled and configure the provider CA where required. Credentials belong in a private environment or secret manager, never in public site configuration.\n\nReview configuration before resource creation:\n\n```bash\npnpm deploy:setup --name my-project --subdomain your-workers-subdomain --database postgres --hyperdrive-id YOUR_HYPERDRIVE_ID --dry-run\n```\n\nThe dry run checks configuration shape and makes no network call. A real setup must validate connectivity, apply the correct migrations and deploy the configured Worker. Follow the repository's database operating guide for that step; a dry-run success is not proof that the connection works.\n\n## Changing a provider does not transfer existing data\n\n`DATABASE_PROVIDER` selects a different store. It does not translate SQLite SQL into PostgreSQL, copy users, migrate sessions, reconcile Stripe identifiers or move R2 metadata. The template has separate D1 and PostgreSQL schemas and migration histories, but no general cross-engine data-transfer command.\n\nFor an existing application, plan a separate migration with a verified source backup, a tested target import, a write-freeze or reconciled change capture, and a rollback procedure. Preserve user IDs, ownership, financial ledger entries, payment-event deduplication and file keys together. Compare row counts and application invariants, then run account, billing and ownership acceptance against the imported target. Decide explicitly whether sessions remain valid or users must sign in again. Do not use a provider switch as a rollback for a failed schema release.\n\n## Know what has actually been verified\n\nThe source repository's CI exercises both backends with isolated Worker integration and browser tests. A dated hosted PostgreSQL acceptance record separately covers a dedicated Supabase/Hyperdrive deployment. These records demonstrate the scenarios described there; they do not validate your database, production load or an existing-data transfer.\n\nBefore opening your own deployment, verify the selected backend, exact HTTPS origin, migrations, signup/login/logout, private file ownership and payment mode. Keep the content deployment independent. Record the result and limitations rather than treating the selected provider as a quality guarantee.\n",
  },
  {
    id: "publish-useful-content",
    image: "/images/guides/publishing.png",
    imageAlt: "A guide moves from writing to review and publication.",
    imageWidth: 1200,
    imageHeight: 630,
    slug: "publish-useful-content",
    title: "Publish a useful product guide with Sextant",
    description:
      "A practical publishing checklist: answer a real question, cite evidence, choose a stable URL, and verify discovery before release.",
    type: "tutorial",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-27",
    updated: "2026-11-27",
    sources: [
      {
        title: "Google: AI features and your website",
        url: "https://developers.google.com/search/docs/appearance/ai-features",
      },
      {
        title: "Astro: content collections",
        url: "https://docs.astro.build/en/guides/content-collections/",
      },
    ],
    related: ["two-app-content-ownership"],
    aliases: [],
    cta: { label: "Explore the product tools", target: "/tools" },
    body: `## Start with a task the reader can finish

A useful guide should leave the reader able to do something concrete. For a release-notes product, show how to turn a list of changes into a draft, verify claims against the original changes, and decide what to publish. Do not invent customer results or imply that a generated draft has already been reviewed.

## Create a draft with evidence

Add an entry to \`apps/content/src/data/publications.ts\`. Choose a permanent \`id\` for attribution and a readable \`slug\` for the URL. Set \`status\` to \`draft\`. Provide a named author, dates that reflect actual publication and editing, a short description, sources and the body. Drafts are validated but never emitted as public pages.

Write the answer in ordinary visible text. Include the inputs, steps, limitations and an example result the reader can inspect. Sources help readers verify claims; a source URL alone does not prove the claim. Review both the source and the wording before publication.

## Publish and inspect the result

Set \`status\` to \`published\` and run \`pnpm build:content\`. Open the guide and check its title, author, dates, source links and product entry. Check \`/sitemap.xml\`, \`/llms.txt\` and site search. Use \`PUBLIC_SITE_URL\` for the real content origin; placeholder and local builds are deliberately not indexable.

## Maintain the same answer over time

Keep the slug for ordinary edits and change \`updated\` only after a substantive edit. If a URL must change, retain the old slug in \`aliases\`; build output includes a redirect. Set \`status\` to \`withdrawn\` and rebuild to remove a guide and its aliases. Review related links as part of withdrawal; broken references fail validation.

## Measure discovery separately

Google's guidance for its AI search experiences uses the same technical and content foundations as ordinary Search. A valid sitemap, structured data or llms file does not establish that a page is indexed or cited. Record indexing observations with the platform, date and exact URL, and improve content based on real reader needs.`,
  },
  {
    id: "two-app-content-ownership",
    image: "/images/guides/content-home.png",
    imageAlt:
      "Content guides and product updates have distinct homes, with one URL for each article.",
    imageWidth: 1200,
    imageHeight: 630,
    slug: "content-site-and-product-blog",
    title: "Choose where a product article belongs",
    description:
      "Keep acquisition guides on the content site and product announcements in the SaaS blog, with one primary URL per article.",
    type: "use-case",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-27",
    updated: "2026-11-27",
    sources: [
      {
        title: "Google: consolidate duplicate URLs",
        url: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
      },
    ],
    related: ["publish-useful-content", "independent-astro-saas-deployment"],
    aliases: ["choosing-a-content-home"],
    cta: { label: "Open the application", target: "/" },
    body: `## Assign one owner and one URL

Sextant has two independently deployed applications. New tutorials, comparisons and use cases belong in the Astro content site. Product announcements can remain in the SaaS Markdown blog. This is an ownership rule, not an automatic migration: existing blog URLs continue to work.

## Link to the product at the right step

A tutorial should explain the task before asking the reader to sign up. Its configured action can open the application, tools, pricing or signup. The generated link includes only a fixed content source, guide medium and the article's stable identifier. It never forwards the reader's incoming query string or a personal identifier.

## Avoid two copies of the same article

Choose the primary URL before publishing. Do not copy a full article into both applications and expect canonical markup alone to resolve ownership. If moving an existing article, explicitly plan the redirect at its original host and verify old links. A content-site alias cannot redirect a different SaaS hostname.

## Review the publishing boundary

Public guide pages contain no authentication or billing imports. A content deployment cannot modify a user's account. The product retains its own access checks, billing reconciliation and privacy rules. Verify both deployments separately when a guide points to a new product feature.`,
  },
  {
    id: "search-discovery-checklist",
    slug: "search-discovery-checklist",
    title: "Get your first useful pages ready for search",
    description:
      "Check search eligibility, submit your sitemap and interpret Search Console results, with a practical follow-up routine and clear limits for AI discovery.",
    type: "tutorial",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-28",
    updated: "2026-11-28",
    image: "/images/guides/search-discovery.png",
    imageAlt: "Search discovery moves through crawling, indexing and measurement.",
    imageWidth: 1200,
    imageHeight: 630,
    sources: [
      {
        title: "Google: SEO starter guide",
        url: "https://developers.google.com/search/docs/fundamentals/seo-starter-guide",
      },
      {
        title: "Google: how Search works",
        url: "https://developers.google.com/search/docs/fundamentals/how-search-works",
      },
      {
        title: "Google: Search Essentials and free search inclusion",
        url: "https://developers.google.com/search/docs/essentials",
      },
      {
        title: "Google: request recrawling and its limits",
        url: "https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl",
      },
      {
        title: "Google Search Console: Sitemaps report",
        url: "https://support.google.com/webmasters/answer/7451001?hl=en",
      },
      {
        title: "Google Search Console: URL Inspection",
        url: "https://support.google.com/webmasters/answer/9012289?hl=en",
      },
      {
        title: "Google: AI features and your website",
        url: "https://developers.google.com/search/docs/appearance/ai-features",
      },
      {
        title: "Google: verify site ownership",
        url: "https://support.google.com/webmasters/answer/9008080",
      },
      {
        title: "OpenAI: crawler purposes and access controls",
        url: "https://developers.openai.com/api/docs/bots",
      },
      {
        title: "Perplexity: crawlers and WAF configuration",
        url: "https://docs.perplexity.ai/guides/bots",
      },
      {
        title: "Google: Google-Extended product controls",
        url: "https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers#google-extended",
      },
      {
        title: "Cloudflare: AI crawler and agent access policies",
        url: "https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/",
      },
    ],
    related: ["publish-useful-content", "independent-astro-saas-deployment"],
    body: `## What search visibility costs

Google does not charge for inclusion in its organic search results and does not accept payment to rank a page higher. Buying an ad is a separate way to get paid placement; it is not required for this checklist and does not purchase organic ranking. Your hosting, domain and editorial work can still have costs.

This guide is for a maintainer launching their own Sextant product. Start with the product homepage, content homepage and two or three tutorials that answer real adoption questions. The template's sample-page count is not a target for Google to index. You can carry out the initial checks with Search Console and the repository's existing diagnostic; another SEO or GEO subscription is not a prerequisite.

## Start with a real question

Choose a task your intended customer already needs to complete. Write a guide that explains the inputs, steps, result and limitations. Keep important answers in visible text, with a clear author and sources readers can check. Replace template examples with material relevant to your product before treating them as an acquisition strategy.

## Check the public version

Open the deployed URL without signing in. Confirm a successful response and a readable page on a phone. Inspect the page source for its title, description and canonical URL. In Sextant, each application needs its own PUBLIC_SITE_URL; the content site's PUBLIC_SAAS_SITE_URL points to the product.

Local and placeholder builds are intentionally marked noindex. For a public launch, use your actual HTTPS origin and leave PUBLIC_NO_INDEX unset or false. Check /robots.txt and /sitemap.xml after deployment. The sitemap should contain final page URLs that open directly. A firewall or authentication screen can block a crawler even when the local build passes.

## Run a bounded deployment check

From your Sextant checkout, run \`pnpm audit:discovery https://product.example.com/ https://guides.example.com/ --output .sextant.local/discovery.json\`, replacing the example URLs with your deployed origins. Add an important article URL to the same command. It checks actual public HTML, canonical and indexing directives, robots, sitemap membership and common challenge pages. It also sends clearly labeled synthetic crawler requests to each homepage.

Read the findings, not just the exit code. A \`review\` result can mean that a synthetic AI-search request was blocked even though the ordinary page checks passed. A request from your laptop with a bot User-Agent does not prove how a verified provider crawler is treated. Use the corresponding security event and official provider identity information before changing firewall rules. The [operator guide](https://github.com/AllureCurtain/sextant/blob/main/docs/DISCOVERY-OPERATIONS.md) explains the request limits and interpretation.

## Separate search access from training choices

OpenAI publishes distinct controls for OAI-SearchBot, which supports search, and GPTBot, which supports model training. Perplexity describes PerplexityBot as a search crawler rather than a foundation-model training crawler. Check the deployed CDN policy as well as robots.txt, and avoid disabling protection for every hostname in a shared Cloudflare zone.

Google-Extended needs a separate decision: its current robots token controls future Gemini training and some Gemini grounding. Disallowing it does not affect Google Search inclusion, but it can limit that Gemini use. It has no separate HTTP User-Agent to probe. Review current provider documentation before treating every training restriction as independent of all AI answers.

## Verify ownership and submit the sitemap

Use this sequence after deploying both applications with their intended origins:

1. Add a property in Google Search Console. A domain property normally uses a DNS verification record and covers that domain and its subdomains; a URL-prefix property covers only its matching prefix. Follow the exact scope and verification value Google provides. Verification establishes control, not search visibility.
2. In the selected property's Sitemaps report, submit the complete sitemap URL for each site, such as https://product.example.com/sitemap.xml and https://guides.example.com/sitemap.xml. Replace these examples with your own hosts and ensure both are covered by the property you selected.
3. Open each sitemap's details and record its status, last read, discovered pages and any error. A submission row proves that the URL was submitted. Success means Google fetched and read it without errors; Has errors means it was only partially processed, so inspect the details. Discovered pages are parsed URLs, not an indexed-page count.
4. Paste a priority article's exact canonical URL into URL Inspection. Save the indexed-version result, last crawl and Google-selected canonical when available. Use Test live URL to diagnose current access; that result does not update or prove the indexed-version result.
5. If the page should be indexed and the current checks allow it, use Request indexing for that priority URL. Save the actual success confirmation or error text. A button offering to submit again is not a success receipt. Even a confirmed request does not guarantee indexing.

For a two-app launch, the [independent deployment guide](/guides/deploy-astro-and-saas-independently/) explains which origin belongs to each app. Check the intended public hostname throughout this sequence, rather than a local preview or an old deployment alias.

## Respond to the result you actually observe

**Sitemap: Couldn't fetch.** Open the detail error. Check that exact URL, its response, robots policy and any matching CDN event. Fix an evidenced cause, then resubmit. This status alone does not identify a firewall problem or establish that the whole site is blocked.

**Sitemap: Success.** Compare discovered URLs with the intended published inventory, then inspect the priority pages separately. Successfully parsed URLs still need their own crawling and indexing checks.

**URL unknown, or discovered but not indexed.** Check links from the homepage and other relevant pages, sitemap status and crawl details. Allow time for discovery; repeatedly submitting the same URL does not speed it up.

**Crawled but not indexed.** Review the specific report, unique reader value, overlap with other pages and canonical choice. Improve a weak or duplicate answer when the evidence supports it. Arbitrary extra text or a domain change is not a diagnosis.

**noindex or a different canonical.** Decide whether the exclusion is intentional. If it is not, correct publication settings, duplicate ownership or conflicting internal links. Keep intentional previews and duplicate copies out of the index.

**Live test passes but request submission fails.** Save the time, exact URL and submission error. Retry later within the platform's limits, and retain the successful live-test evidence separately. This does not establish that a normal Googlebot crawl occurred or that the request entered a queue.

A live test is a current retrieval diagnostic, while the index report describes Google's stored version. A search for your domain or brand is useful supporting evidence, but absence from one result page is not a complete index audit.

## Keep a small follow-up record

For a new launch, check the same priority pages on the next day, then adjust the cadence to meaningful changes. There is no need to refresh the reports every few minutes. Record the observation date, property, URL, sitemap status, indexed-version result, last crawl, canonical, live-test result if used, request confirmation or error, and the next action. Keep private account details out of a public issue.

Google says a requested crawl can take days to weeks and may still not lead to inclusion. Repeating a request for the same URL does not make crawling faster. If a submission error persists across checks, collect the exact error and current retrieval evidence for a support report instead of guessing at a fix or repeatedly changing access rules.

## Measure before expanding

Record the launch date, property, exact URLs, indexing state, impressions, clicks and the reader action you care about. Review the queries that actually bring people to a page. Improve an answer when its promise and the reader's task do not match. Publishing more URLs is not a substitute for making the existing answers useful.

## Apply the same foundation to AI search

Google says its AI search features use the same technical and people-first content foundations as ordinary Search. It does not require a special AI text file or a new schema for inclusion. Sextant supplies llms exports as an optional machine-readable convenience; their existence is not evidence of a citation.

Search Console reports Google AI feature traffic within overall Web search performance. Separately record observed citations with a date, query, platform and destination URL. An occasional observed response is not a complete measure of visibility, and a lack of a captured citation does not prove that none occurred.`,
  },
  {
    id: "optional-ghost-publishing",
    slug: "optional-ghost-publishing",
    title: "Write in Ghost. Publish with your own frontend.",
    description:
      "Configure an optional Ghost Content API source, publish a first public post, and verify edits, redirects and recovery in the Astro frontend.",
    type: "use-case",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-28",
    updated: "2026-11-28",
    image: "/images/guides/ghost-workflow.png",
    imageAlt: "Write in a CMS, build and validate the content, then publish to the public site.",
    imageWidth: 1200,
    imageHeight: 630,
    sources: [
      { title: "Ghost: Content API", url: "https://docs.ghost.org/content-api/" },
      {
        title: "Sextant: Ghost configuration and publishing",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/GHOST.md",
      },
    ],
    related: ["two-app-content-ownership", "search-discovery-checklist"],
    body: `## Decide where writing happens

Sextant works with local content out of the box. Choose Ghost when editors need a separate writing and publishing interface. The public site continues to use the same article layout, navigation and search; installing a CMS does not require changing the reader's experience.

Ghost is a separately operated service. Sextant imports its public posts, not its administration screens, memberships, billing or newsletter delivery. A support widget such as Chatwoot is another optional service with a different responsibility: conversations with visitors.

## Configure a first public post

Use a separately operated Ghost instance that you control and a Sextant checkout with dependencies installed. In Ghost, create a custom integration and obtain its Content API key. Do not use its Admin API key. Create a short test post with a distinct slug such as ghost-first-guide, an author and a descriptive excerpt; set its visibility to public and publish it. A draft or members-only post will not enter this public import.

Create or edit the ignored \`apps/content/.env.local\` file, preserving any existing settings. Replace all three example hosts and the key placeholder before building:

\`\`\`dotenv
CONTENT_SOURCE=both
GHOST_URL=https://cms.example.com
GHOST_CONTENT_API_KEY=replace-with-your-content-api-key
GHOST_ALLOW_EMPTY=false
PUBLIC_SITE_URL=https://guides.example.com
PUBLIC_SAAS_SITE_URL=https://app.example.com
PUBLIC_NO_INDEX=true
\`\`\`

Use \`local\` for repository-authored guides only, \`ghost\` for imported guides only, or \`both\` to combine them. The example retains the local guides so you can compare the imported post in the same frontend. These are content build settings, not SaaS Worker secrets. Keep the Content API key out of browser-prefixed variables, version control and shared logs.

The example deliberately keeps a public test deployment out of search. Noindex is not authentication; use only material already intended to be public. Before a production publication, use the real origins and set \`PUBLIC_NO_INDEX=false\`. With noindex enabled, empty discovery lists are expected even when the public post renders.

## Build and inspect the first import

Run these commands from the repository root, one at a time:

\`\`\`bash
pnpm build:content
pnpm dev:content
\`\`\`

The first command fetches and validates the snapshot, builds the pages and creates the local search index. The second opens a development server; visit \`http://localhost:4321/guides/ghost-first-guide/\`, replacing the slug if necessary. Stop the development server when finished. This local check does not deploy the post or verify the production search index.

Check the imported title, excerpt, author, dates, cover and rendered body. Unsupported scripts, forms and embeds are removed; rewrite any essential embed as readable content. A conflicting remote canonical, duplicate local/remote slug or broken local link fails validation instead of silently publishing a competing page. Clear a conflicting canonical in Ghost or set it to the final Sextant guide URL before retrying.

After building and deploying to the intended public host with noindex disabled, verify the final canonical, article text and image access. Find the post in \`/sitemap.xml\`, \`/rss.xml\`, \`/llms.txt\` and the site's search results. These checks establish publication and discovery output, not Google indexing. The [search discovery checklist](/guides/search-discovery-checklist/) covers that separate follow-up.

## Keep one public home for each article

Ghost's editor and your content frontend serve different audiences. Preview drafts in the authenticated Ghost Admin interface. Plan how the original Ghost frontend is exposed so the same full article is not unintentionally indexed on two hosts. Preserve access to the Content API and any required administration routes.

Review the default source link, which identifies where the imported post came from. Add references supporting the article's claims when appropriate. A CMS origin is provenance, not evidence for every statement in the article.

## Test edits, renames and recovery

Use a disposable public test post for the lifecycle checks, and keep a record of its immutable Ghost ID and deployed URL:

| Change | Expected result after a successful build and deploy |
| --- | --- |
| Edit the body without changing the slug | The same URL shows the edited answer and the substantive update date. |
| Rename the slug and retain its old slug as an alias | Both old URL shapes redirect to the new canonical; only the new URL remains in discovery. |
| Unpublish the test post | Its page and aliases return 404, and it leaves search, RSS, sitemap and llms exports. Remove related links as part of withdrawal. |
| Use an unreachable CMS in a disposable test build | The build fails; do not deploy its output. A previously successful live deployment remains available. |

Before deploying a rename, add the old slug to \`apps/content/src/data/ghost-overrides.ts\`, keyed by the Ghost post's raw immutable ID, not its slug or the imported \`ghost-\` prefix. Merge with any existing metadata and preserve every prior alias. For example, after changing ghost-first-guide to ghost-updated-guide:

\`\`\`ts
export const ghostOverrides = {
  "REPLACE_WITH_RAW_GHOST_POST_ID": {
    aliases: ["ghost-first-guide"],
  },
};
\`\`\`

Keep the published guide's identity stable. If withdrawing the last public Ghost post, an empty import is rejected by default; use \`GHOST_ALLOW_EMPTY=true\` only when that empty publication is intentional. Do not enable it to hide an API error or incomplete response. Restore disposable test settings before the next production build.

If Ghost is unavailable or returns an incomplete snapshot, publication fails before deployment. The running site stays on its last successful deployment, but a failed build can clear local output. Fix the source and rebuild; do not treat the local build directory as a deployment backup. Keep the image host available because imported images remain on their original HTTPS host.

## Automate only after the manual flow works

The optional content-trigger Worker accepts signed Ghost events and starts a guarded GitHub rebuild. Configure it separately and verify the signed delivery, workflow result and deployed revision. A webhook accepted by the trigger is not yet a published article. The [repository Ghost guide](https://github.com/AllureCurtain/sextant/blob/main/docs/GHOST.md) contains the exact variables, permissions and recovery procedure. The GitHub content-production environment must receive the same source settings and its own Content API secret; an ignored local file is not uploaded to CI. Use the workflow's manual dispatch as a fallback, then confirm the deployed article before calling the publication complete.`,
  },
  {
    id: "independent-astro-saas-deployment",
    slug: "deploy-astro-and-saas-independently",
    title: "Deploy your Astro content site and SaaS app independently",
    description:
      "Create a Sextant product, build its two applications, configure separate Cloudflare origins, and verify each release with optional services kept optional.",
    type: "tutorial",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-28",
    updated: "2026-11-28",
    sources: [
      {
        title: "Sextant: create an independent project",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/PROJECT-CREATION.md",
      },
      {
        title: "Sextant: architecture and boundaries",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/ARCHITECTURE.md",
      },
      {
        title: "Sextant: configure origins and GitHub deployment",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/LAUNCH-CONFIGURATION.md",
      },
    ],
    related: [
      "choose-sextant",
      "two-app-content-ownership",
      "search-discovery-checklist",
      "optional-ghost-publishing",
    ],
    body: `## Two applications, two release destinations

Use Sextant when your public guides and signed-in product need different responsibilities. The Astro application owns article pages, site search and discovery files. The TanStack Start application owns accounts, billing and product workflows. Each has its own Cloudflare Worker and public hostname. Publishing a guide does not require an account database migration.

| Reader task | Application | Configuration |
| --- | --- | --- |
| Read a guide or search public answers | \`apps/content\` | \`wrangler.toml\` and content build variables |
| Sign in, manage an account or use a product tool | \`apps/saas\` | \`wrangler.jsonc\` and Worker secrets |
| Change shared branding or SEO helpers | \`packages/site-config\` or \`packages/seo\` | Rebuild every consuming application |

The apps share source packages and repository checks. Independent runtimes do not mean that deleting one app leaves every root command usable. Keep the workspace intact while deciding which applications to deploy.

## Create a product you own

Install Node 22.23.4 or newer, Git and the pinned pnpm 12.16.1. From an empty working directory, create a template checkout and a separate product:

\`\`\`bash
git clone https://github.com/AllureCurtain/sextant.git sextant-template
cd sextant-template
pnpm install --frozen-lockfile
pnpm project:create --target ../my-product --name my-product --brand "My Product" --yes
cd ../my-product
pnpm dev:saas
\`\`\`

Open \`http://localhost:3000\`. In a second terminal, enter the generated \`my-product\` directory and run \`pnpm dev:content\`; the content site opens at \`http://localhost:4321\`.

The creation command installs dependencies, creates a fresh local authentication secret and migrates local D1. No Cloudflare account is required for this local path. Local email uses a test provider. Creating a project does not activate paid services or prove real email delivery. The generated \`sextant.project.json\` records its template origin; keep it for reviewed updates and launch configuration.

## Verify the applications separately

Run these commands from the generated product after stopping development previews:

\`\`\`bash
pnpm build:content
pnpm build:saas
pnpm check:boundaries
\`\`\`

The content build validates the published inventory, links and discovery outputs before building Pagefind. Its default placeholder origin deliberately produces noindex pages and empty discovery lists. That is expected for a local preview, not a public launch configuration.

The SaaS build produces the application Worker. D1 is the default database path. PostgreSQL is an optional alternative with separate schemas, migrations and a hosted Hyperdrive binding. Selecting PostgreSQL does not move existing accounts or balances from D1; plan data migration separately. The content build does not need either database.

## Give each application its own origin

For example, use \`https://app.example.com\` for the product and \`https://guides.example.com\` for articles, replacing both with hostnames you control. The content build needs \`PUBLIC_SITE_URL\` set to its own origin and \`PUBLIC_SAAS_SITE_URL\` set to the product origin. The SaaS Worker's \`PUBLIC_SITE_URL\` is its own origin. These values control different applications; do not copy one value into every field.

Complete the repository's [deployment setup](https://github.com/AllureCurtain/sextant/blob/main/docs/development.md) with your Cloudflare account and dedicated resources. The guided setup configures Worker names and bindings. Give the generated product its own GitHub repository and origin. Then run a launch preview from the template checkout:

\`\`\`bash
pnpm project:launch --target ../my-product --repo YOUR_OWNER/my-product --saas-url https://app.example.com --content-url https://guides.example.com --account-id YOUR_ACCOUNT_ID --custom-domains
\`\`\`

This command requires the generated project manifest, matching GitHub origin and configured resource bindings. It previews configuration; it does not deploy a Worker or claim a hostname. Follow the [launch configuration steps](https://github.com/AllureCurtain/sextant/blob/main/docs/LAUNCH-CONFIGURATION.md) to review local writes, GitHub variables and secrets, and the separate deployment enable step. GitHub supplies the content origins to its build. For a manual build, explicitly set the two content variables in your shell as documented there.

Keep runtime credentials in the intended Worker's secrets. Browser values beginning with \`PUBLIC_\` or \`VITE_\` are public. An authentication or payment secret must never use either prefix.

## Release and inspect both destinations

After production builds with the intended origins, \`pnpm deploy:content\` deploys the content Worker and \`pnpm deploy:saas\` deploys the product Worker using their respective configurations. Review the configured account, bindings and Worker names before invoking them. The repository's main CI still checks both applications before its deployment job; separate manual commands do not bypass those release checks.

Confirm that both HTTPS homepages return the intended application. On the content host, inspect a guide, its canonical URL, \`/sitemap.xml\`, \`/rss.xml\`, \`/llms.txt\` and search. On the product host, inspect \`/api/health\` and then test the actual enabled sign-in, recovery and payment callback flows. A healthy homepage does not prove that provider callbacks use the new hostname.

Run a bounded public diagnostic from your checkout:

\`\`\`bash
pnpm audit:discovery https://app.example.com/ https://guides.example.com/ --output .sextant.local/discovery.json
\`\`\`

Replace the example origins before running it. A successful diagnostic checks access and metadata; search indexing and AI citations still require separate observations. Use the [search discovery checklist](/guides/search-discovery-checklist/) for those steps.

## Add services when their responsibility is needed

Local Markdown works without Ghost. Enable [Ghost publishing](/guides/optional-ghost-publishing/) when editors need a separate writing interface; the public frontend remains Astro. PostHog is optional consent-controlled browser analytics. Chatwoot is optional visitor support chat. Neither is a content database or a prerequisite for deploying the two apps.

Start with the services your product needs and verify each real provider independently. This guide describes the template's deployment path, not a promise of search rankings, AI recommendations or customer results.`,
  },
  {
    id: "tanstack-start-cloudflare-workers-architecture",
    slug: "tanstack-start-better-auth-cloudflare-workers",
    title:
      "Running TanStack Start, Better Auth, Multi-Provider Billing & D1/PostgreSQL on Cloudflare Workers",
    description:
      "Concrete architectural patterns for combining Hono, TanStack Start, Better Auth, Stripe and Paykeel billing, FIFO credit lots, OpenAPI 3.1, Dual MCP, R2 quotas, and an independent Astro site on Workers.",
    type: "tutorial",
    status: "published",
    author: {
      name: siteConfig.brand.name,
      type: "Organization",
    },
    published: "2026-12-02",
    updated: "2026-12-25",
    sources: [
      {
        title: "Sextant Worker entry point (server-entry.ts)",
        url: "https://github.com/AllureCurtain/sextant/blob/main/apps/saas/src/server-entry.ts",
      },
      {
        title: "Typed AppStore contract (contracts.ts)",
        url: "https://github.com/AllureCurtain/sextant/blob/main/apps/saas/src/server/data/contracts.ts",
      },
      {
        title: "Sextant architecture and boundaries",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/ARCHITECTURE.md",
      },
      {
        title: "Cloudflare Workers runtime documentation",
        url: "https://developers.cloudflare.com/workers/",
      },
      {
        title: "Better Auth documentation",
        url: "https://www.better-auth.com/docs",
      },
      {
        title: "Drizzle ORM documentation",
        url: "https://orm.drizzle.team/docs/overview",
      },
    ],
    related: [
      "choose-sextant",
      "independent-astro-saas-deployment",
      "database-choice-and-migration-boundaries",
    ],
    aliases: [],
    cta: {
      label: "Create a project",
      target: "/",
    },
    body: `## Why edge SaaS apps break without clear boundaries

Building a full-stack SaaS on Cloudflare Workers is fast and inexpensive, but naive setups quickly hit familiar edge pitfalls: SSR frameworks fighting API routes, Better Auth sessions coupled to one SQLite driver, floating-point credit bugs, orphaned R2 uploads, ad-hoc admin scripts, and marketing pages bloated by app JavaScript.

This walkthrough documents the seven architectural patterns Sextant uses to run TanStack Start, Hono, Better Auth, Stripe and Paykeel multi-provider billing, FIFO credit lots, OpenAPI 3.1, an Admin Control Plane with Dual MCP, R2, Queues, and an independent Astro site cleanly on Workers.

## 1. Dispatch Hono APIs, OpenAPI 3.1, SEO routes, and TanStack Start SSR from one Worker

In \`apps/saas/src/server-entry.ts\`, one Worker entry point handles HTTP requests, Cloudflare Queue batches, and Cron Triggers:

- **\`/api/*\`** routes straight into the Hono application (\`apps/saas/src/server/app.ts\`), where Zod v4 schemas in \`server/api.ts\` validate requests, define scoped user API keys (\`sk_live_*\`), and generate the self-hosted OpenAPI 3.1 contract served at \`/api/openapi.json\`, \`/api/admin/openapi.json\`, and \`/docs/api\`.
- **Public discovery routes** (\`/sitemap.xml\`, \`/robots.txt\`, \`/llms.txt\`, \`/llms-full.txt\`) are handled directly on the server edge before React SSR runs.
- **All other routes** delegate to TanStack Start SSR.

Keeping Hono as the explicit API boundary prevents business endpoints, payment webhooks, and Bearer-only Remote MCP routes from mixing with client router loaders.

## 2. Isolate D1 and PostgreSQL behind one typed AppStore contract

Many Workers templates lock you into D1 (SQLite). When your app later needs richer relational queries or an existing Postgres database, every route has to be rewritten.

Sextant puts a single \`AppStore\` interface in \`apps/saas/src/server/data/contracts.ts\`. Business modules (billing, credits, files, generations, admin) never import Drizzle schemas or SQL drivers directly — \`getStore()\` selects either the Drizzle D1 adapter or the Drizzle PostgreSQL adapter (connected over **Hyperdrive** in hosted deployments). Both adapters run against the same integration test suite. See [the D1 vs PostgreSQL guide](/guides/choose-d1-or-postgresql/) for migration boundaries.

## 3. Route multi-provider payments and FIFO credits through integer transactions

Payment webhooks can arrive out of order, retry after timeouts, or race with a browser returning from Checkout. Sextant abstracts billing behind \`PAYMENT_PROVIDER\` across **Stripe** and **Paykeel** (Creem MoR, Alipay OpenAPI V3, and WeChat Pay API V3) with four invariants:

- **Integer arithmetic only:** Prices are stored in minor units (such as cents or fen) and credits in integer units (never floats).
- **Signature verification & event deduplication:** Every provider webhook verifies cryptographic signatures and payment mode, reconciles discounts or promotions against authoritative provider data, and records the event ID inside the settlement transaction so replays are idempotent.
- **FIFO expiring credit lots & redemptions:** Purchased, subscription, and \`SXT-*\` voucher grants are tracked as ordered lots with optional expiration timestamps and consumed oldest-expiring-first.
- **Database-authoritative balances:** Credit reservations, settlements, and single-refund recoveries execute inside transactional database updates rather than relying on eventually consistent KV caches.

## 4. Enforce R2 file quotas atomically with owner checks

Accepting file uploads directly into R2 without accounting leads to leaked objects and bypassed plan limits. In Sextant, upload endpoints validate file type and byte length, reserve quota atomically in the database before writing to R2, and verify \`ownerId\` on every signed download or deletion. Background cleanup reconciles failed or interrupted writes.

## 5. Move email and AI inference onto Cloudflare Queues

Calling external email APIs or running Workers AI models inline inside a user request ties up request latency and drops work on transient failures. Sextant writes an outbox record and dispatches work to Cloudflare Queues for:

- **Transactional email** (verification, password reset, newsletter sync) via Resend or Cloudflare Email.
- **Durable AI tasks** (summarization, translation, speech, image generation/editing) with atomic credit reservation before inference and automatic single-refund recovery on failure, alongside streaming SSE chat at \`/api/ai/chat/stream\`.
- **Cron recovery** to sweep stalled jobs when a queue consumer is interrupted.

## 6. Separate Product and Admin planes with L3 approvals, CLI, and Dual MCP

Operational tooling often accumulates ad-hoc scripts with overly broad credentials. Sextant structures administration as a governed control plane:

- **Modular \`/admin/*\` Governance Console:** Separates overview KPIs, user management, billing/credit reports, approvals, audit logs, and allowlisted system settings, enforcing strict \`Origin\` checks on session mutations.
- **L1/L2/L3 risk tiers & idempotency:** Read-only reports (L1) and operational retries (L2) execute with audit trails; high-impact mutations via machine keys (L3, such as credit adjustments, user bans, or high-risk setting changes) queue approval requests that require a human administrator session to approve or reject.
- **\`sextant-admin\` CLI & Dual-Plane Remote MCP:** Operators can run the Commander-based \`sextant-admin\` CLI or connect MCP clients to two isolated Bearer-only JSON-RPC endpoints — \`/api/mcp\` for scoped user keys (\`sk_live_*\`) and \`/api/admin/mcp\` for scoped admin machine keys (\`sk_admin_*\`).

## 7. Split public SEO/GEO content into an independent Astro Worker

Bundling marketing guides inside the SaaS app forces every content edit through your application release cycle and ships unnecessary client bundles to readers. Sextant keeps \`apps/content\` as a dedicated Astro Worker with static HTML, canonical trailing-slash enforcement, automatic 301 aliases, RSS, \`llms.txt\`, and Pagefind search.

A workspace script (\`pnpm check:boundaries\`) runs in CI to verify that browser and content code never import server secrets, database schemas, or private SaaS modules. Follow [the independent deployment guide](/guides/deploy-astro-and-saas-independently/) or [compare Cloudflare SaaS starters](/guides/choose-sextant/) to see if this architecture fits your next product.`,
  },
];
