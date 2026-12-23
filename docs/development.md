# Development

Use the [documentation index](README.md) for task-oriented guides,
[architecture](ARCHITECTURE.md) for code boundaries, and [SEO/GEO](SEO-GEO.md) for
public discovery and editorial workflow. Contributors should start with
[CONTRIBUTING.md](../CONTRIBUTING.md).

## Prerequisites

- Node 22.23.4 or newer
- pnpm 12.16.1 (the version pinned in `package.json`)
- A Cloudflare account for hosted deployment; check the required Queues/Cron and provider quotas. Local project creation does not require one.
- Wrangler (installed as a dev dependency; run via pnpm)

Vite disables remote bindings during local development by default, so starting
the SaaS app does not require Cloudflare authentication. Export the tooling
environment variable `SEXTANT_REMOTE_BINDINGS=true` to opt into remote resources,
including actual Workers AI usage. Merely adding it to `.dev.vars` does not change
the Vite tooling environment. Hosted builds retain their configured bindings.
The SaaS debugger uses a free port so the Astro and SaaS servers can run together.

## Setup

The standalone launcher lives in `packages/create-sextant`. Its release version pins
a full upstream Git revision. Run `npm pack --dry-run` in that directory before
publishing. Validate an actual tarball from a directory outside the workspace.

To start an independent product, use `pnpm project:create` after installing this
checkout. It prompts for a destination and brand, creates local configuration and
installs/migrates the new project. See [project creation](PROJECT-CREATION.md) for
noninteractive flags, read-only preview, optional GitHub/Cloudflare setup and safe
resume. The setup below is for working on the template checkout itself.

```bash
pnpm install
cp apps/saas/.dev.vars.example apps/saas/.dev.vars   # fill in your own values; never commit .dev.vars
```

## Commands

| Command                                      | What it does                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `pnpm dev:content`                           | Content site at http://localhost:4321                                                                        |
| `pnpm dev:saas`                              | SaaS app at http://localhost:3000                                                                            |
| `pnpm build`                                 | Build both apps                                                                                              |
| `pnpm build:content` / `pnpm build:saas`     | Build one app                                                                                                |
| `pnpm typecheck`                             | Typecheck both apps                                                                                          |
| `pnpm lint`                                  | ESLint                                                                                                       |
| `pnpm format` / `pnpm format:check`          | Prettier write / check                                                                                       |
| `pnpm check:licenses`                        | Verify dependency licenses against approved policy and exceptions                                            |
| `pnpm check:boundaries`                      | Enforce app and shared-package import boundaries                                                             |
| `pnpm check:schema`                          | Verify D1 and PostgreSQL Drizzle schema table/column parity                                                  |
| `pnpm check:design`                          | Verify design-token discipline across both apps                                                              |
| `pnpm doctor`                                | Run pre-flight workspace diagnostics (site config, auth secret, DB, payment mode/webhooks, localized blog)   |
| `pnpm stripe:catalog` / `pnpm creem:catalog` | Validate configured Stripe or Creem catalog IDs against the selected mode                                    |
| `pnpm test`                                  | Vitest unit tests                                                                                            |
| `pnpm test:e2e`                              | Full Playwright regression suite                                                                             |
| `pnpm deploy:content` / `pnpm deploy:saas`   | Deploy one app to Workers                                                                                    |
| `pnpm deploy:setup`                          | Configure both apps for a named project, provision/reuse selected database/R2/KV, migrate, deploy and verify |
| `pnpm project:create`                        | Create a clean branded project; optional GitHub/Cloudflare setup, dry run and saved continuation             |

SaaS database (run inside `apps/saas`):

| Command                  | What it does                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------ |
| `pnpm db:generate`       | Generate a new migration from `src/db/schema`                                        |
| `pnpm db:migrate:local`  | Apply migrations to the selected local database                                      |
| `pnpm db:migrate:remote` | Validate and migrate the configured remote database                                  |
| `pnpm generate:commits`  | Regenerate `src/data/commits.json` for `/commits` (also runs on `predev`/`prebuild`) |

For D1 only, the underlying Wrangler form is `wrangler d1 migrations apply DB --local` / `--remote`.
The root `pnpm db:migrate:remote` command also supports PostgreSQL and accepts `--config <path>`.

## Environment variables

Public brand, SEO defaults, navigation, contact channels and optional presentation
are configured in `packages/site-config/src/site.ts`; see
[customization](CUSTOMIZATION.md). Rebuild both apps after shared changes. This
module is shipped to browsers: secrets and deployment origins remain in the
environment variables below. `EMAIL_FROM` still controls the verified mail sender.

`navigation.account` selects existing account destinations; logout remains a fixed
application action that clears private queries after successful sign-out. The
Radix dropdown primitive handles keyboard focus, dismissal and narrow-screen
placement. Additional `social` entries are validated HTTPS links shared by both
footers and Contact. Settings tabs use the optional `tab` query parameter; invalid
values fall back to Profile. The dark sidebar uses fixed light foreground colors.

Content app: `PUBLIC_SITE_URL` (optional) — sets the canonical origin used for
`site`, the sitemap, and JSON-LD. Defaults to `https://example.com` when unset.

SaaS app (see `apps/saas/.dev.vars.example` for names and comments):

| Variable                                                                                | Used for                                                                                          |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`                                                                    | Better Auth session signing                                                                       |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`                                             | Google OAuth login                                                                                |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`                                             | GitHub OAuth login (optional)                                                                     |
| `REQUIRE_EMAIL_VERIFICATION`                                                            | Set to `"true"` to require email verification before login (optional, default off)                |
| `STRIPE_MODE`                                                                           | `test` (default) or explicit `live`; live requires a production HTTPS deployment                  |
| `STRIPE_SECRET_KEY`                                                                     | Stripe API (test mode keys while developing)                                                      |
| `STRIPE_WEBHOOK_SECRET`                                                                 | Stripe webhook signature verification                                                             |
| `STRIPE_PRICE_ID`                                                                       | Recurring price id for the Pro plan — served to the client via `/api/config`                      |
| `STRIPE_PRO_YEARLY_PRICE_ID`                                                            | Optional recurring yearly price id for the Pro plan                                               |
| `STRIPE_CREDIT_PACK_PRICE_ID`                                                           | One-time price id for the credit pack — must be a non-recurring Stripe price                      |
| `STRIPE_ALLOW_PROMOTION_CODES`                                                          | Set to `"true"` to allow Stripe Checkout promotion codes (optional)                               |
| `STRIPE_INVOICE_CREATION`                                                               | Set to `"true"` to generate Stripe PDF invoices on one-time credit packs (optional)               |
| `PAYMENT_PROVIDER`                                                                      | Payment provider key (optional, `"stripe"` default; `"creem"`, `"alipay"`, or `"wechat"`)         |
| `CREEM_MODE`                                                                            | `test` (default) or explicit `live` when `PAYMENT_PROVIDER=creem`                                 |
| `CREEM_API_KEY` / `CREEM_WEBHOOK_SECRET`                                                | Creem API key (`creem_test_*` / `creem_live_*`) and HMAC-SHA256 webhook secret(s)                 |
| `CREEM_PRO_PRODUCT_ID` / `CREEM_PRO_YEARLY_PRODUCT_ID` / `CREEM_CREDIT_PACK_PRODUCT_ID` | Creem product IDs for Pro monthly, optional Pro yearly, and credit pack                           |
| `ALIPAY_MODE` / `ALIPAY_APP_ID` / `ALIPAY_PRIVATE_KEY` / `ALIPAY_PUBLIC_KEY`            | Alipay OpenAPI V3 mode (`test` sandbox or `live`) and RSA2 keys for direct CNY credit packs       |
| `WECHAT_MODE` / `WECHAT_APP_ID` / `WECHAT_MCH_ID` / `WECHAT_API_V3_KEY`                 | WeChat Pay API V3 mode, merchant RSA credentials, and 32-byte AEAD key for CNY credit packs       |
| `EMAIL_PROVIDER`                                                                        | Transactional email provider (optional, "resend"; also "cloudflare" via the `send_email` binding) |
| `RESEND_API_KEY`                                                                        | Transactional email (provider "resend")                                                           |
| `NEWSLETTER_PROVIDER`                                                                   | Newsletter provider (optional, "local")                                                           |
| `BEEHIIV_API_KEY` / `BEEHIIV_PUBLICATION_ID`                                            | Beehiiv sync (provider "beehiiv")                                                                 |
| `NEWSLETTER_RESEND_API_KEY`                                                             | Dedicated Resend Contacts API key for newsletter synchronization                                  |
| `ANALYTICS_PROVIDER`                                                                    | Server-side analytics provider (optional, "cloudflare")                                           |
| `PUBLIC_SITE_URL`                                                                       | Callbacks and email links                                                                         |
| `CRISP_WEBSITE_ID`                                                                      | Crisp Chat widget (optional)                                                                      |

Never commit real values. Never print a secret in logs.

An omitted or empty optional provider selector uses its documented default:
`PAYMENT_PROVIDER=stripe`, `EMAIL_PROVIDER=resend`, `NEWSLETTER_PROVIDER=local`,
`ANALYTICS_PROVIDER=cloudflare`, and `PAYMENT_ALERT_PROVIDER=none`. This lets the
blank values in `.dev.vars.example` work without removing the lines. Nonempty
unsupported payment, email, newsletter and payment-alert selections still fail;
blank selectors do not supply credentials or enable remote delivery by themselves.
Generated local projects explicitly select `EMAIL_PROVIDER=test` instead.

## Features

The SaaS app ships with:

- **Auth** — Better Auth (email/password, passwordless Magic Link, Google/GitHub OAuth), sessions on the selected D1 or PostgreSQL database
- **Billing** — Stripe (with optional promo codes and one-time PDF invoices) or Creem Merchant-of-Record checkout, billing portal, webhook → entitlement (test by default)
- **Usage credits** — integer balances, paywalled action consumes 1 credit
- **API keys** — `sk_live_` + 32 hex, SHA-256 hashed, Bearer auth on `/api/credits/consume`
- **Usage history** — `usage_event` table, last 50 actions in settings
- **File storage** — R2 bucket, upload/download/delete via `/api/files`
- **Newsletter** — subscribe/unsubscribe endpoints, selected database table, `src/server/newsletter/` provider registry (`local` default, durable Resend Contacts and Beehiiv synchronization)
- **KV cache** — `KV` binding, user-scoped `GET`/`PUT /api/cache/:key` demo, 60s internal cache on `/api/config`
- **Rate limiting** — Cloudflare `RATE_LIMITER` binding (prod) + in-memory sliding window (dev)
- **Payment abstraction** — `src/server/payments/` provider registry with Stripe (default) and `paykeel`-backed Creem MoR, Alipay OpenAPI V3, and WeChat Pay API V3 adapters
- **Email** — provider switch via `EMAIL_PROVIDER`: Resend (default) or Cloudflare `send_email` binding; shared image-free Alabaster Ceramic HTML layout covering welcome, verification, magic link, password reset, receipt, and alert templates
- **Admin** — bounded search, role/status filters, pagination, account details and guarded role/ban/session actions
- **Legal pages** — privacy, terms, cookies (both apps)
- **AI playground** — real-time multi-turn SSE streaming chat (`POST /api/ai/chat/stream`) plus durable Workers AI jobs (summarize, translate, taglines, speech, image caption/edit, web search)
- **Blog** — markdown posts in `src/content/blog/` with optional `<slug>.<locale>.md` localized overrides, rendered at `/blog` and `/blog/[slug]`
- **Docs** — `/docs` with quickstart/env vars/structure/troubleshooting plus subpages for authentication, billing, database, storage, and deployment
- **Changelog** — `/changelog` timeline with explicitly labeled example releases
- **Showcase** — `/showcase` grid of sample projects (replace with real ones)
- **Free tools** — `/tools` hub plus three client-side browser utilities (`/tools/og-image`, `/tools/logo-icon`, and `/tools/video-intro` 1280×720 60fps HTML5 Canvas + MediaRecorder WebM generator; zero credits, no server)
- **Commits** — `/commits` lists the latest repo commits, baked into the bundle as `src/data/commits.json` by `scripts/generate-commits.mjs` (runs on `predev`/`prebuild`; a Worker cannot shell out to `git`)
- **FAQ sections** — native `<details>` accordions on the homepage and `/pricing`
- **Theme toggle** — light/dark mode (`Alabaster Ceramic` / `Pure Obsidian`), `.dark` class on `<html>`, persisted to `localStorage["sextant-theme"]`
- **i18n** — multi-locale Latin dictionaries (`en`, `es`, `fr` in `src/locales/*`), cookie-persisted `<LocaleProvider>` (`sextant_locale`, defaulting to `"en"`), `<LocaleSwitcher />` widget, and localized blog resolution; configurable via `siteConfig.i18n`
- **Support chat** — optional support widget selected via `CHAT_PROVIDER` (`none`, `crisp`, or `chatwoot`; empty preserves legacy `CRISP_WEBSITE_ID` compatibility)
- **User profile** — settings tab: update name, change password, delete account
- **Waitlist** — `POST /api/waitlist` public endpoint, homepage and `/waitlist` forms; saved interest does not send mail
- **Roadmap** — `/roadmap` renders editable, explicitly labeled sample stages; see [Public pages](PUBLIC-PAGES.md)
- **Notifications** — `notification` D1 table, `GET /api/notifications` + mark-read endpoints, topbar bell with unread badge and dropdown (`src/components/notification-bell.tsx`); welcome / credits-exhausted / API-key notifications wired in
- **Analytics** — server-side provider registry `src/server/analytics/` (`ANALYTICS_PROVIDER`, default "cloudflare" writes to the `ANALYTICS_ENGINE` Analytics Engine binding; no-ops when unbound); signup/login/credit/key/upload/AI events fired fire-and-forget
- **SEO/OG meta** — OpenGraph + Twitter Card tags in root document head

## Deploy

Each app deploys independently at `<app>.<subdomain>.workers.dev` (or a custom
domain). `apps/content` uses `wrangler.toml`; `apps/saas` uses `wrangler.jsonc`
(it holds the D1 binding). CI deploys on push to main and then verifies each
deployed URL returns 200. PRs run checks without deploying.

### First deployment of both apps

The checked-in configurations describe the template's public preview. Run setup
in your fork with both app directories present to replace those names, resource
ids and origins. Authenticate with
`pnpm --filter @sextant/saas exec wrangler login`, or provide
`CLOUDFLARE_API_TOKEN` to the pnpm process. Select your own account explicitly
with `--account-id` (or the tooling environment's `CLOUDFLARE_ACCOUNT_ID`).
The subdomain is the account's existing workers.dev subdomain, without a URL.

```bash
pnpm deploy:setup --name my-project --subdomain your-workers-subdomain --dry-run
pnpm deploy:setup --name my-project --subdomain your-workers-subdomain --account-id YOUR_ACCOUNT_ID --setup-only --yes
pnpm deploy:setup --name my-project --subdomain your-workers-subdomain --account-id YOUR_ACCOUNT_ID --yes
```

| Flag                      | Behavior                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `--name <project>`        | Slug used for `<project>-saas`, `<project>-content`, `<project>-db`, `<project>-files` and `<project>-kv`    |
| `--subdomain <subdomain>` | Destination workers.dev subdomain                                                                            |
| `--account-id <id>`       | Destination Cloudflare account; overrides `CLOUDFLARE_ACCOUNT_ID`                                            |
| `--database <provider>`   | Database backend (default `d1`, or tooling `DATABASE_PROVIDER`)                                              |
| `--hyperdrive-id <id>`    | Dedicated Hyperdrive id for PostgreSQL; defaults to tooling `HYPERDRIVE_ID`                                  |
| `--yes`                   | Skip prompts; requires the destination subdomain                                                             |
| `--setup-only`            | Provision resources and update configs; migrate local D1 only, skip hosted migrations/secrets/builds/deploys |
| `--dry-run`               | Validate the source configs and show the plan; no provider calls or file writes                              |
| `--help`                  | Show usage                                                                                                   |

Resources are reused only by their exact project names in the selected account.
The CLI validates both configurations before provisioning and stops if provider
lists cannot be parsed. It preserves unrelated configuration and named
environments, removes stale preview binding ids and config revision overrides,
and sets the ordinary SaaS environment to production. Account-level provisioning
uses an ignored minimal config under `.sextant.local/deploy/`.

Before an actual deploy, setup applies the selected remote database migrations and checks Worker
secrets. It creates `BETTER_AUTH_SECRET` only when missing, using a random value
sent privately through stdin. Existing auth secrets are retained. Configure
Google/GitHub, Stripe and email secrets separately when enabling those services.
Both apps build and deploy using explicit configurations. The content build
receives its new canonical origin and SaaS entry link. Setup finishes by checking
both deployed URLs return 200. Running setup again is supported.

After setup, review and commit the non-secret Wrangler configuration changes in
your fork. Subsequent content builds must receive `PUBLIC_SITE_URL` and
`PUBLIC_SAAS_SITE_URL`; CI uses its `CONTENT_SITE_URL` and `SAAS_SITE_URL`
repository variables for those inputs. Build before `pnpm deploy:content` or
`pnpm deploy:saas`. Apply new remote migrations before deploying SaaS changes.

For a single app or a custom domain, configure the remaining app independently.
Create its resources using workspace-scoped Wrangler, update its Worker name,
bindings and public origin, and apply SaaS remote migrations before deployment.
Resource ids are non-secret values stored in the config; Wrangler does not
reliably interpolate environment variables into D1's `database_id`.

### CI deploy prerequisites

The `deploy` job in `.github/workflows/ci.yml` runs only on pushes to `main`
and needs the values below plus valid database bindings. D1 requires `DB`;
PostgreSQL requires `HYPERDRIVE` and the migration secret. If a required value
is missing the job fails loudly — the wrangler steps error on a missing/invalid
`CLOUDFLARE_API_TOKEN`, and `verify-url.mjs` exits non-zero on an empty URL —
so a red deploy means something is unset, never a silent skip.

1. **Configure your fork's Workers and bindings.** Use the first-deploy CLI
   above, then commit its non-secret Wrangler configs. For manual setup,
   create the resources and replace the template's D1/R2/KV bindings with
   your own account's ids and names.
2. **Repo secrets** (GitHub → Settings → Secrets and variables → Actions →
   Secrets):
   - `CLOUDFLARE_API_TOKEN` — a **minimal-scope token** for this repo only (see
     below), not the account-global key.
   - `CLOUDFLARE_ACCOUNT_ID` — from the Cloudflare dashboard sidebar.
   - `DATABASE_MIGRATION_URL` — PostgreSQL deployments only; private owner connection
     to the exact Hyperdrive origin, with `sslmode=require` or `verify-full`.
     This secret is exposed only to the migration step, never Worker secret sync.
3. **Repo variables** (same page → Variables):
   - `CONTENT_SITE_URL` — the content site's deployed URL, e.g.
     `https://sextant-content.<subdomain>.workers.dev`.
   - `SAAS_SITE_URL` — the SaaS app's deployed URL, e.g.
     `https://sextant-saas.<subdomain>.workers.dev`.

**Minimal API-token scope.** Create a fresh token (Cloudflare → My Profile →
API Tokens → Create Token → "Custom token") scoped to this account with only:

- `Account` → `Cloudflare Workers Scripts` → `Edit`
- `Account` → `D1` → `Edit` for D1, or `Hyperdrive` → `Read` for PostgreSQL preflight
- `Account` → `Account Settings` → `Read`

That covers deploys and database preflight/migrations. If a deploy errors over a missing
permission, add exactly that permission and retry — do not grant a broad token
up front. Use a dedicated token for this repo; never reuse a full-access token.
First-deploy resource provisioning additionally needs `Workers R2 Storage` and
`Workers KV Storage` edit permissions for the selected account.

**Verifying.** There is no "test secret" button — a green deploy _is_ the
verification. After merging the PR (or rerunning a failed deploy), confirm
`checks`, `postgres` and `deploy` all pass; then record the two `*.workers.dev` URLs in
`docs/BUILD-REPORT.md`.

## Testing

- Vitest for unit tests. While iterating, run the affected app's suite only.
- Full Playwright regression suite: pages return 200; sign-up, login, and a paywalled action consuming 1 credit (Stripe test mode).
- Run the full suite before a release, not on every iteration.

Every PR runs all unit, Worker integration and Playwright regression tests,
format, lint, typecheck and both app builds. The external Stripe sandbox suite
is a separate staging acceptance gate.

The authenticated cache demo accepts keys of 1–128 ASCII letters, digits, dots,
underscores, colons and hyphens. `PUT` requires exactly `{ "value": "<string>" }`
with at most 64 KiB of UTF-8 data. Each user's demo keys have a private namespace,
separate from internal application configuration. Legacy unscoped demo values
are not read or automatically migrated. Worker integration tests cover two-user
isolation, internal configuration integrity and invalid inputs.

## Release

Releases are GitHub releases cut from main. Before a release: full test suite green, both apps deployed and returning 200, `docs/BUILD-REPORT.md` updated if behavior changed.

## Isolated acceptance environment

The public preview resources are unchanged. Phase-one acceptance uses Workers
`sextant-staging-content` and `sextant-staging-saas`, D1 `sextant-staging-saas`,
R2 `sextant-staging-files`, and KV `sextant-staging-kv`.

Maintain secrets only in the primary checkout's ignored `.env` (mode 0600).
The local `.env.sync.mjs` can project that configuration into a repository-local
worktree. Staging uses `STAGING_BETTER_AUTH_SECRET` independently of local auth,
`STAGING_SAAS_SITE_URL`, `STAGING_CONTENT_SITE_URL`, and
`STAGING_STRIPE_WEBHOOK_SECRET`. Stripe prices and the test API key use their
ordinary `STRIPE_*` names. Never print secret values.

```bash
pnpm staging:setup     # find/create only the dedicated D1, R2 and KV resources
pnpm staging:migrate   # apply migrations only to the dedicated staging D1
pnpm staging:secrets   # map root configuration to the dedicated SaaS Worker
pnpm staging:deploy    # build both apps for staging, deploy, verify identity
pnpm staging:check     # check deployed revision, bindings and indexing policy
pnpm db:migrate:local  # share persistent state with the local SaaS Vite Worker
pnpm test:integration  # isolated real workerd/D1/R2/KV, HTTP routes and cookies
pnpm test:e2e          # isolated Worker + both apps, complete Playwright suite
```

For the signup and second-account regression in #225, run
`pnpm test:e2e --business-auth` (D1) or
`pnpm test:postgres:e2e --business-auth` (PostgreSQL). This focused mode repeats the
four signup/checkout journeys three times with one worker, deliberately exhausts
the default visitor's auth bucket, then verifies that a separately tagged browser
context keeps its own session and cannot read another account's order. The
harness sets `SEXTANT_BUSINESS_AUTH` internally; it is not a deployment variable.
Run runtime suites sequentially because their local fixture ports are shared.
Signup failures log only navigation/auth response paths and statuses, without
query strings, bodies, headers or account identifiers. See
[SIGNUP-ACCEPTANCE.md](archive/SIGNUP-ACCEPTANCE.md) for evidence and the unresolved
historical navigation symptom.

Generation ban acceptance polls persisted terminal status for at most ten seconds.
The local queue batches for up to one second before inference and database writes,
so the default one-second assertion deadline can expire while valid work is still
queued. This wait remains bounded and preserves the inference-count, permission,
credit, usage and cleanup assertions on both D1 and PostgreSQL.

Setup writes non-secret resource manifests and generated Wrangler configurations
to the primary checkout's `.sextant.local/staging/`. It is safe to run again.
Set the two staging URLs before setup; use the account's workers.dev subdomain.
Builds use `SEXTANT_WRANGLER_CONFIG` internally to select an explicit generated
configuration. Deployment never selects the public-preview configuration.
The health endpoint `/api/health` reports the source revision, environment and
binding presence; request logs contain a correlation id and no credentials.
SaaS deployments retain application console logs for historical request-id
lookup in Cloudflare Workers Logs, with automatic invocation records and traces
disabled and query strings redacted. Retention and account limits are controlled
by Cloudflare; filtered local capture remains available through `pnpm auth:logs`.
Staging responses disable indexing. Content builds explicitly set their staging
canonical/sitemap origin and the SaaS entry link.

Durable manual state is under `.sextant.local/worker-state/` in the primary
checkout, including when running in a worktree. Vite and `db:migrate:local` use
the same path. `SEXTANT_STATE_DIR` can select an isolated directory. Test runs
receive unique state/configuration/log directories in `.sextant.local/test-runs/`
and never load the root Stripe key. Sandbox snapshots, screenshots and reports
belong in `.sextant.local/acceptance/`. These paths are ignored by Git.

`EMAIL_PROVIDER=test` writes a private R2 test mailbox only when `APP_ENV` is
`test` or `staging` (also `development` on a loopback origin); it sends no external email and exposes no mailbox endpoint.
Real Resend delivery and OAuth remain separate acceptance tasks. `EMAIL_FROM`
sets the Resend sender when that provider is configured.

CI runs unit tests, both builds, Worker integration tests, and all Playwright
regressions on every PR. Browser binaries are installed explicitly. On failure,
CI uploads only the per-run `result.json` summaries for seven days. Authentication
email summaries retain fixed delivery-event counts, numeric auth route statuses
and bounded mailbox-timeout evidence. Timeout records contain the mail kind,
request status and matching outbox status, attempt count and age. Databases,
mailboxes, dotenv files, traces and raw logs are not part of the artifact.
Application request logs record the registered route pattern, not the URL,
because even a path segment can contain a password-reset token.

### Authentication email acceptance

`pnpm test:auth:email` starts an isolated Worker requiring verified email,
runs the HTTP email suite, then exercises rendered signup/recovery forms with
Playwright. CI runs this gate on every PR. No external emails are sent. Test
traces, screenshots and video are disabled for authentication flows.

Real delivery uses primary `.env` fields `STAGING_RESEND_API_KEY`,
`STAGING_EMAIL_FROM`, and `STAGING_EMAIL_TEST_RECIPIENT`. Their generated Worker
fields are `RESEND_API_KEY`, `EMAIL_FROM`, and `EMAIL_TEST_RECIPIENT`. Keep these
in ignored files and secrets, including the recipient address.

Prefer a dedicated test Resend account. With owner authorization, an existing
account may use a dedicated sending-only key, isolated staging resources and
the exact recipient allowlist. A daily-use personal account is unnecessary.
For inbox acceptance without a custom sender domain, set `STAGING_EMAIL_FROM`
to `Sextant <onboarding@resend.dev>` and `STAGING_EMAIL_TEST_RECIPIENT` to the
inbox associated with that test Resend account. Resend restricts its default test
sender to the account's own address. The test-sender preflight checks configuration
only, makes no provider request and does not verify the key or recipient ownership.
For a custom sender, the same preflight still requires a verified Resend domain
and a key with domain-list access.

Resend's official `delivered@resend.dev`, `bounced@resend.dev`,
`complained@resend.dev` and `suppressed@resend.dev` addresses simulate provider
events. The first three support `+label` variants. They do not provide inbox
receipt or completed authentication links, so they cannot close #22.
See [Resend test events](https://resend.com/docs/dashboard/emails/send-test-emails)
and [default sender restrictions](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain).

```bash
pnpm staging:email:check       # test-sender config or verified-domain preflight; no send
pnpm staging:secrets --email  # deliberate dedicated-staging credentials
pnpm staging:deploy --email   # enable verification and Resend on staging
pnpm staging:secrets          # preserve credentials and saved service choices
pnpm staging:deploy           # reuse the saved environment profile
```

Staging Resend refuses all recipients other than the designated recipient.
Default deployment does not enable email verification on the public preview.
See `docs/archive/AUTH-ACCEPTANCE.md` for the receipt and link-completion evidence
recorded for #22, including the observed inbox receipt and recovery checks.

### Google sign-in acceptance

`pnpm test:auth:google` exercises a signed loopback provider and real Worker
callbacks, then the rendered Google button, consent, dashboard and logout.
CI runs it on every PR. `GOOGLE_OAUTH_TEST_BASE_URL` is test-only and rejected
unless both provider/application origins are loopback and `APP_ENV=test`.

The owner completed real Google consent on dedicated D1 staging on 2026-11-26
with an existing account. Session, credit and logout evidence is recorded in
[Google acceptance](archive/GOOGLE-ACCEPTANCE.md). Each new deployment repeats acceptance
with its own client and callback; no new Google account is required.
Authentication failures have safe stage records and a support reference on the
login page. `pnpm -s auth:logs` streams only sanitized authentication records;
use `--staging`, `--config <path>` or `--reference <UUID>` as needed. Start it
before a manual test. See [hosted OAuth diagnostics](OAUTH-TROUBLESHOOTING.md)
for configuration, failure categories and evidence handling.

For real staging consent, save `STAGING_GOOGLE_CLIENT_ID` and
`STAGING_GOOGLE_CLIENT_SECRET` in the primary ignored `.env`. They must be a
dedicated web OAuth client, separate from ordinary `GOOGLE_CLIENT_*` values.
Register the exact callback
`https://sextant-staging-saas.alluresocina.workers.dev/api/auth/callback/google`
and add the designated consenting user to the provider's test-user list.

The profile commands below generate staging configuration. If staging Cron is
intentionally paused, preserve `triggers.crons: []` in a reviewed configuration
and install secrets directly against that configuration instead of invoking
profile regeneration. The completed acceptance retained the dedicated client
for further owner testing; the last two commands are the optional rollback.

```bash
pnpm staging:google:check       # credentials/callback preflight; no consent
pnpm staging:secrets --google  # dedicated staging client only
pnpm staging:deploy --google   # private test mailbox, optional verification
pnpm staging:secrets --no-google # explicit disablement; stored credentials retained
pnpm staging:deploy             # reuse the explicit saved choice
```

Email and Google acceptance profiles are separate. Google credentials are
cleared by default secret synchronization; public-preview credentials stay
unchanged. Real Google consent must be completed by the designated user.

## Billing contracts, migrations and sandbox acceptance

Stripe new-checkout availability requires a supported provider selection, a key
matching `STRIPE_MODE`, and `STRIPE_WEBHOOK_SECRET=whsec_...`. Missing configuration
disables advertised products and direct checkout before any order/provider write.
`/api/ready` reports billing configuration separately from core dependency health;
it does not verify provider credentials, registered webhooks or actual delivery.
See `PAYMENT-MODES.md` for production setup and rollback boundaries.

Run `pnpm test:checkout:config` and `pnpm test:postgres:checkout:config` for isolated
real-Worker missing-webhook/unknown-provider rejection and configured signed
settlement. These use loopback provider doubles and make no live charges or sends.

`GET /api/products` exposes configured product availability. `POST /api/checkout`
requires JSON `{ "productCode": "credit-pack" }` or `{ "productCode": "pro" }`
and a UUID `Idempotency-Key` header. Keep the same key after a network/provider
failure; use a fresh key for a new purchase. The response contains `url` and
`orderId`. Client price ids, amounts and modes are rejected. Existing Pro users
manage their subscription in the billing portal.

`GET /api/orders`, `GET /api/orders/:id`, and `GET /api/credits/ledger` require a
session and scope records to that user. An order return URL is not proof of
payment. The dashboard polls its current order while waiting for the webhook.
Order/ledger history is bounded to the latest 50/100 entries in this phase.
`POST /api/credits/consume` optionally accepts a UUID `Idempotency-Key` to retry
the same action without charging twice.

Migration `0005_commerce_ledger.sql` captures existing balances as opening
entries, adds server-owned catalogue/order/payment/subscription records, and
installs D1 ledger triggers. Do not update balances directly. The ledger insert
and its balance/usage changes are atomic; payment effects and the processed-event
marker share one D1 batch. Amounts and credits are integers. Partial refunds
reverse `floor(granted credits * cumulative refunded cents / settled cents)`;
full refunds reverse the whole grant. Spent credits become debt and future
grants repay debt before increasing available credits. Cancellation retains
paid credits. Subscription states reconcile current Stripe resources with
monotonic event guards; a canceled subscription cannot be resurrected by old
events. Account deletion retains anonymized order/payment records and late
notifications cannot recreate the account.

```bash
pnpm stripe:setup --legacy-sextant-acceptance --local       # validate/create USD 9 price + dedicated webhook; save CLI secret
pnpm staging:migrate
pnpm staging:secrets
pnpm staging:deploy
pnpm test:acceptance            # actual hosted Stripe test-mode Checkout + lifecycle
pnpm acceptance:persistence     # local real test Checkout order + debit, restart, compare
```

`stripe:setup` reads the saved test key and recurring/reference prices from the
primary `.env`, rejects live-mode objects, and reuses matching resources. The
staging webhook id/secret are saved as `STAGING_STRIPE_WEBHOOK_ID` and
`STAGING_STRIPE_WEBHOOK_SECRET`. The local signing secret comes from Stripe CLI;
it is separate from the deployed endpoint. Run the local `.env.sync.mjs` again
after configuration changes. `.env.example` documents primary-checkout fields;
`apps/saas/.dev.vars.example` documents Worker runtime fields.

`STRIPE_API_BASE_URL` is a loopback-only controlled provider endpoint, rejected
outside `APP_ENV=test`. It is used by isolated CI tests and is never mapped into
staging. CI has no real Stripe key. The provider double emits actual HMAC-signed
notifications and allows duplicate/out-of-order/error scenarios without adding
any test HTTP endpoint to the application Worker.

Real sandbox tests use dedicated generated accounts and Stripe's published
sandbox card through hosted Checkout. They exercise signed deliveries, a paid
renewal and failed renewal with a test clock, billing portal access, cancellation,
replayed delivery, partial/full refunds and spent-credit debt. They require
Stripe CLI for provider-origin event resend, and write sanitized reconciliations
under `.sextant.local/acceptance/stripe-*/`. Raw diagnostic logs and test session
fixtures are explicitly named `private-*`, mode 0600, ignored by Git, and never
published as evidence. Real-service traces are disabled to avoid persisting
provider session URLs in shared reports. Tests preserve provider ids so payments,
webhook events, D1 rows and credit totals can be audited together. Test clocks
and sandbox objects are retained for inspection and expire under Stripe's test
retention policy; no production resource is used.

For local persistence, stop an existing server on port 3000 first. The checker
creates an unpaid test Checkout order, consumes one signup credit, stops and
restarts the local Worker, then verifies the same signed session can retrieve the
identical order, 9-credit balance and ledger from the common persistence path.
It stops the server after verification and preserves the state/fixture locally.

Provider references: [webhook delivery and signatures](https://docs.stripe.com/webhooks),
[Billing lifecycle tests](https://docs.stripe.com/billing/testing),
[test clock API and existing customers](https://docs.stripe.com/billing/testing/test-clocks/api-advanced-usage).

Stripe customers and payments carry application/origin metadata. Explicitly
foreign origins are acknowledged without applying effects, so local and staging
can share a sandbox account. Unmarked older objects still reconcile against owned
orders; unknown customers/orders are ignored, while missing orders for known
customers retry. Request ids join checkout/order and webhook/event log records.

Scheduled cancellation normalizes both Stripe's `cancel_at_period_end` flag and
a non-null `cancel_at` timestamp (observed from the flexible-billing portal).
The existing D1 `cancel_at_period_end` column stores this normalized flag; its
SQL name is retained for compatibility. An active subscription keeps Pro and
paid credits until the provider actually cancels it.

## Application data access

Handlers, authentication hooks and provider orchestration use `getStore()` from
`apps/saas/src/server/data/index.ts`. The store contract defines ordinary
TypeScript records and explicit atomic credit/payment operations. Keep SQL,
Drizzle schemas and driver calls inside `server/data/d1/`. Authentication uses
`getAuthDatabase()` and Better Auth's official Drizzle adapter.

Add a typed method to `data/contracts.ts` before implementing a new data
operation. Preserve user ownership filters in repository methods. Changes to
credit or payment persistence must pass real Worker concurrency, retry and
rollback tests (`pnpm test:integration`). D1 remains the default; the PostgreSQL adapter implements the same contract.

## PostgreSQL development

Set `DATABASE_PROVIDER=postgres` and `APP_ENV=development` in the SaaS `.dev.vars`,
with a loopback `DATABASE_URL`. The Worker opens request-scoped connections with
node-postgres. Hosted Workers require a `HYPERDRIVE` binding instead; provision
it against the selected Supabase connection with query caching disabled. Database
passwords must not be committed or placed in public variables.

Use a separate shell `DATABASE_MIGRATION_URL` for migration tooling. The initial
implementation expects a trusted database owner connection: application tables
have RLS enabled with no client policies, so Supabase public API roles cannot
read them. The connection is server-only; ownership checks still apply to every
user operation. Do not enable Supabase client policies for authentication or
billing tables. Separate runtime-role hardening requires an explicit policy
and grants design before changing this connection model.

```bash
pnpm --filter @sextant/saas db:generate:postgres
pnpm db:migrate:postgres
pnpm dev:saas
pnpm test:postgres
pnpm test:postgres:email
pnpm test:postgres:google
pnpm test:postgres:e2e
```

The PostgreSQL migration journal lives in `apps/saas/drizzle-postgres`; D1 keeps
its existing `drizzle` history. Migration commands use an advisory lock and
Drizzle's transaction/journal; reapplication is safe. Review custom ledger
triggers and RLS changes alongside generated schema SQL. Upgrading an existing
PostgreSQL baseline preserves balances as opening ledger entries. This is not
a D1-to-PostgreSQL data transfer command; changing a provider does not move data.

Tests automatically start a disposable `postgres:17-alpine` Docker container,
create a randomly named database, apply migrations, run real Workers and remove
only that test database/container. CI may set `SEXTANT_TEST_POSTGRES_URL` to a
dedicated loopback PostgreSQL administrator connection with database/role creation
permission. Never point tests at shared application data. Test credentials and
logs stay in ignored private run directories; only result summaries are publishable.

Local tests validate PostgreSQL behavior, not the hosted Supabase network path,
TLS configuration or Hyperdrive behavior. Those require a dedicated hosted
acceptance run. Hosted validation remains open in #37 until dedicated owner resources are available.

## Supabase deployment and database operations

Each deployment uses one backend. Keep D1 for existing deployments unless moving
the data is a separately planned task. The setup CLI supports new PostgreSQL
installations; it does not copy D1 users, sessions, orders, balances or files.

1. Create a dedicated Supabase PostgreSQL project and obtain its database
   connection from the project dashboard. Prefer the direct endpoint. On an
   IPv4-only migration network, explicitly select the **Session pooler** on port
   5432 for both migrations and Hyperdrive. Copy its exact host and qualified
   username from the dashboard; neither can be inferred from the region alone.
   Keep the trusted owner credentials in a
   private environment or secret manager. This implementation does not use the
   Supabase JavaScript client, Auth or Storage.
2. Create a dedicated Cloudflare Hyperdrive configuration against that selected
   host, port, database and owner. Disable query caching; authentication, credit
   and payment reads must observe committed writes. Configure TLS for the origin.
   Setup reads and validates this configuration; it never changes shared Hyperdrive
   settings or provisions a Supabase account. Avoid transaction-pooler endpoints.
3. Export `HYPERDRIVE_ID` and `DATABASE_MIGRATION_URL` to the pnpm process. Use the
   same origin and owner in the migration URL, with `sslmode=require` or
   `sslmode=verify-full`. The migration runner must reach that endpoint; a direct
   Hyperdrive origin and a session-pooler migration URL intentionally fail the
   matching-origin check. For Supabase certificate verification, download its CA
   from Database Settings and export `NODE_EXTRA_CA_CERTS=/absolute/path/to/ca.crt`
   before starting pnpm. Upload the same CA to Hyperdrive and select
   `verify-full` there. Keep TLS validation enabled. Transaction poolers are not
   suitable for the migration runner's session advisory lock.
4. Run setup with the flags below. Its read-only preflight checks configuration,
   disabled caching, matching origin and database connectivity before writes or
   resource provisioning. Review and commit the generated non-secret Wrangler
   configs. Keep connection URLs out of command arguments and version control.

```bash
pnpm deploy:setup --name my-project --subdomain your-workers-subdomain --database postgres --hyperdrive-id YOUR_HYPERDRIVE_ID --dry-run
pnpm deploy:setup --name my-project --subdomain your-workers-subdomain --account-id YOUR_ACCOUNT_ID --database postgres --yes
pnpm db:migrate:remote
```

The CLI and remote migration command read credentials from the process environment,
not `.dev.vars` or the root `.env`. `--dry-run` needs a structurally valid Hyperdrive
id but makes no network call and needs no database password. `--setup-only` still
validates the hosted connection and provisions R2/KV, but skips hosted migrations,
secrets and deployment. PostgreSQL setup never creates D1 or applies D1 migrations.

For local development, use a separate loopback PostgreSQL database. Set
`DATABASE_PROVIDER=postgres`, `APP_ENV=development` and its `DATABASE_URL` in the
SaaS `.dev.vars`. After setup has added a Hyperdrive binding, also export the same
loopback URL as `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to pnpm,
so Wrangler can emulate that binding. Do not put this URL in the committed
Wrangler config. `pnpm db:migrate:local` reads the local provider and URL, checks
loopback addresses, and applies only PostgreSQL migrations. A separately exported
`DATABASE_MIGRATION_URL` must target the same local database; unset any hosted
migration credential before running local migrations.

For independent PostgreSQL staging, set `STAGING_DATABASE_PROVIDER=postgres`,
`STAGING_HYPERDRIVE_ID` and `STAGING_DATABASE_MIGRATION_URL` in the ignored root
`.env`, or export them to the process to preserve another staging profile.
Use dedicated database and Hyperdrive resources. Set the staging site
URLs to `sextant-staging-postgres-saas.<account>.workers.dev` and
`sextant-staging-postgres-content.<account>.workers.dev`. The existing
`staging:setup`, `staging:migrate`, `staging:secrets`, `staging:deploy` and
`staging:check` commands use `.sextant.local/staging-postgres/` and independent
R2/KV/Worker names. `staging:deploy` applies migrations before deployment. D1 keeps
its original names and state directory. Configure staging auth/Stripe/email/OAuth
credentials and callbacks for these new origins before hosted acceptance.
`staging:secrets` can initialize a new Worker through Wrangler's bulk-secret
upload. Only an exact missing-Worker response is treated as an empty secret list;
authentication and network errors stop the command.

CI uses a disposable PostgreSQL 17 service, creates isolated databases and runs
the same Worker integration, email, signed Google callback and browser suites as
D1. Both CI jobs gate deployment. Only sanitized result summaries are uploaded
on failure; provider logs and connection strings stay private. Remote migrations
follow the committed Wrangler provider and binding; an environment/provider
mismatch stops deployment. The default template still deploys with D1.

### Upgrade, recovery and hosted acceptance

Before a hosted schema upgrade, take and verify a database backup appropriate to
the provider. Review migration SQL against the previous application revision.
PostgreSQL migration runners serialize with an advisory lock and apply the journal
transactionally; retry an interrupted run only after checking its status. D1 keeps
its existing migration history and atomic ledger triggers. Never apply one engine's
migration directory to the other.

Prefer backward-compatible schema additions so the previous Worker revision can
run during rollout. If an application release fails, roll back that Worker only
when the old code remains compatible with the migrated schema. Destructive schema
recovery requires a verified backup/restore or a reviewed forward repair migration;
changing `DATABASE_PROVIDER` is not a rollback strategy. Keep account ownership,
orders, event deduplication, ledger entries and balances together when restoring.

Hosted acceptance passed on 2026-11-23 using a dedicated free Supabase project
and Hyperdrive: sign-up/login, ownership isolation, concurrent credits, actual
Stripe sandbox settlement/refunds and replay, migration reapplication, RLS
denial and bounded connection behavior. See `archive/DATABASE-ACCEPTANCE.md` for the
deployed revision, observations and remaining limits. Repeat these checks for
each new hosted configuration; local PostgreSQL or mocked setup tests alone do
not prove its network path or provider behavior.

## Durable email jobs and scheduled maintenance

`pnpm jobs:setup` provisions/reuses the exact `<worker>-jobs` and
`<worker>-jobs-dlq` queues for the selected Wrangler config. Pass `--config` for
an explicit deployment. First-deploy setup, staging setup and CI deployment run
this automatically. Queues permissions are required. Setup uses 24-hour retention
for newly created queues; inspect retention on pre-existing queues separately.
No external mail is sent by setup.

The `JOBS` producer sends only a version and UUID. Rendered messages and recipient
addresses live in private R2 `_jobs/v1/` records. Auth hooks await that write before
returning; queue publishing failures preserve the pending record. A five-minute
Cron scans at most 50 records per invocation, persisting its cursor in internal KV.
The same Cron runs bounded file cleanup, with an independent cursor.
R2 conditional writes acquire two-minute processing leases. Six failed delivery
attempts stop automatic sending; the queue routes exhausted deliveries to its
DLQ. Failure records and Cron backlog counts contain no recipients or mail text.

Messages expire after 45 minutes by default, so delayed auth links are not sent
indefinitely. Successful/expired jobs discard their message contents; Cron deletes
remaining records one day after expiry. A private bucket is mandatory. Monitor
`email_enqueue_failed`, `jobs_binding_unavailable`, `job_publish_failed`,
`job_failed`, `job_backlog_attention`, queue backlog and DLQ messages. An R2 write
failure cannot be recovered from the outbox: the operation is not durably accepted;
auth keeps its generic response and the user must request another email.

For operator replay, POST `{}` with an admin session to
`/api/admin/jobs/<uuid>/retry`. Only failed, unexpired jobs can be replayed.
It preserves the payload, provider, expiry and idempotency key. Expired auth
messages require a fresh user request. Never print pending object bodies or
queue envelopes to public logs. Switching providers does not silently reroute
queued mail: restore the original provider or let those jobs expire.

Resend receives a stable `sextant-email/<uuid>` idempotency key; the application
caps job lifetime below its documented 24-hour deduplication window. Cloudflare
Email has no equivalent guarantee in this wrapper and may duplicate a delivery
when success is ambiguous. Neither provider acceptance nor the private mailbox
proves real inbox receipt; see `docs/archive/AUTH-ACCEPTANCE.md` for the separate
hosted Resend receipt and recovery acceptance completed under #22. The outbox write
is not transactionally coupled to account creation or payment settlement.

## Hosted abuse controls

`deploy:setup` and `staging:setup` generate four `ratelimits` bindings:
`RATE_LIMIT_10`, `RATE_LIMIT_20`, `RATE_LIMIT_30`, and `RATE_LIMIT_120`, each
with a 60-second period. Namespace IDs are positive integers derived from the
Worker name and policy; no separate namespace creation command is required.
Keep Worker names unique within an account. Named Wrangler environments need
these non-inherited bindings too. Setup preserves unrelated rate limit bindings.

Auth uses 30 requests/minute/IP, public email capture uses 10/minute/IP.
Authenticated operations have a 120/minute/IP ceiling and a verified-user
policy: credits and checkout 10, keys and AI 20, files/cache/notifications 30.
Stripe webhooks and health checks are excluded. Hosted requests trust only
Cloudflare's connecting-IP header; client-provided forwarded headers cannot
select a fresh counter. Missing or failing hosted bindings return a sanitized
503 with `Retry-After`; blocked requests return 429. Investigate the fixed
`rate_limiter_unavailable` event in Workers Logs.

Cloudflare limits are approximate and scoped to each Cloudflare location. They
are abuse controls, not a global quota, concurrency lock or billing mechanism.
Credit accounting stays transactional. Loopback `APP_ENV=development|test`
uses a bounded in-memory window; it does not simulate distributed accuracy.
See Cloudflare's official Workers Rate Limiting binding documentation.

## File quotas and recovery

Uploads accept one multipart `File`, up to 10 MiB, with a bounded 64 KiB multipart
overhead. Invalid metadata/form fields return 400; excessive bodies return 413.
`src/config/commerce.ts` defines account limits shared with public pricing:
Free gets 2 active API keys, 100 MiB and 100 files; Pro gets 10 keys, 10 GiB and
1,000 files. Only active/trialing subscriptions select a paid plan. Unknown plans,
past-due and terminal subscriptions use Free. Scheduled cancellation keeps the
active plan until it ends. Signup credits share this configuration too.

`FILE_QUOTA_BYTES` and `FILE_QUOTA_COUNT` are optional deployment safety caps.
Omit them to use plan limits; when supplied they must be positive safe integers.
The effective limit is the smaller of the plan limit and the deployment cap.
Existing configurations remain caps, so remove an old 100 MiB override if Pro
should receive its advertised 10 GiB. `/api/entitlement` reports effective limits.
Limits include ready files, upload reservations and pending deletions. Exceeding
either returns 409, including generated image/audio storage. API-key creation
also returns 409 at the active-key limit; revocation releases a slot.

D1 resolves policy in the conditional allocation statement. PostgreSQL serializes
allocations per owner and locks the entitlement against concurrent billing
changes. Downgrades preserve existing keys/files and credits; over-limit owners
can use or delete existing resources but cannot allocate more until under limit.

Both adapters reserve quota atomically before R2 writes. Only `ready` rows are
listed/downloaded. Failed uploads transition to `deleting`; quota is released
only after R2 deletion succeeds and metadata is removed. Failed deletions return
503 and can be retried. Existing file rows migrate as ready without rewriting
objects; new objects use the reserved `files/v1/` prefix.

An admin can POST `{}` to `/api/admin/storage/cleanup` with their normal session.
It processes at most 50 stale reservations/deletions (one-hour grace) and one
50-object R2 page. Pass the returned `cursor` in the next request until null.
The orphan scan only touches `files/v1/` objects older than an hour with no
metadata; it catches late writes and objects left after user deletion. It never
scans private test mailboxes. Failures retain work for another attempt. Legacy
objects outside this prefix require a separate inventory before any cleanup.

## Operational readiness and recovery

`GET /api/health` remains cheap liveness. `GET /api/ready` requires an independent
`OPS_TOKEN` of at least 32 characters in `Authorization: Bearer <token>` and returns
uncached status-only database, R2 and KV probes. Missing monitoring configuration
returns 503; invalid credentials return 401. Each dependency has a two-second
response budget. A timeout does not cancel the underlying provider operation.
This checks a database table and read access to R2/KV, not write permissions,
queue delivery, email receipt, payment settlement or all migration versions.

Upload `OPS_TOKEN` as a Worker secret. For staging, supply the separate
`STAGING_OPS_TOKEN` through the private environment and run `pnpm staging:secrets`.
The readiness credential is unrelated to user sessions so database failure does
not prevent an authenticated monitoring probe. Do not put it in a URL or logs.

```bash
pnpm ops:check --url https://your-saas.example.com
# Export OPS_TOKEN privately before requesting readiness.
pnpm ops:check --url https://your-saas.example.com --ready --requests 20 --concurrency 2
pnpm test:recovery:d1
pnpm test:recovery:postgres
```

The bounded probe records status counts and p50/p95/max response times, with at
most 100 requests, concurrency five and a five-second request timeout. It is a
smoke measurement, not sustained business-load or capacity acceptance.

Recovery drills accept no existing database target or connection string. D1
creates disposable local databases; PostgreSQL starts its own PostgreSQL 17
Docker container without publishing network ports. Both seed fixture accounts,
sessions, credits and file metadata, export into a private ignored directory,
restore to a fresh destination, verify the password hash and row counts, then
check that restored ledger triggers still debit exactly once. PostgreSQL also
checks RLS, and D1 checks foreign-key integrity. CI runs both drills.

D1 restoration creates all tables, imports data with deferred foreign keys, then
installs indexes/triggers/views. This avoids exported table-order failures and
replaying ledger triggers against already restored balances. The drill source is
quiescent: a real multi-step export needs a write pause or a consistent provider
snapshot. PostgreSQL uses a custom-format pg_dump/pg_restore.

Artifacts stay under `.sextant.local/recovery/`; only `result.json` is publishable.
These drills establish local database recovery, not hosted PITR, R2 object backup,
or successful HTTP login after restore. See [the operations runbook](OPERATIONS.md)
for alert thresholds, hosted recovery and launch gates.

## Durable AI generation

`POST /api/ai/tasks` accepts `{ kind, text, targetLang?, decisionModel?, voice? }` with a UUID
`Idempotency-Key`. Kinds are `summarize`, `translate`, `chat` (one independent
question), `image`, `taglines`, `decision` and `speech`; translation requires a supported target language; see Translation controls below.
Decisions accept `decisionModel: "clef" | "clef-flash"` (default `clef`); other
kinds reject that option. Taglines accept up to 2,000 characters, and support
tickets require 10–4,000 characters. Responses are 202
with a task, 400 for invalid input/key, 402 for insufficient credits, 409 for key
reuse with different input, 413 for oversized bodies, 429 for capacity and 503
for unavailable inference/storage. `GET /api/ai/tasks` lists the owner's latest
50 tasks; `GET /api/ai/tasks/:id` returns an owned task or 404. Both require a
session and use no-store caching. Legacy synchronous AI POST routes return 410.

A reservation atomically creates the task and debits one available credit. A
successful result commits with a zero-amount ledger marker and one usage event;
a terminal failure releases the credit once. Retries with the same key return
the same task, even after settlement. Result persistence and settlement share a
database statement/transaction on both D1 and PostgreSQL. The playground retains
results across refresh and polls queued/running tasks through TanStack Query.

Limits are 64 KiB per request body, 16,000 text characters (1,000 for images),
1,024 generated text tokens, 32,000 output characters, three pending tasks per
user and 100 accepted tasks per deployment over a rolling 24 hours. The daily
cap includes failed tasks and reservations; it bounds attempts, not a promised
currency budget. Text uses `@cf/meta/llama-3.3-70b-instruct-fp8-fast`; images use
`@cf/black-forest-labs/flux-1-schnell` with four steps. Images are checked for the
expected base64/JPEG response and saved as owned R2 files subject to file quotas.
Taglines use the text model with a JSON schema and require five distinct nonempty
strings of at most 160 characters. Decisions use `@cf/cloudflare/clef` or
`@cf/cloudflare/clef-flash` with typed urgency, team and severity questions.
Provider probabilities, chosen team, score and legend are validated before
settlement. Both results are JSON strings in the existing task `result` field;
see `src/lib/ai-results.ts` for the structured schemas. The UI parses and renders
them without executing generated markup. Malformed results fail/refund.
Speech accepts up to 1,000 English characters and eight allowlisted voices
(default `luna`); see `src/lib/ai-speech.ts`. Speech uses `@cf/deepgram/aura-2-en`with explicit MP3 encoding. Read the binary
stream with a separate 30-second deadline and a 4 MiB cap, validate its MP3 header,
and save it as an owned R2 file. Task results use the same authenticated download
URL as generated images. File quotas apply; malformed audio and failed storage
release the credit, and failed settlement cleans the generated object. Stream
cancellation bounds local resource use, not guaranteed provider compute costs.
Supported image editing and streaming conversations are not included.

Queues carry task IDs only. Each task permits one model attempt under a
three-minute lease with a 90-second invocation deadline. Queued work expires
after 15 minutes. Five-minute Cron maintenance republishes unpublished tasks
and releases expired queued/running reservations. Provider timeout or ambiguous
persistence does not automatically invoke the model again; the user may submit
a new key after the task settles. External computation cannot be guaranteed to
cancel on timeout. Exactly-once external model execution is not claimed.
Raw source is cleared on terminal settlement; output remains in the account's
recent task history. Changing a saved model configuration fails/refunds pending
work rather than silently changing its model. Infrastructure failures log fixed
event labels only. Review provider pricing and account limits before opening a
public workload; no paid-plan upgrade is performed by these commands.

The consumer rechecks the current owner after acquiring its lease and before
inference. A missing account, deletion marker or unexpired ban fails the task
with `account_unavailable` and releases its reserved credit once. An expired ban
permits execution. An owner lookup failure fails closed without provider work.
This check does not recall a provider request already in flight when a ban begins.
The generation unit tests cover owner lookup failures and unavailable accounts;
the shared Worker integration suite verifies permanent, temporary and expired
bans, provider call counts and atomic ledger outcomes on both databases.

Hosted Workers require both `AI` and `JOBS` bindings. Add `--ai` to each staging
command that regenerates configuration, including `staging:deploy`, to enable
Workers AI explicitly. The local test harness uses `AI_TEST_BASE_URL` with one
fixed loopback origin in `APP_ENV=test`; never set it on a hosted Worker.

`pnpm test:ai:hosted` verifies real text generation on the configured dedicated
Sextant staging origin; `--image` adds one image generation. `--structured` runs
only one tagline task and one Clef task instead, and cannot be combined with
`--image`. `--speech` instead exercises one saved MP3 task and cannot be
combined with the other modes. This tests real inference only when explicitly run; local fixtures
do not prove model availability or provider billing. It creates two
fixture accounts, checks ownership/idempotency/credits and writes sanitized
results under ignored `.sextant.local/ai-acceptance/`. It requires the deployed
revision to match the checkout, staging noindex, disabled email verification and
the private test-mailbox configuration. Fixture accounts/results remain in the
dedicated test environment. The script never changes plans or production data.
See `docs/archive/AI-ACCEPTANCE.md` for observed results and remaining scope.

## Account lifecycle and private browser state

Private Query data is keyed by authenticated account; changing the session
remounts form state and cancels/removes previous private queries. Logout clears
private state. Request cancellation prevents an old response from repopulating
the next account's view. Checkout idempotency remains enforced server-side.

Settings uses `POST /api/account/delete` with explicit `confirmation: "DELETE"`
and an optional current password. Without a password, the session must have
been created within five minutes. The endpoint accepts no target user id and
requires the configured Origin. Administrator accounts, credit debt, unresolved
checkouts, nonterminal subscriptions, uploads and generation block deletion.

Deletion first stores a durable marker. Database guards prevent new file,
checkout and generation reservations, including requests authenticated before
cleanup began. Each attempt removes at most ten owned R2 objects and ten owned
KV demo keys. Retry the same Settings action after a cleanup failure or batch
limit; do not remove the marker by hand while work is pending. The final database
delete removes profile, credential accounts, sessions, API keys, notifications,
file metadata and generation output. Financial orders, subscriptions and ledger
records keep their existing nullable owner references for reconciliation.

The generic Better Auth user-deletion feature stays disabled, and its admin
remove-user endpoint is blocked to prevent bypassing this application policy.
Independent newsletter/waitlist opt-ins and external payment-provider records
are separate records; deleting the app account does not delete those subscriptions
or imply a refund. Existing backup retention also applies. KV demo writes expire
within one hour and recheck owner availability after writing. Legacy orphan KV
keys from earlier versions require the deployment owner's retention sweep.

When verification is required, signup and login offer verification resend with
clear failure feedback and a one-minute UI cooldown. Existing server abuse
limits still apply. No mail-provider credentials are exposed to the client.

### Account lifecycle acceptance (2026-11-25)

The #59 change passed 120 unit tests, 37 integration tests per database (one
provider-specific test skipped), and 18 browser tests per database. Both email
authentication suites passed four HTTP cases and two browser cases, including
verification resend failure/success/cooldown. Formatting, lint, typechecking and
the SaaS build passed. Runtime tests used disposable local Workers with D1 or
PostgreSQL; this does not establish hosted account-deletion acceptance.

The browser journey retains one document and QueryClient while account A logs
out and account B registers. It checks balances, private files, API keys and
saved generation output. Initial list requests are canceled before mutation
refresh so a response begun before an upload cannot hide the new file.
Deletion checks cover recent-session/password proof, ownership, active billing,
pending checkout/generation, credit debt, administrator protection and retryable
cleanup failure. Both stores retain financial records with null account links.

## Administrator account management

`GET /api/admin/users` accepts `q` (up to 100 characters), `role` (`all`, `user`,
`admin`), `status` (`all`, `active`, `banned`), `limit` (1–50, default 10) and
`offset` (0–10,000). Results use stable descending creation time/id ordering and
one extra row to report `hasMore`; no unbounded account/credit join is loaded.
Search treats `%` and `_` literally, folds ASCII case, and preserves other
characters identically on D1 and PostgreSQL. Narrow the search beyond the offset
cap. Offset pages can move when accounts are created during browsing.

`GET /api/admin/users/:id` returns only the documented profile/status/balance
fields. `POST /api/admin/users/:id/actions` requires a same-origin administrator
session and `confirmation: "CONFIRM"`. Supported actions are `set-role`
(`role: "admin" | "user"`), `ban` (a 1–240-character reason without controls,
`expiresInDays: 1..365 | null`), `unban` and `revoke-sessions`. Every action revokes
existing target sessions. An active ban also blocks API-key use; expiry permits
fresh authentication. Private responses are not cached. Administrator reads use a separate 120/minute
user limit; mutations retain their 10/minute limit.

The actor cannot modify their own account. Authorization and target availability
are checked again within the mutation transaction, requiring a different active
administrator with a valid session. D1 batches and a PostgreSQL user-table lock
serialize reciprocal demotion/ban attempts, preserving an active administrator.
Accounts with deletion in progress are excluded from mutation. Generic Better Auth
`/admin/*` endpoints are disabled at both the application route and normalized auth
middleware so role updates, impersonation or deletion cannot bypass this policy.
Manage initial administrator assignment through the existing database setup.

The administrator UI uses the existing component system and account-scoped Query
cache. It includes explicit confirmation, empty/loading/error states and retries.
Implementation is independent; official Better Auth admin documentation was
checked on 2026-11-25 as a contract reference, not copied implementation.

### Administrator acceptance (2026-11-25)

Both disposable database integrations passed 41 cases (one provider-specific
skip). D1 and PostgreSQL browser suites each passed 19 cases, including actual
search, filters, page boundaries, safe details, confirmation, ban/unban and
recoverable read failure. Browser screenshots were visually inspected. The
120 unit tests, formatting, lint, typechecking and SaaS build passed. Tests also
cover literal wildcard/long-email searches, generic endpoint bypass rejection,
non-admin/anonymous/origin/intent denial, session/API-key bans and concurrent
reciprocal demotion. This is local Worker acceptance; no real customer accounts
were administratively modified.

## Independent monitor and hosted recovery

`pnpm ops:monitor --state <private-state.json>` checks authenticated readiness,
then signs into a dedicated synthetic account, reads credits/files, and signs out.
Provide `OPS_MONITOR_URL` (HTTPS origin), `OPS_TOKEN`, `OPS_SYNTHETIC_EMAIL` and
`OPS_SYNTHETIC_PASSWORD` through the process environment. It logs fixed status
labels and latency only. Never use a customer account for this probe.

`.github/workflows/monitor.yml` requests execution independently of Cloudflare every 15 minutes
when repository variable `OPS_MONITOR_ENABLED=true`; configure `OPS_MONITOR_URL`
and secrets `OPS_MONITOR_TOKEN`, `OPS_SYNTHETIC_EMAIL`, `OPS_SYNTHETIC_PASSWORD`.
Manual dispatch uses the same checks and serialized state. Only completed main
schedule/manual runs supply state; PR artifacts cannot replace it. State artifacts
contain counters/event hashes only and expire after seven days. Scheduling may be
delayed, and GitHub outages, disabled workflows, missing secrets or missing state
require operator attention. This is not a one-minute availability SLA.

Mail remains off unless `OPS_ALERTS_ENABLED=true`. Enabling ongoing delivery also
requires repository secrets `OPS_ALERT_FROM`, `OPS_ALERT_TO`, `OPS_RESEND_API_KEY`
(the CLI uses `RESEND_API_KEY`). Three consecutive failed checks create a failure
notification; recovery creates one transition notification. The monitor reserves at most two notification events per rolling 24 hours,
counting ambiguous sends against that budget, with no repeated failure reminders.
Provider idempotency and bounded retries protect ambiguous sends. The budget is
persisted before each delivery attempt; retrying extends that event's reservation. Keep the state;
deleting it loses the local rolling history. Do not enable delivery without the
owner's approval of its inbox and ongoing messages.

For an expressly authorized two-message staging test only, set
`OPS_TEST_ALERTS_AUTHORIZED=two-staging-messages` and run
`pnpm ops:monitor --state <dedicated-test-state.json> --test-alerts`. It observes
three readiness failures using an invalid test credential, restores the valid
credential and checks the actual business paths. It sends the fixed Failure test
and Recovery test subjects, with status/time only. Preserve the test state and do
not reuse it for regular monitoring. Provider acceptance and actual inbox receipt
must be recorded separately.

`pnpm test:recovery:hosted` provisions a fresh D1 database, R2 bucket, KV namespace
and Worker for fixtures, and another fresh set for recovery. It accepts no existing
resource or restore destination. Run from a clean committed worktree with Wrangler
authentication, `CLOUDFLARE_ACCOUNT_ID`, `OPS_WORKERS_SUBDOMAIN` and a separately
stored random 32-byte `OPS_BACKUP_KEY` encoded as 64 lowercase hex characters.
It performs eight credit requests at concurrency four across two fixture users,
asserts ownership and idempotency, freezes fixture writes, encrypts SQL and owned
object copies with AES-256-GCM, and restores into the new resources. Post-restore
HTTP sign-in, checksums, credit state and fresh/idempotent debits must agree.

The drill creates no queues, Cron, model calls or payments. Private auth outbox
objects are excluded from backups and removed with the disposable buckets. A
short-lived cleanup Worker with a per-run bearer secret empties only newly created
buckets, then the drill deletes its Workers/databases/namespaces. Inspect cleanup
results, especially after interruption. `.sextant.local/hosted-recovery/` retains
the encrypted archive, safe result and private resource/command diagnostics;
plaintext SQL/object scratch files are removed. Keep the key in separate secure
storage. This fixture drill does not install a production backup schedule, prove
PostgreSQL hosted restore, or establish production traffic capacity or an RPO/RTO.

## Newsletter synchronization

See `archive/NEWSLETTER-ACCEPTANCE.md` for supported providers, durable intent, bounded
retries, interrupted-call reconciliation, destination pinning and external
acceptance limits. New database migrations add per-subscriber sync state; apply
migrations before deploy. `local` requires no external configuration. Resend uses
`NEWSLETTER_RESEND_API_KEY`, separate from transactional mail; Beehiiv uses
`BEEHIIV_API_KEY` and `BEEHIIV_PUBLICATION_ID`. The former MailCheap placeholder
is unsupported and returns configuration errors instead of success.

`pnpm test:newsletter` and `pnpm test:postgres:newsletter` run provider failure,
retry and concurrency acceptance against the fixed local contact double. These
commands do not send real mail or create remote contacts. Never configure
`NEWSLETTER_TEST_BASE_URL` outside the loopback test harness. Content builds use
the existing `PUBLIC_SAAS_SITE_URL` for their public preference form.

## Browser analytics configuration and acceptance

`pnpm test:analytics` runs isolated browser contract acceptance for disabled,
Cloudflare, GA4, Umami, Plausible and Clarity configurations against both apps.
It starts disposable local apps and substitutes every external provider script;
it never sends live analytics. Use `pnpm test:e2e --analytics google` to run one
provider. The ordinary browser suite enforces disabled analytics in its harness.

Public build variables are listed in `apps/content/.env.example` (`PUBLIC_`) and
`apps/saas/.env.example` (`VITE_`), and referenced in both `.dev.vars.example` files.
Set them in app `.env.local` files or export them to the build process; they are
not Worker secrets. Rebuild the affected app after a change.
[Browser analytics](BROWSER-ANALYTICS.md) documents all keys, production-only
defaults, independent app configuration, provider dashboard requirements and
remaining live-provider acceptance. Server `ANALYTICS_PROVIDER` is unchanged.

## Independent-project template updates

`pnpm project:update --target PATH --ref REVISION --output PATH` prepares a local
revision-to-revision review bundle. `--dry-run` previews without writes, and
`--verify --output PATH` checks bundle completeness and SHA-256 hashes. The command
does not fetch, apply, commit, push, install, migrate or deploy. No new environment
variables are required. See [template updates](TEMPLATE-UPDATES.md) for independent
Git history, protected configuration/migrations, three-way conflicts and acceptance.

## Guided launch configuration

`pnpm project:launch` previews origins/custom-domain settings and GitHub deployment
requirements for a generated independent project. `--write` changes local public
configuration, `--github` configures repository variables with deployment disabled,
`--sync-secrets` optionally uploads only required deployment credentials through
stdin, and the separate `--enable-deploy` verifies metadata before enabling future
main deployments. See [launch configuration](LAUNCH-CONFIGURATION.md).

Both CI app build steps now receive their allowlisted browser analytics repository
variables. The app `.env.example` files list the public names. These are distinct
from Worker runtime secrets and from server Analytics Engine configuration.
Generated projects also require `SEXTANT_DEPLOY_ENABLED=true`; missing that explicit
opt-in skips deployment while checks continue. PRs run checks and do not create
preview deployments in this workflow.

### Owned image caption tasks

`POST /api/ai/tasks` accepts `kind: "caption"`, an owned uploaded `fileId`, a
`captionStyle` of `brief` (default), `detailed` or `alt-text`, and `text` containing
1–1000 characters of additional instructions (use `Describe this image.` when
none are needed). External image URLs are not accepted. Upload through the existing
file endpoint, then submit only the file ID. The worker rechecks ownership, ready
metadata, size and file signature at execution; missing/deleted/unowned/malformed
files fail and release the reservation. Replaying a completed request still returns
its saved result if its source file has since been deleted.

Inputs support JPEG, PNG and WebP up to 4 MiB, with a 10-second storage-read bound.
Signature checks are not a full decoder; the provider can reject unsupported or
corrupt image content. Gemma 4 captions use at most 1024 completion tokens and must
finish normally, return nonempty text of at most 8000 characters and no refusal.
Output is rendered as plain text. Uploaded images remain private user files and
count against storage quota until deleted. No schema migration, dependency or
additional environment variable is required.

`pnpm test:ai:hosted --caption` uploads the original sailboat fixture and runs one
real caption task on dedicated no-index staging. It verifies private files/tasks
and one credit across repeated requests; use independently of other acceptance
modes. Controlled model doubles and real inference are recorded separately.

### Image model choice and editing

`POST /api/ai/tasks` accepts `imageModel: "schnell" | "klein-4b" | "klein-9b"`
for `kind: "image"` (Schnell is the default). `kind: "edit-image"` requires an
owned `fileId`, 1–1000 characters of `text`, a Klein `imageModel` (4B by default),
and optional `editStyle: "custom" | "watercolor" | "studio" | "illustration"`.
Fields for unrelated kinds are rejected before credit reservation.

Editing uses one private JPEG/PNG/WebP source up to 4 MiB. The provider requires
references smaller than 512 pixels on each side. The browser resizes larger local
images to fit 511 × 511 before upload; API callers must meet the same dimensions.
The worker rechecks ownership, ready state, signatures, dimensions and read bounds.
The source remains in Files; deleting it before processing can fail the task and
refund its credit. Klein generation/editing requests fixed 512 × 512 output through
the documented multipart binding. No server-side remote image URL is fetched.

Generated JPEG/PNG results are bounded to 8 MiB and 2048 pixels per side, validated
by signature/dimension headers and stored as a separate owned file. These checks
are not full decoding; browser fixtures exercise decoding and saved previews.
Invalid output, quota/storage errors and stale settlement follow refund/cleanup
contracts. As with all image generation, review correctness before publication.

`pnpm test:ai:hosted --edit` runs one real Klein 4B edit on the original fixture.
`--edit --model klein-9b` explicitly chooses one 9B edit. `--image --model klein-4b`
or `klein-9b` exercises generation (plus the existing text task). These are bounded
opt-in provider calls, distinct from controlled fixture tests and internal credits.
No paid-plan upgrade, new dependency, secret or migration is performed. Sextant
uses Workers AI for these capabilities; it does not claim fal integration.

### Isolated test server readiness

Test commands check their fixed loopback ports before starting databases or
migrations. Stop an earlier preview/test run when a port is occupied; the harness
never kills an unrelated process. The SaaS health check must return the unique
revision for this run and the `test` environment; a healthy old server fails
readiness. An early spawned-server exit also fails before browser acceptance.
The committed source revision is still recorded separately in the test report.

This closes the #98 failure where an orphaned review preview returned healthy
while fixture SQL/mailbox checks targeted a different run directory. The contaminated
run is invalid acceptance evidence; repeat in a clean runtime.

### Saved source search

Set Worker variable `AI_SEARCH_GATEWAY_ID` to the gateway ID (for example
`default`) to opt into Cloudflare Web Search. Supply gateway credits or configure
a Ceramic, Exa or Linkup provider key on that gateway. `AI_SEARCH_BYOK_ALIAS`
optionally selects an explicit stored-key alias; missing explicit aliases fail
instead of falling back to gateway credits. Omission allows Cloudflare's default
key/credit selection. Provider keys stay on the gateway, never in the browser or
request. Changing gateway access requires separate owner acceptance.

`POST /api/ai/tasks` accepts `kind: "search"`, `text` with a 1–1024 character
query, and optional `searchProvider: "ceramic" | "exa" | "linkup"` (Ceramic by
default). A missing/invalid gateway or binding returns 503 before reservation.
`GET /api/config` exposes only an `aiSearch` availability flag, with the existing
60-second cache. It checks configuration, not available credit or remote key
validity. Queue execution rechecks access and reserves/commits/releases one
internal credit using the same contract as generation.

The adapter bounds each search to five results, 64 KiB and a 30-second deadline.
URLs must be HTTP(S) without embedded credentials; titles/snippets are bounded
and rendered as plain text. Links open with `noopener noreferrer`. The Worker
does not fetch result URLs. Provider metadata and source query are not copied into
the saved result; the task input clears on terminal settlement. No results is a
valid saved empty state; provider/configuration/validation failures refund once.
A timeout bounds the task and attempts stream cancellation, but cannot promise
cancellation of provider billing. Internal template credits are not provider fees.

The loopback harness sets a fixture gateway and serves controlled search responses
without external calls. Live provider acceptance requires an explicitly enabled
gateway with usable credits/keys; passing fixtures do not establish real search.
No schema migration or dependency is introduced.

`pnpm test:ai:hosted --search` runs one real Ceramic search against dedicated
staging with an explicitly configured gateway. `--search --provider exa` or
`linkup` selects another provider. It never loads credits or creates provider
keys. An unavailable provider run remains failed acceptance even when its refund
is verified; successful source delivery needs a separate receipt.

A search-provider HTTP 402 settles the task with `search_payment_required`, returns its credit and tells the user to ask the site owner for provider access. Other upstream payloads remain private. Configure gateway funding or a provider key before preparing a new attempt.

## Translation controls (#94)

`translate` accepts `sourceLang` (`auto` by default) and required `targetLang`: `en`, `es`, `fr`, `de`, `pt`, `ru`, `zh`, `ja`, `ko`, or `ar`. Explicit identical pairs, unknown languages and language fields on other task kinds are rejected before credit reservation. Existing requests that omit `sourceLang` continue to auto-detect.

The English UI exposes source and target selectors and a swap action. Automatic source detection cannot be swapped. Swapping preserves typed source text and existing results; change the source text when reversing the translation. Persisted version-1 results contain the requested pair and translated text; older plain-text results remain readable. Selecting a different pair creates a new request fingerprint. Each generation retains the shared one-credit settlement and private-result rules.

The implementation uses the existing Workers AI Llama text model, rather than TanStarter's m2m100. The ten languages are interface options, not a guarantee of equal translation quality. Review generated text for the intended audience. No new binding, credential or database migration is required.

`pnpm test:ai:hosted --translate` performs one English-to-French generation on the dedicated staging Worker, checks saved labels, cross-user denial and three requests with one settlement. It does not assess all language pairs.

## Reusable server cache (#102)

`apps/saas/src/server/server-cache.ts` provides `createCacheKey`, `getOrSetCache`, `deleteCache` and `deleteCacheByPrefix`. Pass the existing optional `KV` binding, a Zod result schema, an authoritative fetcher and an integer TTL from 60 to 86400 seconds. `CACHE_TTL` names common durations. `enabled: false` bypasses reads/writes; a missing binding, malformed value or failed cache operation falls back to the original fetcher. Fetcher errors propagate. No new variable or migration is required.

```ts
const value = await getOrSetCache({
  kv: env.KV,
  key: createCacheKey("public-list", revision),
  ttlSeconds: CACHE_TTL.publicList,
  schema: resultSchema,
  fetcher: fetchPublicList,
});
```

Only validated JSON values up to 64 KiB are cached. Each KV operation has a one-second waiting budget; Cloudflare may still finish an operation after that deadline. Segment encoding and trailing separators make prefix groups distinct. Keys live under `server-cache:v1:`, separate from the owner-scoped demo and internal maintenance data. Keys must fit 512 UTF-8 bytes. Avoid personal data or secrets in keys and never cache authorization, entitlements or payment decisions.

Exact invalidation reports success/failure. Prefix invalidation lists 100 keys per page and deletes in batches of ten, defaulting to three pages (maximum ten); a returned cursor resumes the sweep. `complete` is false when a listing/deletion fails or the page budget is exhausted. A failed deletion requires another sweep from the beginning. KV is eventually consistent: invalidation is best-effort and concurrent/late writes can repopulate entries. Use short TTLs and deployment/schema version segments instead of relying on an immediate cross-region deletion barrier.

`/api/config` uses the helper with a public response schema and a 60-second TTL. Unavailable/corrupt KV therefore cannot break the public configuration endpoint. The authoritative flags still control actual server operations; cached flags only inform presentation. Existing owner-scoped demo endpoints retain their explicit 503 behavior without a binding.

## Operator payment alerts (#101)

Set `PAYMENT_ALERT_PROVIDER` to `discord` or `feishu` only after configuring the selected server-only `DISCORD_WEBHOOK_URL` or `FEISHU_WEBHOOK_URL`. `FEISHU_WEBHOOK_SECRET` optionally signs requests for a bot with signature verification enabled. `none` is the default. `PAYMENT_ALERT_TEST_BASE_URL` is restricted to the local `APP_ENV=test` harness and must never be deployed. Apply both deployment-specific migrations before enabling alerts. See [Payment alerts](PAYMENT-ALERTS.md) for contracts, failure/replay and acceptance.

`GET /api/admin/payment-alerts` lists at most 50 failed rows without destination hashes or secrets. `POST /api/admin/payment-alerts/retry` accepts `{ id, acknowledgeDuplicateRisk: true }` only from an administrator and requires the original destination configuration. The Admin payment-alert panel exposes these operations; a replay can duplicate an earlier message when the original outcome was unknown.

Payment alert configuration acceptance uses `pnpm test:payment-alerts:config` (D1)
and `pnpm test:postgres:payment-alerts:config` (PostgreSQL). These start isolated
Workers with alerts disabled and with missing provider configuration, proving
settlement still succeeds without an alert or duplicate grant.
Use `pnpm test:integration --payment-alerts` for focused delivery/recovery checks.

### Private file upload policy and pages (#106)

`FILE_MAX_BYTES` sets a positive user-upload byte limit up to 10485760 (default).
`FILE_ALLOWED_EXTENSIONS` is an optional comma-separated extension list; empty
allows every extension. Invalid policy fails closed. See [Storage](STORAGE.md)
for private folder fields, pagination cursors, quota semantics and AI exceptions.

Run `pnpm test:storage` or `pnpm test:postgres:storage` to verify configured upload
limits through the actual Worker with isolated storage.

### Blog metadata and pagination (#110)

`pnpm --filter @sextant/saas validate:blog` validates the same English frontmatter
contract used by the application and runs automatically before a SaaS build.
Configure `siteConfig.blog.pageSize`; see [Blog authoring](BLOG.md).

### Chat loader acceptance (#116)

`VITE_CHAT_IN_DEVELOPMENT` defaults to false; production needs no development override. `node scripts/test-runtime.mjs e2e --site-config --chat` runs intercepted local widget acceptance with the explicit opt-in. The normal site-config run verifies development makes no chat configuration/embed request. Both variants use no real Crisp communication. The public variable is documented in `apps/saas/.env.example`; the existing server-side `CRISP_WEBSITE_ID` remains in `.dev.vars.example`.

### Authentication method selection (#118)

`AUTH_CREDENTIALS_ENABLED`, `AUTH_GOOGLE_ENABLED` and `AUTH_GITHUB_ENABLED` are server variables. Unset/empty preserves existing defaults; `true` enables the method and any other explicit value disables it. Google/GitHub still require both provider credentials. Select at least one usable method before deployment. A configuration with no usable method shows setup feedback and cannot create a new session through those methods.

Disabled credentials reject direct email sign-up/sign-in. Disabled social providers reject direct starts, linking and callbacks, including normalized Better Auth paths. Existing sessions, sign-out, profile/password management and recovery remain available under their existing authorization rules; changing the flag is not a session revocation operation. Public configuration may be cached for up to 60 seconds but server checks remain authoritative. Disabling a method during an OAuth round trip rejects its callback; owners should plan transitions accordingly.

Credential fields disappear in an OAuth-only configuration. Unconfigured social buttons remain visibly unavailable as in the template default. Google consent and real owner provider credentials retain the separate acceptance boundary in `archive/AUTH-ACCEPTANCE.md`.

`pnpm test:auth:methods` and `pnpm test:postgres:auth:methods` run disabled-all and OAuth-only server/browser fixtures. The OAuth-only case uses the existing signed loopback Google double and tests actual consent, session creation and logout; no external identity provider receives a request.

### SaaS public discovery (#117)

Configure `PUBLIC_SITE_URL` and `NO_INDEX` as described in `PUBLIC-SEO.md`. `pnpm test:seo` exercises enabled/disabled blog discovery against actual local SSR/Worker routes. It temporarily changes the public blog flag and restores it; run it alone in that checkout. No search-engine submission or remote indexing is performed.

### Cloudflare transactional email acceptance

`EMAIL_PROVIDER=cloudflare` uses the Cloudflare Email Service `send_email` binding
named `SEND_EMAIL`. Onboard the sending domain and configure `EMAIL_FROM`; the
binding receives the rendered message object. Follow the official provider setup:
https://developers.cloudflare.com/email-service/get-started/send-emails/ .
Missing bindings and rejected sends fail the durable job and retain bounded
retry/failure visibility. They do not log the message as a substitute for delivery.
Resend requires its key and verified sender; local generated projects use the
private `test` provider. Observed Resend inbox receipts do not establish Cloudflare
delivery. The adopting owner must validate their sender and actual recipient flow.

### Concurrent subscription checkout

Subscription checkout atomically reserves or resumes one `creating`/`pending`
order per account. Concurrent UUID request keys reuse that order and its provider
idempotency key. Request aliases persist every supplied UUID so an old key cannot
create a different checkout after expiry; the migration backfills original keys.
Nonterminal subscriptions, including `unpaid` and `paused`,
require the billing portal; one-time credit packs remain independently purchasable.
An existing checkout is retrieved from Stripe before returning its URL. Completed
checkout waits for signed settlement; expired checkout frees the reservation and
returns 409, after which the caller starts a new request key.

Subscription sessions have an immutable expiry 24 hours after order creation.
Interrupted creation can resume with any new key during the first 23 hours.
During the last hour, callers wait for expiry instead of risking a new session
outside Stripe's allowed expiry range. After expiry, recovery retrieves a known
session or searches up to 1,000 customer sessions for the order's metadata before
releasing an unresolved reservation. Provider errors or incomplete search fail
closed; an operator must reconcile larger histories. Already completed payment
never frees a subscription slot just because a webhook is delayed. Legacy
sessions use their actual provider status and expiry; a nullable expiry column
preserves their original creation parameters on idempotent retries.

The upgrade backfills request aliases for owned orders and leaves existing
checkout parameters unchanged. It does not merge or cancel duplicate provider
sessions created before the fix. Reconcile any such historical duplicates in the
provider dashboard before enabling recurring purchases for those accounts.

## Backend reliability acceptance

See [the backend ledger](archive/BACKEND-ACCEPTANCE.md) for executable contracts,
current evidence and external launch gates. The regular D1/PostgreSQL integration
suites inject a task-specific database claim failure, observe queue handling and
recover the same task through scheduled maintenance. These are disposable local
fixtures; they do not alter staging or send external messages.

### Checkout conflict recovery

`POST /api/checkout` returns `{ error, retryWithNewKey }` for 409 conflicts.
Only confirmed expiry sets `retryWithNewKey: true`, including replay of an
already-expired order. Clients may discard the old UUID for the next user attempt
only on that explicit flag. Provider/network failures, product-key mismatch and
completed or existing subscriptions preserve the key. The pricing page follows
this contract and never automatically starts another payment request.

## Stripe payment modes

`STRIPE_MODE` defaults to `test`; live keys never enable live mode implicitly.
`live` requires `APP_ENV=production`, an HTTPS public origin, a matching live
secret/restricted key and no Stripe provider-double endpoint. Staging/local
acceptance pins test mode. Canonical provider objects and verified events must
match the selected mode before reconciliation. See [Payment modes](PAYMENT-MODES.md)
for the production setup and rollback procedure. Implementation fixtures prove
the contracts only; no live charge or production activation is part of acceptance.

## Configurable commerce

Edit `apps/saas/src/config/commerce.ts` for signup credits, plan limits and
monthly/yearly subscriptions or credit packs. `STRIPE_PRO_YEARLY_PRICE_ID` is the
optional default yearly price; custom products declare their own `priceEnv` names.
See [Commerce configuration](COMMERCE.md) for validation, migration, retirement
and settlement rules. Apply D1 migration `0012_catalog-snapshots` or PostgreSQL
`0009_catalog-snapshots` before deploying.

Focused local checks are available as `pnpm test:integration --suite catalog`
and `pnpm test:postgres --suite catalog` (`payments` and `entitlements` are also
supported). The default commands still run the full regression suite.

## Reusable environment profiles

Use `pnpm environment plan --profile deploy/staging.example.json` to preview
a public per-project profile without provider calls or writes. Copy and edit the
example before `setup`, `secrets`, `migrate`, `deploy` and `check` with the same
`--profile` path. See [Deployment profiles](DEPLOYMENT-PROFILES.md).

Legacy `staging:*` commands adopt explicit service settings and start a new
profile with Cron paused, then
reuse their saved profile. `--email` and `--google` can coexist. Omitted flags
never clear stored secrets or turn off existing providers. Use explicit
`--no-email`, `--no-google`, `--no-ai`, `--no-cron`, or `--cron "0 * * * *"`
for selected changes. `deploy:setup` preserves existing Cron schedules; fresh
exports start with Cron paused. Enable recovery deliberately after reviewing
account capacity.

`pnpm stripe:catalog` prints catalog terms and expected variable names without
network calls. `pnpm stripe:catalog --verify` reads matching Stripe test prices
and validates them without creating or changing any provider object.
`stripe:setup --legacy-sextant-acceptance` is the historical Sextant-only
provisioning helper, not a generic project bootstrap.

## Capability presets

Use `project:create --preset free-tool|subscription-saas|ai-credit` for a product
configuration; omission retains the full template demo. Edit
`packages/site-config/src/capabilities.ts` to choose modules,
`apps/saas/src/config/commerce.ts` for plans/products, and
`packages/site-config/src/site.ts` for branding and built-in/business navigation.
See [Capabilities](CAPABILITIES.md). `pnpm test:integration --suite capabilities`
checks the configured backend contract; `node scripts/test-runtime.mjs e2e
--capabilities` checks the visitor journey. Add `--missing-ai` for the explicit
unconfigured-provider state and `--postgres` for the alternate adapter.

`pnpm test:capabilities [--missing-ai]` runs the focused public-capability browser journey. See `docs/CAPABILITIES.md` for adapter contract commands.

## Growth content publishing

See [content publishing](CONTENT-PUBLISHING.md) for the draft/publish/rename/withdraw
workflow and [growth roadmap](GROWTH-ROADMAP.md) for staged integrations.
Run `pnpm test:content` for isolated lifecycle builds. Run `pnpm test:content:urls`
for an isolated content build and real local Worker URL/redirect acceptance on
loopback port 8788 (refuses occupied ports and stops its own process afterward). `pnpm build:content` includes
the generated-page validation gate and Pagefind. Set `PUBLIC_SITE_URL`,
`PUBLIC_SAAS_SITE_URL` and optionally `PUBLIC_NO_INDEX` before content builds.

## Product analytics

See [PostHog](POSTHOG.md). Apply D1 `0013_growth-analytics.sql` or PostgreSQL
`0010_growth-analytics.sql` before enabling server events. New settings:
`POSTHOG_ENABLED`, `POSTHOG_PROJECT_TOKEN`, `POSTHOG_HOST`, `POSTHOG_CONTENT_ORIGIN`;
browser builds use `PUBLIC_` / `VITE_POSTHOG_PROJECT_TOKEN` and corresponding hosts.
Content can additionally set `PUBLIC_POSTHOG_HANDOFF_ORIGIN`. Project tokens are
public ingestion credentials, never personal/admin API keys. Use `pnpm test:growth`
and `pnpm test:growth:browser`; test overrides are loopback-only.

## Optional Ghost content and rebuilding

See [GHOST.md](GHOST.md) for the complete publishing/preview/recovery runbook.
Build variables: `CONTENT_SOURCE=local|ghost|both`, `GHOST_URL`,
`GHOST_CONTENT_API_KEY`, `GHOST_ALLOW_EMPTY=false`, and existing public origins and
`PUBLIC_NO_INDEX`. Keep Ghost keys build-only. GitHub `GHOST_CONTENT_ENABLED=true`
must agree with a remote source; both publication workflows consume those settings.

Commands: `pnpm test:ghost` exercises isolated HTTP-fixture builds;
`pnpm content:check-config` validates deployment source switches;
`pnpm content:check-head` refuses publishing an obsolete main revision;
`pnpm deploy:content-trigger` deploys the optional independent trigger Worker.
Its runtime values are `GITHUB_REPOSITORY`, `GITHUB_REF`, `GHOST_WEBHOOK_SECRET`
and `GITHUB_ACTIONS_TOKEN`; configure them separately from both apps.
Test-only build variables `SEXTANT_CONTENT_TEST=true`, `GHOST_TEST_BASE_URL` accept
only a loopback HTTP origin. No real Ghost or GitHub request is made by that test.

## Optional support chat

See [CHAT.md](CHAT.md) for provider setup, account boundaries and real inbox
acceptance. SaaS runtime variables: `CHAT_PROVIDER=none|crisp|chatwoot`,
`CRISP_WEBSITE_ID`, `CHATWOOT_BASE_URL`, `CHATWOOT_WEBSITE_TOKEN`,
`CHAT_POSITION=right|left`, `CHAT_INCLUDE_PATHS=/`, `CHAT_EXCLUDE_PATHS=`.
An omitted provider preserves valid legacy Crisp configuration. Invalid or
incomplete settings disable chat. Public `/api/config.chat` returns only the
selected validated settings; its legacy `crisp` field is null for other providers.
Build-only `VITE_CHAT_IN_DEVELOPMENT=false` keeps development offline by default.
`pnpm test:chat` opts into controlled fixtures, never a real inbox.

## Additional growth acceptance

`pnpm test:growth:browser` uses two reserved HTTPS browser origins, forwards them
to the isolated local apps, and exercises the authored content CTA through separate
product consent and real local signup. The Worker retains loopback-only provider
doubles. This checks browser origin/storage boundaries, not public DNS or TLS.
Source/setup click checks delay the product preference write and wait for the
visible consent confirmation before navigating; see [the regression
record](ADOPTION-MEASUREMENT.md#consent-readiness-regression-on-december-1-2026-249).

`pnpm test:content-trigger` starts the real local workerd Durable Object, checks
signature rejection and deduplication, restarts the process with the same storage,
and waits for its persisted alarm. It first verifies missing-configuration failure,
then exercises native fetch through a loopback HTTP receiver without contacting
GitHub. The fixture preserves the native function receiver check that exposed the
hosted dispatch defect. Ports 8789 and 8790 must be available. Sanitized results
are written under `.sextant.local/trigger-runs`; this check runs in CI.

`pnpm test:chat:local` starts an isolated Sextant Worker and uses a dedicated real
Chatwoot inbox. Its default provider is `https://localhost:3343`, with the local
test certificate accepted. The private fixture can instead provide an HTTPS
`origin`; this enables normal certificate verification and public-provider waits.
The command never provisions a hosted account. See
[provider acceptance](archive/GROWTH-PROVIDER-ACCEPTANCE.md) for setup and evidence.

Set the tooling variable `SEXTANT_CHATWOOT_ACCEPTANCE_FILE` to a private JSON file,
or use `.sextant.local/provider-acceptance/chat-private.json` in the primary
checkout. Required fields are `account_id`, `website_token`, and `access_token`
(operator API credential); `version` records the service version. An optional
`operator_password` makes the test sign in to the synthetic `operator@example.test`
account and reply through the actual Chatwoot dashboard; otherwise it uses the
operator API. Never point this command at a customer inbox. Do not commit the
fixture or upload tooling variables as Worker secrets.

Export `SEXTANT_CHATWOOT_BLOCK_THIRD_PARTY=true` to exercise Chromium's third-party
cookie restriction with metadata and heuristic exceptions disabled on the primary
visitor tab. This is a specific browser policy check, not all browsers or every
production CSP. The companion tab still verifies account and conversation isolation.

`pnpm test:posthog:live` runs the actual local content/SaaS journey against a
separate real PostHog Cloud project. Export tooling-only
`SEXTANT_POSTHOG_ACCEPTANCE_FILE` to a private JSON file with `project_id`, `host`
and `token`; see [POSTHOG.md](POSTHOG.md). There is no implicit live credential
fallback. Normal CI stays on controlled receivers. The run records expected IDs;
provider storage, person linkage and ordered funnel queries must then be checked
in the authenticated project. Add `--postgres` to select that local adapter.

### Payment-alert replay acceptance

The administrator browser regression waits up to 20 seconds for both initial
outbox delivery and an explicitly requested replay. D1 test queries invoke
Wrangler, so the default five-second browser expectation can expire before a
queue/database observation completes. The bounded wait still requires `sent`
after operator confirmation, retry error feedback and page reload; it does not
change production queue policy or infer successful delivery from the UI alone.

## Architecture import check

Run `pnpm check:boundaries` for the fast app/package/server dependency guard.
It reads source and TypeScript configuration without building or contacting any
service. Template CI and generated-product CI run it alongside lint/typecheck;
`pnpm test` contains intentionally violating fixtures. See the exact allowed
[import directions and exceptions](ARCHITECTURE.md#enforced-import-directions).

## Sextant public demo domains

The maintained template demo uses `https://sextant.785777.xyz` for the SaaS app
and `https://guides.sextant.785777.xyz` for the independent content site. Both are
exact-host Workers Custom Domains; Cloudflare manages their DNS and certificates,
including the deeper content hostname. The parent domain and unrelated records
are not part of this deployment.

The SaaS origin is declared in its Wrangler `PUBLIC_SITE_URL`. GitHub repository
variables `SAAS_SITE_URL` and `CONTENT_SITE_URL` match these two origins and feed
content canonical/product links. The existing workers.dev hosts remain available
as recovery aliases; Custom Domains do not automatically redirect them.
Public metadata points to the custom domains. Use the canonical app hostname for
authentication and provider callback configuration. Existing cookies do not migrate
between hosts. Never relax trusted-origin checks to make an old alias work.

Before enabling Google/GitHub OAuth or Stripe on the public demo, configure their
callbacks and webhook endpoints for the canonical app origin and perform the
provider-specific acceptance. Custom-domain availability does not establish
provider activation, search indexing or rankings. Optional providers remain opt-in.

When adopting the template, run the project creation/setup/launch workflow to
replace these demo identities with your own. Do not deploy a manual clone with
the maintained demo's routes or resource IDs. For rollback, restore the prior
origins through a reviewed PR and matching GitHub variables; retain DNS until
the replacement deployment is verified. See [launch configuration](LAUNCH-CONFIGURATION.md).

## Deployed SEO/GEO audit

```bash
pnpm audit:discovery https://product.example.com/ https://guides.example.com/ --output .sextant.local/discovery.json
```

This credential-free manual command samples public HTML, robots/sitemaps and
synthetic crawler access. It accepts up to six pages across two public HTTPS
origins. No environment variables or runtime services are added. See
[discovery operations](DISCOVERY-OPERATIONS.md) for request bounds, exit codes,
limitations and the optional external BeatGEO workflow.

## Content SVG optimizer dependency

The template pins Astro 7.4.12 and removes its unused experimental SVGO dependency
with a version-scoped pnpm override. Native imported SVG components and public SVG
files remain supported and are exercised by `pnpm test:content:urls`. Do not enable
`experimental.svgOptimizer` with SVGO until its dependency/license path is reviewed.
Re-evaluate the override when upgrading Astro. The rationale and installed
dependency inventory are in `THIRD_PARTY_NOTICES.md`.

Run `pnpm check:licenses` after frozen installation and before pushing. It checks
installed workspace declarations against the default allowed list and exact
owner-approved exceptions in `docs/license-exceptions.json`; unknown versions or
license expressions fail. CI checks macOS-independent source plus its Linux
installed graph. Retain notice files and review actual distribution obligations
when shipping fonts, bundles or native tooling. The inventory is not a guarantee
that every transitive native component is covered by a package-level declaration.

## Optional IndexNow ownership proof

After building an app, `pnpm indexnow:prepare content` or
`pnpm indexnow:prepare saas` writes its optional ownership proof into the built
public assets. `INDEXNOW_KEY` is a tooling-only environment variable containing
32 lowercase hexadecimal characters; empty disables the feature. It is not a
Worker binding or a PUBLIC_/VITE_ variable. CI maps `CONTENT_INDEXNOW_KEY` and
`SAAS_INDEXNOW_KEY` GitHub secrets into this command after building each app.
Ghost rebuilds preserve the content proof. Local builds/deployments must run the
command explicitly after every build. See [Discovery tools](DISCOVERY-TOOLS.md)
for rotation, proof verification, bounded manual notifications and status meanings.

## Template adoption evidence

`pnpm project:adoption [--target PATH]` reads a generated project's saved creation state and optional deployment receipt and prints sanitized JSON. It is read-only and network-free. Creation/install/migration completions and a verified `deploy:setup` completion are separate milestones; manual or historical unrecorded steps remain unknown. No new environment variables are required. See [Adoption measurement](ADOPTION-MEASUREMENT.md).

## Recover scheduled monitoring after actor suspension

The staging monitor requests runs at minutes 8, 23, 38 and 53 UTC of every hour when
`OPS_MONITOR_ENABLED=true`. GitHub can delay or drop scheduled work; a manual
success does not establish scheduler health. After account suspension/recovery,
a still-enabled schedule can remain stopped because its actor is inactive.
GitHub's [troubleshooting guidance](https://docs.github.com/en/actions/how-tos/troubleshoot-workflows#scheduled-workflow-stopped-running)
recommends a writer committing a cron change to restart it. The November 29 repair
moves the existing cadence one minute, preserving four checks per hour and the
separate alert opt-in. Confirm a new run whose event is `schedule`; do not count
`workflow_dispatch` as this acceptance.

The December 1 check confirms real scheduled executions have resumed. It does not
confirm the intended frequency: consecutive observed executions remain hours
apart. Do not repeatedly change cron expressions or count manual dispatch as a
cadence repair. Retain run IDs and report the observed delivery gap separately;
see [monitor acceptance](archive/MONITORING-ACCEPTANCE.md).

For bounded email fixture diagnosis, run `pnpm test:auth:email --repeat-email` or
`pnpm test:postgres:email --repeat-email`. Each repeats the four API cases eight
times and then runs the two browser cases. See `archive/RESET-MAIL-ACCEPTANCE.md`.

### Dedicated Cloudflare monitor

`pnpm build:monitor` validates the independent Worker bundle; `pnpm deploy:monitor`
deploys it. Copy `packages/monitor/.dev.vars.example` for local development and use
Wrangler secrets for deployment. Set `OPS_MONITOR_URL`, `OPS_TOKEN`,
`OPS_SYNTHETIC_EMAIL`, `OPS_SYNTHETIC_PASSWORD` for an existing isolated synthetic
account. Set a distinct `MONITOR_CONTROL_TOKEN` of at least 32 random characters.
Never put these credentials in public repository variables or request URLs.

The Worker exposes authenticated `POST /start`, `POST /stop`, `POST /check`, and
`GET /status`.
Use `Authorization: Bearer <MONITOR_CONTROL_TOKEN>`. Start/stop are idempotent;
status returns only the enabled flag, next alarm, interval and 96 safe receipts.
Starting schedules the next 15-minute UTC boundary; it does not execute a probe.
`POST /check` runs a read-only manual probe without advancing alert state or
scheduled history. Durable
Object alarms target 15-minute UTC boundaries and reserve the next alarm before
network calls. Duplicate delivery in a slot does not count a second failure.
Stopping disables future alarms; a probe already in progress may still finish.
No Cron slot is consumed. The Worker shares Cloudflare's failure domain.

`OPS_ALERTS_ENABLED` defaults to `false`. Only after separate operator approval,
set it to `true` and supply `RESEND_API_KEY`, `OPS_ALERT_FROM`, `OPS_ALERT_TO`.
The existing three-failure threshold, two-message rolling-day budget and provider
idempotency remain in force. The reservation is awaited before a provider request.
Disable the GitHub schedule after the new monitor has been activated; retain
workflow dispatch for manual fallback and use its separate state deliberately.

### Public guide search

For the optional pilot, configure a website AI Search instance scoped to the guide host and its published guide paths. Bind the instance as `GUIDES_SEARCH` and a per-IP rate limiter as `GUIDES_QUERY_LIMIT`. Set the build-time repository variable `PUBLIC_GUIDE_SEARCH_ORIGIN` to the exact public guide origin. Deploy the isolated read-only Worker with `pnpm --filter @sextant/guides-search run deploy`. Its path route covers the discovery endpoint on the guides hostname. Set its `GUIDE_ORIGIN` to that hostname. It checks the content site’s current publication manifest before returning indexed excerpts. New projects receive a clean content Worker configuration. Remove its route to disable the endpoint. Clear the public build origin and rebuild to remove its discovery metadata.

On December 2, 2026, the public GET search returned the independent Astro/SaaS
deployment guide and an HTTP QUERY with a plain-text body returned the D1 versus
PostgreSQL guide. Both served Markdown with links to the published articles.
The empty query returned 400, POST returned 405 and the sibling SaaS host
returned 404 for the search path. The pilot indexed nine items with 28 vectors
and zero indexing errors.

## Administrator investigation tools

See [Admin investigations](ADMIN.md) for profile assignment, report definitions and MCP setup. Run `pnpm admin list` or `pnpm admin orders --id ORDER_ID` with the CLI-only `SEXTANT_ADMIN_URL` and `SEXTANT_ADMIN_KEY` environment variables. Use `pnpm test:integration --suite investigations`, `pnpm test:postgres --suite investigations` and `pnpm test:e2e --suite investigations` to verify both stores and browser access. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome.
