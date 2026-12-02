# Sextant

**A Cloudflare-native SaaS starter with an independent content site for SEO and GEO.**

Build your product with TanStack Start, Hono and Better Auth. Publish useful guides
with Astro. Deploy each app to its own Cloudflare Worker from one TypeScript monorepo.

[![CI](https://github.com/AllureCurtain/sextant/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/AllureCurtain/sextant/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Create a project](#quickstart) · [Documentation](docs/README.md) ·
[SaaS demo](https://sextant.785777.xyz) ·
[Content demo](https://guides.sextant.785777.xyz) ·
[Contribute](CONTRIBUTING.md)

| SaaS app                                                                                                                    | Content site                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [![SaaS landing page with product navigation and signup actions](docs/assets/saas-preview.png)](https://sextant.785777.xyz) | [![Content homepage with topic navigation, guides and search](docs/assets/content-preview.png)](https://guides.sextant.785777.xyz) |

Screenshots show the SaaS demo (November 27) and the redesigned content demo (November 28, 2026). Dashboard
figures in the landing illustration are sample data. The demos are shared previews;
use a local project for your own data and configuration.

## Why Sextant?

- **Product and content can evolve independently.** The SaaS app owns accounts,
  billing and private data. The content site owns public acquisition guides and
  search. Shared packages provide branding, analytics and SEO helpers.
- **Start with the product you need.** Choose a free tool, subscription SaaS or
  AI-credit preset. Export an independent project with fresh local resources,
  then review future template updates without inheriting template history.
- **Use Cloudflare as the runtime.** Workers, R2, KV, Queues and optional Cron
  recovery work together. Choose D1 or PostgreSQL through Hyperdrive.
- **Keep growth services optional.** PostHog, Ghost and Chatwoot have documented
  integration paths. [Template adoption measurement](docs/ADOPTION-MEASUREMENT.md) separates
  consented source/setup clicks from local creation and deployment evidence.
  Local content and disabled browser analytics/chat are the defaults.

The source is MIT licensed. Third-party packages retain their own licenses; see
[notices and the current review](THIRD_PARTY_NOTICES.md). Hosting and external providers have their own quotas
and costs. See the [Open SaaS comparison](docs/OPEN-SAAS-COMPARISON.md) for deliberate
stack differences and the scope of the comparison.

## What's included

| Area           | Included                                                                                                    | Guide                                        |
| -------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Accounts       | Better Auth, email/password, optional Google/GitHub, verification, recovery, account lifecycle and admin    | [Development](docs/development.md)           |
| Billing        | Stripe subscriptions and credit packs, integer credit ledger, signed webhooks, reconciliation and refunds   | [Commerce](docs/COMMERCE.md)                 |
| Data and files | D1 or PostgreSQL, private R2 files, plan limits and recovery                                                | [Storage](docs/STORAGE.md)                   |
| AI examples    | Durable owner-scoped tasks, text, image, speech and source-search examples; provider configuration required | [AI acceptance](docs/AI-ACCEPTANCE.md)       |
| Public content | Responsive guidebook, article outlines, validated publishing, RSS and Pagefind search                       | [Publishing](docs/CONTENT-PUBLISHING.md)     |
| SEO / GEO      | Canonical URLs, share images, sitemap/robots, structured data, llms exports and deployed audits             | [SEO / GEO](docs/SEO-GEO.md)                 |
| Operations     | Queued email/jobs, optional scheduled recovery, readiness probes and backup/restore drills                  | [Operations](docs/OPERATIONS.md)             |
| Adoption       | Guided project creation, public branding, capability presets, deployment profiles and reviewed updates      | [Create a project](docs/PROJECT-CREATION.md) |

Accounts and sessions use the selected SaaS database; the public content app has no
business database. Stripe defaults to test mode. Follow the explicit
[production payment setup](docs/PAYMENT-MODES.md) before accepting real payments.

Optional providers are configured explicitly:

| Integration                                    | Purpose                                                                | Default       |
| ---------------------------------------------- | ---------------------------------------------------------------------- | ------------- |
| [PostHog](docs/POSTHOG.md)                     | Consent-controlled product conversion events and funnels               | Off           |
| [Ghost](docs/GHOST.md)                         | Import public CMS posts during builds; optional signed rebuild trigger | Local content |
| [Chatwoot or Crisp](docs/CHAT.md)              | Support chat bubble connected to an external inbox                     | Off           |
| [Browser analytics](docs/BROWSER-ANALYTICS.md) | Cloudflare Web Analytics, GA4, Umami, Plausible or Clarity             | Off           |

The topic reference keeps short answers together and preserves old question URLs
with permanent redirects. See the [D1/PostgreSQL guide](https://guides.sextant.785777.xyz/guides/choose-d1-or-postgresql/)
for a concrete database adoption workflow and migration boundaries.

Optional [discovery tools](docs/DISCOVERY-TOOLS.md) cover Bing reporting, manual
IndexNow notifications and external site audits. IndexNow ownership proofs are
prepared after builds only when configured; no auditing service is a template dependency.

The SaaS [blog](docs/BLOG.md) serves its first page directly at `/blog`; numbered
pages have canonical URLs matching their content so later articles remain discoverable.

An optional external [BeatGEO workbench](docs/DISCOVERY-OPERATIONS.md) supports
operator-run question tracking; it is not a template runtime dependency.

Start with the [template selection guide](https://guides.sextant.785777.xyz/guides/choose-sextant/)
for fit, limitations, operating costs, optional services and a dated comparison
with alternative Cloudflare starters. Its method and primary sources are visible;
the [acquisition review](docs/ACQUISITION-REVIEW.md) maps search intent to existing pages. The reference
homepage leads to project creation and source code; its account, plans and credit
flows are labeled as demos. No demo subscription is required to adopt the template.
Product-mode homepages keep their own signup and pricing flow.

Homepage authentication/database badges and the billing helper use the secondary
text color so their small text remains readable against the feature-card panels.

Ghost manages publishing; Chatwoot provides support conversations. Neither service
becomes an embedded admin application or is automatically hosted by Sextant.

## Quickstart

Install **Node 22.23.4 or newer**, Git, and **pnpm 12.16.1** (pinned in
[`package.json`](package.json)). If needed, install pnpm with
`npm install --global pnpm@12.16.1`.

The standalone launcher accepts a directory and the same creator flags. After its first npm release, use `pnpm create sextant my-product --yes`. The checkout workflow is available now:

```bash
git clone https://github.com/AllureCurtain/sextant.git sextant-template
cd sextant-template
pnpm install --frozen-lockfile
pnpm project:create --target ../my-product --name my-product --brand "My Product" --yes
cd ../my-product
pnpm dev:saas
```

Open `http://localhost:3000`. In a second terminal, run `pnpm dev:content` from
`my-product` and open `http://localhost:4321`.

Creation installs dependencies, creates a fresh auth secret and migrates local D1.
Local email uses a test provider. No cloud account or external service key is
required for this local start. Payments, hosted AI and external login providers
need their own configuration before use.

Add `--preset free-tool`, `--preset subscription-saas` or `--preset ai-credit`
to the creation command to select a focused product. Without a preset, it exports
the full demonstration. `--dry-run` previews creation; `--resume` continues an
interrupted run. See [project creation](docs/PROJECT-CREATION.md) for all flags.

Use the creator for a new product: it resets the template's deployment bindings
and identity. A plain clone or fork is a contributor checkout and retains those
public configuration files. Do not deploy it to your account unchanged.

The content hub includes a practical [independent Astro and SaaS deployment guide](https://guides.sextant.785777.xyz/guides/deploy-astro-and-saas-independently/), covering separate builds, origins, releases and optional services. Follow the [search discovery checklist](https://guides.sextant.785777.xyz/guides/search-discovery-checklist/) for Search Console submission and status follow-up, or the [optional Ghost walkthrough](https://guides.sextant.785777.xyz/guides/optional-ghost-publishing/) for a first public import and lifecycle checks.

## Make it yours

1. Edit [`packages/site-config/src/site.ts`](packages/site-config/src/site.ts) for
   branding, navigation, capabilities and SEO defaults. The SaaS homepage title uses
   your brand name and tagline in the browser and social previews. The default homepage footer
   links to Privacy, Terms and Cookies. Review example content,
   images, pricing and legal copy for your product.
2. Configure plans in [`apps/saas/src/config/commerce.ts`](apps/saas/src/config/commerce.ts)
   and publish guides in [`apps/content/src/data/publications.ts`](apps/content/src/data/publications.ts).
3. Follow [deployment profiles](docs/DEPLOYMENT-PROFILES.md) and
   [launch configuration](docs/LAUNCH-CONFIGURATION.md) to provision your resources,
   set both public origins and configure GitHub deployment. Stripe starts in test
   mode; new exports start with Cron recovery paused.
4. Use [template updates](docs/TEMPLATE-UPDATES.md) to prepare a reviewable update
   bundle when you adopt a newer Sextant revision.

A [measured local setup case](docs/LOCAL-ADOPTION-CASE.md) records a fresh free-tool project, warm-cache timings and the boundary between local acceptance and cloud deployment.

## Architecture

```mermaid
flowchart LR
  Reader[Readers and crawlers] --> Content["Content Worker · Astro"]
  Content -->|Public product links| SaaS["SaaS Worker · TanStack Start + Hono"]
  User[Product users] --> SaaS
  Shared["Shared public config, SEO and analytics"] -.-> Content
  Shared -.-> SaaS
  SaaS --> DB["D1 or PostgreSQL via Hyperdrive"]
  SaaS --> Services["R2 · KV · Queues · Workers AI"]
  Ghost["Optional external Ghost"] -.->|Build-time import| Content
```

```text
apps/content/             Astro content and discovery
apps/saas/                TanStack Start UI, Hono API and business services
packages/site-config/     Shared public brand and capabilities
packages/seo/             Pure discovery and structured-data generators
packages/analytics/       Browser analytics and consent
packages/email/           Email delivery wrapper and templates
packages/deploy-cli/      Project creation, setup, launch and update tools
packages/deploy/          Deployment verification helpers
packages/content-trigger/ Optional Ghost webhook Worker
```

The apps have separate builds, bindings and deployments. Shared source changes
require rebuilding their consumers. Removing an app also requires adjusting root
scripts and CI. See [architecture and boundaries](docs/ARCHITECTURE.md).

## Validation and project status

Sextant is actively developed. CI runs formatting, lint, type checks, unit tests,
real Worker integration tests, D1/PostgreSQL checks, browser regressions and
focused content/provider suites. Local checks begin with:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

The [acceptance index](docs/README.md#verification-and-evidence) links dated results,
including real Stripe sandbox, email, Google, PostHog, Ghost and Chatwoot checks.
A passing fixture or provider test covers its recorded configuration; configure
and verify your own deployment. Both apps publish llms exports whose body links
include their public origin for off-page retrieval. The reference site explicitly
permits ChatGPT-User, Claude-User and Perplexity-User on public pages through
`seo.allowAiRetrieval`; private routes stay excluded. Disable or omit this site
setting to retain an edge provider's retrieval robots policy.
Search rankings and AI citations are not measured
or guaranteed by this template.

[`TODO.md`](TODO.md) is the issue index. Changes land through PRs; configuration
and migration changes should be reviewed before updating a product.

Public waitlist forms provide associated email labels, and pricing groups preserve a sequential heading hierarchy for assistive technology.

## Contributing and support

Start with [CONTRIBUTING.md](CONTRIBUTING.md), then open an issue with the proposed
scope and acceptance criteria. See [SUPPORT.md](SUPPORT.md) for usage questions and
[SECURITY.md](SECURITY.md) for private vulnerability reporting. Community
participation follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE). Dependency and reused-code notices are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Content pages use consistent trailing-slash canonical URLs, with old links and
renamed guide aliases preserved. Before replacing the sample content, follow the
[editorial review checklist](docs/CONTENT-REVIEW.md) and verify the deployed URLs
with the [content publishing checks](docs/CONTENT-PUBLISHING.md).

The [content hub guide](docs/CONTENT-HUB.md) explains featured articles, image metadata,
reading layouts and RSS. Ghost remains an optional writing backend for the same frontend.

An optional independent Cloudflare monitor uses Durable Object alarms for a
15-minute target cadence and authenticated, read-only application probes. It
shares Cloudflare's failure domain; see the deployment and control instructions
in `docs/development.md`. Alert delivery remains explicitly opt-in.

Consented content visitors prepare a short-lived, encrypted analytics handoff for
published product-entry links. Clicking keeps the existing 1.5-second navigation
budget; product-side consent is still required before the identity is redeemed.

The optional guides search endpoint returns sourced Markdown from published articles on its configured hostname. See [development](docs/development.md#public-guide-search).
