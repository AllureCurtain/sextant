<div align="center">

<h1>Sextant</h1>

<p>
  <strong>The open-source (MIT) Agent-Native SaaS starter for Cloudflare Workers.</strong><br />
  Ship an edge SaaS app (TanStack Start + Hono + governed Agent Ops) paired with an independent Astro SEO/GEO site.
</p>

<p>
  <a href="https://github.com/AllureCurtain/sextant/actions/workflows/ci.yml"><img src="https://github.com/AllureCurtain/sextant/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://www.npmjs.com/package/create-sextant"><img src="https://img.shields.io/npm/v/create-sextant?label=create-sextant" alt="npm create-sextant" /></a>
</p>

<p>
  <a href="https://sextant.ofyao.com"><strong>Live SaaS Demo</strong></a> ·
  <a href="https://guides.sextant.ofyao.com"><strong>Live Guides</strong></a> ·
  <a href="https://sextant.ofyao.com/docs/api"><strong>API Explorer</strong></a> ·
  <a href="https://github.com/AllureCurtain/sextant/discussions"><strong>Discussions</strong></a>
</p>

<p>
  <a href="#quickstart">Quickstart</a> ·
  <a href="#agent-native-governance-in-15-seconds">Agent Ops</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#how-sextant-compares">Comparison</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

</div>

| SaaS Landing & Workbench (`apps/saas`)                                                                                                       | Agent Ops Control Plane & L3 Approvals (`/admin`)                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![SaaS landing page with product navigation and interactive workbench](docs/assets/saas-preview.png)](https://sextant.ofyao.com)            | [![Agent Ops control plane and L3 high-risk approval queue](docs/assets/agent-ops-preview.png)](https://sextant.ofyao.com)                                |
| **Independent Astro SEO/GEO Guidebook (`apps/content`)**                                                                                     | **Zero-CDN OpenAPI 3.1.0 Explorer (`/docs/api`)**                                                                                                         |
| [![Independent Astro SEO/GEO guidebook with topic navigation and search](docs/assets/content-preview.png)](https://guides.sextant.ofyao.com) | [![Zero-CDN OpenAPI 3.1.0 explorer with cURL, TypeScript, CLI, and MCP code wells](docs/assets/api-docs-preview.png)](https://sextant.ofyao.com/docs/api) |

## Quickstart

Requires **Node 22.23.4+**, **Git**, and `corepack enable` (activates the pinned `pnpm@12.16.1` automatically; alternatively install with `npm i -g pnpm@12.16.1`).

```bash
pnpm create sextant my-saas --yes
cd my-saas
pnpm dev
```

`pnpm dev` starts both Workers together — the SaaS app at `http://localhost:3000` and the Astro content site at `http://localhost:4321`. You can also run `pnpm dev:saas` and `pnpm dev:content` independently in separate terminals.

Local startup installs dependencies, generates a fresh auth secret, applies local D1 migrations, and uses a built-in test email provider — **no Cloudflare account or external API keys required** to explore locally.

`pnpm create sextant` uses npm’s `latest` tag. Check `npm view create-sextant@latest version templateRevision` before starting. To reproduce a published version, use `pnpm create sextant@X.Y.Z my-saas --yes` and compare `sextant.project.json` → `templateRevision` with the release commit. See the [version check and tagged checkout fallback](docs/PROJECT-CREATION.md#choose-a-version).

### Presets

Pick a focused starting preset when creating your project:

```bash
pnpm create sextant my-tool --preset free-tool           # Public tools + waitlist, minimal backend
pnpm create sextant my-app  --preset subscription-saas   # Auth, Stripe subscriptions, files, blog
pnpm create sextant my-ai   --preset ai-credit           # Full AI credit packs + Workers AI playground
```

See [Start Guide](START.md) and [Project Creation](docs/PROJECT-CREATION.md) for `--dry-run`, `--resume`, `--payment`, and custom branding flags.

Billing can offer Stripe, Creem, Alipay and WeChat Pay concurrently. Configure
`PAYMENT_PROVIDERS` and each channel's settings in the SaaS Worker. See
[Commerce](docs/COMMERCE.md#provider-selection-and-concurrent-checkout) for
product availability, CNY pricing and QR checkout.

<details>
<summary><strong>3-minute local tour (zero cloud credentials required)</strong></summary>

1. **Sign up & inspect `/dashboard`** — create a local account at `http://localhost:3000/signup` (emails are captured by the built-in test mailbox), inspect FIFO credit lots, and try the streaming Workers AI playground.
2. **Explore live OpenAPI 3.1 & `/agent.md`** — open `http://localhost:3000/docs/api` for the zero-CDN interactive Try-It explorer, and inspect `http://localhost:3000/agent.md`.
3. **Inspect the CLI & governed `/admin` console** — run `pnpm admin --help` immediately with zero credentials; to unlock `/admin` locally, promote your local user in D1 (`role = 'admin'`), mint a scoped `sk_admin_*` key at `/admin/security/keys`, and run `SEXTANT_ADMIN_URL=http://localhost:3000 SEXTANT_ADMIN_KEY=sk_admin_... pnpm admin schema`.
4. **Browse the paired Astro guidebook** — open `http://localhost:4321` to inspect local guides, Pagefind search, `sitemap.xml`, and `llms.txt`.

</details>

> **Contributor note:** A plain `git clone` retains the template's demo configuration and deployment identifiers. Always use `pnpm create sextant` when starting a real product.

## Agent-Native Governance in 15 Seconds

Sextant separates **end-user product automation** from **operator control-plane automation** so AI agents can ship real work without bypassing financial or security boundaries:

```mermaid
flowchart LR
  UserAgent["End-User Agent<br/>/api/mcp · sk_live_*"] -->|Scoped product tools| ProductAPI["Capability-Filtered<br/>Product API"]
  OpsAgent["Operator Agent<br/>/api/admin/mcp · sextant-admin CLI · sk_admin_*"] -->|Idempotency-Key & dryRun| Gate{"Risk Tier Gate"}
  Gate -->|"Read / L1-L2 Safe Write"| Exec["Execute & Audit"]
  Gate -->|"L3 High-Risk Write"| Queue["202 Pending Approval Queue<br/>/admin/security/approvals"]
  Queue -->|"Side-by-side diff"| Human["Human Full Admin<br/>Approve / Reject"]
  Gate -->|"HUMAN_ONLY Red Line"| Deny["403 Human Session Required<br/>(roles · admin keys · approvals)"]
```

- **Read & L1/L2 Safe Writes:** Agents inspect reports, retry jobs, update low-risk settings, or run `dryRun: true` previews with mandatory `Idempotency-Key` headers.
- **L3 High-Risk Writes:** Credit adjustments, user bans, session revocations, high-risk settings, and large redemption campaigns automatically queue as `202 pending_approval` until a human admin reviews the diff in `/admin`.
- **HUMAN_ONLY Red Lines:** Role promotions (`users.set-role`), `sk_admin_*` key management, and approval decisions always require an authenticated human browser session with same-origin CSRF protection.

See [Admin Console & Governance](docs/ADMIN.md) and [CLI & Dual-Plane MCP](docs/MCP-CLI.md) for the complete reference.

## Why Sextant?

- **Agent-Native Operations:** Dual-Plane Remote MCP (`/api/mcp` for product users and `/api/admin/mcp` for operators), modular `/admin/*` Governance Console with L3 human-in-the-loop approvals and side-by-side audit diffs, Commander-based `sextant-admin` CLI, Zod v4 zero-CDN OpenAPI 3.1.0 (`/docs/api`), and `/agent.md`.
- **Decoupled Product + Astro SEO/GEO:** `apps/saas` (TanStack Start + Hono) owns accounts, billing, and private data, while independent `apps/content` (Astro) owns guides, `llms.txt`, Pagefind search, RSS, sitemaps, and automatic 301 aliases — deploy either Worker without risking the other.
- **Production Commerce & Dual DB:** Choose Cloudflare D1 (SQLite) or PostgreSQL via Hyperdrive with 31-table full RLS parity behind one typed `AppStore` contract, backed by FIFO expiring credit lots, bounded `SXT-*` redemption codes, atomic R2 quota enforcement, durable Queues, and Stripe + Paykeel multi-provider global/Asia billing (Creem MoR, Alipay V3, WeChat Pay V3).
- **Zero-Tracking Optional Growth & MIT Ownership:** Local content and zero tracking by default. Opt into Ghost CMS import, consent-gated PostHog conversion tracking, Chatwoot/Crisp chat, or Cloudflare/GA4/Plausible/Umami analytics via config — all 100% MIT-licensed with 3-way reviewed upstream template updates (`pnpm project:update`) and zero vendor lock-in.

## How Sextant Compares

| Starter                                                | License / Price   | Stack                         | Content & SEO                                              | Database                          | Agent Ops & API                                                       | Key Strength                                                            |
| ------------------------------------------------------ | ----------------- | ----------------------------- | ---------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Sextant**                                            | **MIT (Free)**    | TanStack Start + Hono + Astro | Dedicated Astro Worker (guides, Pagefind, RSS, `llms.txt`) | **D1 or PostgreSQL (Hyperdrive)** | **Governed `/admin/*` + L3 approvals + CLI + Dual MCP + OpenAPI 3.1** | Agent-native control plane + decoupled SEO/SaaS + dual DB + MIT license |
| [TanStarter](https://tanstarter.dev/)                  | Commercial ($199) | TanStack Start                | Content Collections inside SaaS app                        | D1 (Drizzle)                      | None built-in                                                         | Polished commercial kit with AI & multi-payment integrations            |
| [Saasflare](https://saasflare.dev/starter)             | MIT (Free)        | TanStack Web + Hono API       | Single web app                                             | D1 (oRPC + Alchemy)               | None built-in                                                         | Separate Web and API Workers                                            |
| [Makerkit Cloudflare](https://makerkit.dev/cloudflare) | Commercial        | React / Vite on Cloudflare    | Built-in marketing pages                                   | PostgreSQL (Hyperdrive)           | None built-in                                                         | Team workspaces & organizations out of the box                          |
| [Open SaaS](https://opensaas.sh/)                      | MIT (Free)        | Wasp (React + Node/Prisma)    | Integrated blog & docs                                     | PostgreSQL (Node server)          | None built-in                                                         | Mature batteries-included Wasp ecosystem (non-Workers)                  |

Read the sourced breakdown in [the starter selection guide](https://guides.sextant.ofyao.com/guides/choose-sextant/) and [TanStarter alignment notes](docs/archive/TANSTARTER-ALIGNMENT.md).

## What's Included

| Area                       | Capabilities                                                                                                                                                                                                        | Guide                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| **Authentication & Admin** | Better Auth (email/password, **Magic Link**, Google & GitHub OAuth), verification, recovery, private avatars, admin outbox & storage panels                                                                         | [Development](docs/development.md)               |
| **Billing & Credits**      | **Stripe** (discounts, invoices) plus `paykeel`-backed **Creem MoR**, **Alipay V3**, & **WeChat Pay V3**, FIFO expiring **credit lots**, bounded `SXT-*` **redemption codes**, and refund-reconciled integer ledger | [Commerce](docs/COMMERCE.md)                     |
| **Admin Console**          | Modular `/admin/*` operations & governance console: live KPI charts, **L3 approval queue**, side-by-side audit diffs, scoped `sk_admin_*` keys, dynamic settings, and redemption campaigns                          | [Operator guide](docs/ADMIN.md)                  |
| **API, CLI & Dual MCP**    | Zod v4 **OpenAPI 3.1.0** (`/api/openapi.json`, `/api/admin/openapi.json`), self-hosted **`/docs/api`**, `/agent.md`, **`sextant-admin` CLI**, and decoupled Product (`/api/mcp`) + Admin (`/api/admin/mcp`) MCP     | [CLI & MCP](docs/MCP-CLI.md)                     |
| **Databases & Storage**    | Drizzle ORM on D1 or PostgreSQL (Hyperdrive), private R2 uploads with per-plan atomic quotas, cursor pagination, and admin cleanup sweeps                                                                           | [Storage](docs/STORAGE.md)                       |
| **AI & Free Tools**        | **Multi-turn SSE streaming chat** + durable Workers AI jobs (summary, translate, speech, image, search) + 3 browser tools incl. 720p60 Video                                                                        | [Capabilities](docs/CAPABILITIES.md)             |
| **Internationalization**   | Cookie-persisted `LocaleProvider` (`en`, `es`, `fr`), `<LocaleSwitcher />` widget, and `<slug>.<locale>.md` localized blog post resolution                                                                          | [Development](docs/development.md)               |
| **SEO / GEO Content Site** | Static Astro pages, validated publishing lifecycle, automatic 301 aliases, RSS, `sitemap.xml`, `robots.txt`, `llms.txt`, and Pagefind search                                                                        | [SEO and GEO](docs/SEO-GEO.md)                   |
| **Operations & CLI**       | Durable email/job queues, Cron recovery, `pnpm deploy:setup`, `pnpm project:launch`, and 3-way reviewed `pnpm project:update`                                                                                       | [Operations](docs/OPERATIONS.md)                 |
| **Optional Growth**        | Consent-controlled PostHog conversion handoff, build-time Ghost CMS import, Chatwoot/Crisp chat, IndexNow proofs                                                                                                    | [Growth Roadmap](docs/archive/GROWTH-ROADMAP.md) |

## Architecture

```mermaid
flowchart LR
  Reader[Readers and crawlers] --> Content["Content Worker · Astro"]
  Content -->|Product CTAs| SaaS["SaaS Worker · TanStack Start + Hono"]
  User[App users] --> SaaS
  Shared["Shared config, SEO & analytics packages"] -.-> Content
  Shared -.-> SaaS
  SaaS --> DB["D1 or PostgreSQL via Hyperdrive"]
  SaaS --> Services["R2 · KV · Queues · Workers AI"]
  Ghost["Optional Ghost CMS"] -.->|Build-time import| Content
```

```text
apps/
  content/             Astro content site, guides, Pagefind search, sitemap & llms.txt
  saas/                TanStack Start UI, Hono API, Better Auth, Stripe, R2 & Workers AI
packages/
  site-config/         Shared brand identity, navigation, SEO defaults & capability flags
  admin-cli/           Commander-based `sextant-admin` CLI for reports, mutations & L3 approvals
  seo/                 Sitemap, robots, JSON-LD & llms.txt generators
  analytics/           Browser analytics & consent-gated cross-origin handoff
  email/               Resend / Cloudflare Email wrapper & escaped templates
  deploy-cli/          project:create, deploy:setup, project:launch & project:update
  create-sextant/      Published npm CLI (`pnpm create sextant`)
  deploy/              Deployment verification & discovery audit helpers
  content-trigger/     Optional signed Ghost webhook Worker
  guides-search/       Optional hostname-scoped guide search Worker
  monitor/             Optional Durable Object alarm health monitor
```

Each app builds and deploys independently. See [Architecture and Boundaries](docs/ARCHITECTURE.md) for dependency rules enforced by `pnpm check:boundaries`.

## Make It Yours

Open `GETTING-STARTED.md` in the generated project. It shows how to replace the default homepage action, adapt the featured guide and verify a complete task on desktop and mobile.

1. **Brand & capabilities:** Edit [`packages/site-config/src/site.ts`](packages/site-config/src/site.ts) for your app name, tagline, domains, navigation, and enabled modules.
2. **Plans & content:** Define pricing, plans, and credit packs (Stripe, Creem, Alipay, or WeChat Pay) in [`apps/saas/src/config/commerce.ts`](apps/saas/src/config/commerce.ts), and author guides in [`apps/content/src/data/publications.ts`](apps/content/src/data/publications.ts) (or connect Ghost).
   On phone screens the guide header shortens long product names visually to keep the menu in view. The home link retains the full accessible name.
3. **Provision & deploy:** Follow [Deployment Profiles](docs/DEPLOYMENT-PROFILES.md) and [Launch Configuration](docs/LAUNCH-CONFIGURATION.md) to provision Cloudflare resources, set custom domains, and switch Stripe from test mode to live mode.

## Validation & Trust

CI runs formatting, type-aware ESLint, license and supply-chain verification, workspace import-boundary checks, TypeScript checks, Vitest unit tests, Worker integration tests (D1 & PostgreSQL), and Playwright E2E acceptance suites.

```bash
pnpm format:check && pnpm lint && pnpm check:licenses && pnpm check:boundaries && pnpm typecheck && pnpm test && pnpm build
```

- `pnpm test:growth:browser` runs [local browser checks](docs/development.md#testing) for consent and the guide-to-product journey. Generated projects skip the four Sextant storefront link cases.
- **Security & supply chain:** See [SECURITY.md](SECURITY.md) for private vulnerability reporting and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for dependency licenses and SHA-256 provenance of vendored `@paykeel/*` tarballs.
- **Documentation & evidence:** Start with [START.md](START.md), browse the [Documentation Index](docs/README.md), or inspect dated acceptance records in [docs/archive/](docs/archive/).

## Contributing & License

Contributions are welcome — start with [CONTRIBUTING.md](CONTRIBUTING.md) and open an issue to align on scope before sending a PR. See [SUPPORT.md](SUPPORT.md) for help and [SECURITY.md](SECURITY.md) for vulnerability reports.

Licensed under [MIT](LICENSE). Third-party dependency notices are tracked in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
