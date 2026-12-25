# Sextant

**The open-source (MIT) Agent-Native SaaS starter for Cloudflare Workers — Dual-Plane Remote MCP, governed L3 approvals, TanStack Start + Hono, and an independent Astro SEO/GEO site.**

Ship accounts, Stripe + Paykeel global/Asia billing (Creem MoR, Alipay V3, WeChat Pay V3), FIFO expiring credits, R2 storage, Workers AI, D1 or PostgreSQL (Hyperdrive with 31-table full RLS parity), zero-CDN OpenAPI 3.1, and a governed `/admin` control plane — paired with a separate Astro content site that publishes and deploys without touching your app.

[![CI](https://github.com/AllureCurtain/sextant/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/AllureCurtain/sextant/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![npm create-sextant](https://img.shields.io/npm/v/create-sextant?label=create-sextant)](https://www.npmjs.com/package/create-sextant)

[Quickstart](#quickstart) · [Start Guide](START.md) · [Live SaaS Demo](https://sextant.785777.xyz) · [Live Guides Demo](https://guides.sextant.785777.xyz) · [Comparison](#how-sextant-compares) · [Documentation](docs/README.md) · [Changelog](CHANGELOG.md)

| SaaS App (`apps/saas`)                                                                                                      | Content Site (`apps/content`)                                                                                                      | Self-Hosted API Explorer (`/docs/api`)                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [![SaaS landing page with product navigation and signup actions](docs/assets/saas-preview.png)](https://sextant.785777.xyz) | [![Content homepage with topic navigation, guides and search](docs/assets/content-preview.png)](https://guides.sextant.785777.xyz) | [![Self-hosted OpenAPI 3.1.0 explorer with live cURL, TypeScript, CLI, and MCP code wells](docs/assets/api-docs-preview.png)](https://sextant.785777.xyz/docs/api) |

## Quickstart

Requires **Node 22.23.4+**, **Git**, and **pnpm 12.16.1** (`npm i -g pnpm@12.16.1`).

```bash
pnpm create sextant my-saas --yes
cd my-saas
pnpm dev:saas      # SaaS app at http://localhost:3000
pnpm dev:content   # Content site at http://localhost:4321 (run in a second terminal)
```

Local startup installs dependencies, generates a fresh auth secret, applies local D1 migrations, and uses a built-in test email provider — **no Cloudflare account or external API keys required** to explore locally.

### 3-minute local tour

Try four workflows immediately with zero cloud credentials:

1. **Sign up & inspect `/dashboard`** — create a local account at `http://localhost:3000/signup` (emails are captured by the built-in test mailbox), inspect FIFO credit lots, and try the streaming Workers AI playground.
2. **Explore live OpenAPI 3.1 & `/agent.md`** — open `http://localhost:3000/docs/api` for the zero-CDN interactive Try-It explorer, and inspect `http://localhost:3000/agent.md`.
3. **Inspect the CLI & governed `/admin` console** — run `pnpm admin --help` immediately with zero credentials; to unlock `/admin` locally, promote your local user in D1 (`role = 'admin'`), mint a scoped `sk_admin_*` key at `/admin/security/keys`, and run `SEXTANT_ADMIN_URL=http://localhost:3000 SEXTANT_ADMIN_KEY=sk_admin_... pnpm admin schema`.
4. **Browse the paired Astro guidebook** — open `http://localhost:4321` to inspect local guides, Pagefind search, `sitemap.xml`, and `llms.txt`.

Pick a focused starting preset when creating your project:

```bash
pnpm create sextant my-tool --preset free-tool           # Public tools + waitlist, minimal backend
pnpm create sextant my-app  --preset subscription-saas   # Auth, Stripe subscriptions, files, blog
pnpm create sextant my-ai   --preset ai-credit           # Full AI credit packs + Workers AI playground
```

See [Project Creation](docs/PROJECT-CREATION.md) for `--dry-run`, `--resume`, and custom branding flags.

> **Contributor note:** A plain `git clone` retains the template's demo configuration and deployment identifiers. Always use `pnpm create sextant` when starting a real product.

## Why Sextant?

- **Agent-Native Operations:** Dual-Plane Remote MCP (`/api/mcp` for product users and `/api/admin/mcp` for operators), modular `/admin/*` Governance Console with L3 human-in-the-loop approvals and side-by-side audit diffs, Commander-based `sextant-admin` CLI, Zod v4 zero-CDN OpenAPI 3.1.0 (`/docs/api`), and `/agent.md`.
- **Decoupled Product + Astro SEO/GEO:** `apps/saas` (TanStack Start + Hono) owns accounts, billing, and private data, while independent `apps/content` (Astro) owns guides, `llms.txt`, Pagefind search, RSS, sitemaps, and automatic 301 aliases — deploy either Worker without risking the other.
- **Production Commerce & Dual DB:** Choose Cloudflare D1 (SQLite) or PostgreSQL via Hyperdrive with 31-table full RLS parity behind one typed `AppStore` contract, backed by FIFO expiring credit lots, bounded `SXT-*` redemption codes, atomic R2 quota enforcement, durable Queues, and Stripe + Paykeel multi-provider global/Asia billing (Creem MoR, Alipay V3, WeChat Pay V3).
- **Zero-Tracking Optional Growth & MIT Ownership:** Local content and zero tracking by default. Opt into Ghost CMS import, consent-gated PostHog conversion tracking, Chatwoot/Crisp chat, or Cloudflare/GA4/Plausible/Umami analytics via config — all 100% MIT-licensed with 3-way reviewed upstream template updates (`pnpm project:update`) and zero vendor lock-in.

## How Sextant compares

| Starter                                                | License / Price   | Stack                         | Content & SEO                                              | Database                          | Agent Ops & API                                                       | Key Strength                                                            |
| ------------------------------------------------------ | ----------------- | ----------------------------- | ---------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Sextant**                                            | **MIT (Free)**    | TanStack Start + Hono + Astro | Dedicated Astro Worker (guides, Pagefind, RSS, `llms.txt`) | **D1 or PostgreSQL (Hyperdrive)** | **Governed `/admin/*` + L3 approvals + CLI + Dual MCP + OpenAPI 3.1** | Agent-native control plane + decoupled SEO/SaaS + dual DB + MIT license |
| [TanStarter](https://tanstarter.dev/)                  | Commercial ($199) | TanStack Start                | Content Collections inside SaaS app                        | D1 (Drizzle)                      | None built-in                                                         | Polished commercial kit with AI & multi-payment integrations            |
| [Saasflare](https://saasflare.dev/starter)             | MIT (Free)        | TanStack Web + Hono API       | Single web app                                             | D1 (oRPC + Alchemy)               | None built-in                                                         | Separate Web and API Workers                                            |
| [Makerkit Cloudflare](https://makerkit.dev/cloudflare) | Commercial        | React / Vite on Cloudflare    | Built-in marketing pages                                   | PostgreSQL (Hyperdrive)           | None built-in                                                         | Team workspaces & organizations out of the box                          |
| [Open SaaS](https://opensaas.sh/)                      | MIT (Free)        | Wasp (React + Node/Prisma)    | Integrated blog & docs                                     | PostgreSQL (Node server)          | None built-in                                                         | Mature batteries-included Wasp ecosystem (non-Workers)                  |

Read the sourced breakdown in [the starter selection guide](https://guides.sextant.785777.xyz/guides/choose-sextant/) and [TanStarter alignment notes](docs/archive/TANSTARTER-ALIGNMENT.md).

## What's included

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

## Make it yours

1. **Brand & capabilities:** Edit [`packages/site-config/src/site.ts`](packages/site-config/src/site.ts) for your app name, tagline, domains, navigation, and enabled modules.
2. **Plans & content:** Define pricing, plans, and credit packs (Stripe, Creem, Alipay, or WeChat Pay) in [`apps/saas/src/config/commerce.ts`](apps/saas/src/config/commerce.ts), and author guides in [`apps/content/src/data/publications.ts`](apps/content/src/data/publications.ts) (or connect Ghost).
3. **Provision & deploy:** Follow [Deployment Profiles](docs/DEPLOYMENT-PROFILES.md) and [Launch Configuration](docs/LAUNCH-CONFIGURATION.md) to provision Cloudflare resources, set custom domains, and switch Stripe from test mode to live mode.

## Validation

CI runs formatting, ESLint, license verification, workspace import-boundary checks, TypeScript checks, Vitest unit tests, Worker integration tests (D1 & PostgreSQL), and Playwright E2E acceptance suites.

```bash
pnpm format:check && pnpm lint && pnpm check:boundaries && pnpm typecheck && pnpm test && pnpm build
```

See [Start Guide](START.md), [Documentation Index](docs/README.md), [Operator Guide](docs/ADMIN.md), [CLI & MCP Guide](docs/MCP-CLI.md), and [docs/archive/](docs/archive/) for historical verification records.

## Contributing & License

Contributions are welcome — start with [CONTRIBUTING.md](CONTRIBUTING.md) and open an issue to align on scope before sending a PR. See [SUPPORT.md](SUPPORT.md) for help and [SECURITY.md](SECURITY.md) for vulnerability reports.

Licensed under [MIT](LICENSE). Third-party dependency notices are tracked in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
