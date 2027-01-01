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
| `pnpm dev`                                   | Start both SaaS (`http://localhost:3000`) and Content (`http://localhost:4321`) with prefixed logs           |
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
| `pnpm check:release`                         | Verify CHANGELOG.md, create-sextant launcher pin, and storefront domain parity                               |
| `pnpm run doctor`                            | Run pre-flight workspace diagnostics (site config, auth secret, DB, payment mode/webhooks, localized blog)   |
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
- **Commits** — `/commits` lists the latest repo commits, baked into the bundle as `src/data/commits.json` by `apps/saas/scripts/generate-commits.mjs` (runs on `predev`/`prebuild`; a Worker cannot shell out to `git`)
- **FAQ sections** — native `<details>` accordions on the homepage and `/pricing`
- **Theme toggle** — light/dark mode (`Alabaster Ceramic` / `Pure Obsidian`), `.dark` class on `<html>`, persisted to `localStorage["sextant-theme"]`
- **i18n** — multi-locale Latin dictionaries (`en`, `es`, `fr` in `src/locales/*`), cookie-persisted `<LocaleProvider>` (`sextant_locale`, defaulting to `"en"`), `<LocaleSwitcher />` widget, and localized blog resolution; configurable via `siteConfig.i18n`
- **Support chat** — optional support widget selected via `CHAT_PROVIDER` (`none`, `crisp`, or `chatwoot`; empty preserves legacy `CRISP_WEBSITE_ID` compatibility)
- **User profile** — settings tab: update name, change password, delete account
- **Waitlist** — `POST /api/waitlist` public endpoint, homepage and `/waitlist` forms; saved interest does not send mail
- **Roadmap** — `/roadmap` renders editable, explicitly labeled sample stages; see [Public pages](PUBLIC-SEO.md)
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
`docs/archive/BUILD-REPORT.md`.

## Testing

Run `pnpm build` and `pnpm exec playwright install chromium` before `pnpm test:growth:browser`. The local PostHog fixture exercises seven consent, navigation and identity handoff scenarios. They use the sample guide at `/guides/content-site-and-product-blog/` and its campaign. Update that fixture path and expected campaign together if you replace the guide. A generated project carries `sextant.project.json`, so Playwright skips the four Sextant source and setup link cases. The template runs all eleven.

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

Sextant cuts releases from `main` in two steps so `packages/create-sextant` can pin the immutable template commit SHA without creating a Git SHA cycle:

1. **Cut the template release (`vX.Y.Z`)**: Move release notes under `## [X.Y.Z] - YYYY-MM-DD` in `CHANGELOG.md` (keeping `## [Unreleased]` at the top), confirm the full test suite is green and both apps are deployed and returning 200, run `pnpm check:release --tag vX.Y.Z`, merge to `main`, and push tag `vX.Y.Z`.
2. **Prepare the launcher in a follow-up PR.** Set `version` and `templateRevision` together in `packages/create-sextant/package.json`. Resolve the tag with `git rev-parse "refs/tags/vX.Y.Z^{commit}"`, then run `pnpm check:release --tag vX.Y.Z --verify-launcher --expected-revision <sha>`. Run `npm pack ./packages/create-sextant --pack-destination <scratch-dir>`. From an empty directory, run `pnpm dlx /absolute/path/to/create-sextant-X.Y.Z.tgz my-product --yes` and verify the generated `sextant.project.json` pin.
3. **Confirm the public install.** After review and explicit publish approval, follow the manual workflow below. Run `pnpm check:release --verify-public` and repeat creation with `pnpm create sextant my-product --yes` in a fresh directory. If verification fails after publishing, inspect registry propagation and the latest dist-tag before retrying. Record the installed version and generated commit before closing the release.

### Release parity script (`pnpm check:release`)

`scripts/check-release.mjs` validates:

- `CHANGELOG.md` includes `## [Unreleased]` and valid `## [X.Y.Z] - YYYY-MM-DD` release headings.
- `packages/create-sextant/package.json` declares a valid semver version and a 40-character lowercase hex `templateRevision` used directly by the launcher.
- Active storefront and Wrangler configuration files (`README.md`, `START.md`, `packages/site-config/src/site.ts`, `packages/create-sextant/README.md`, `apps/saas/wrangler.jsonc`, `apps/content/wrangler.toml`, `packages/guides-search/wrangler.toml`) contain no legacy domain leaks.
- `--tag vX.Y.Z` verifies a non-empty changelog section exists, and `--extract-notes` prints it for GitHub Release notes.
- `--verify-launcher` enforces `create-sextant` version parity with the latest `CHANGELOG.md` release and checks any supplied `--tag` and `--expected-revision <sha>`.
- `--verify-public` adds a live check of both fields on `https://registry.npmjs.org/create-sextant/latest`. A mismatch is expected until the candidate is published.

### Automated workflow (`.github/workflows/release.yml`)

- **`github-release` job**: Runs automatically on `v*` tag pushes (or via `workflow_dispatch` with `mode: github-release` and `tag: vX.Y.Z`). Runs the fast verification tier (`format:check`, `lint`, `check:licenses`, `check:boundaries`, `check:schema`, `check:design`, `typecheck`, `test`, `build`), extracts release notes with `node scripts/check-release.mjs --tag "$TAG" --extract-notes`, and creates or updates the GitHub Release via `gh release` when `dry_run` is false.
- The GitHub job reports the current public npm version and warns about drift. For the npm step dispatch `publish-create-sextant` from the updated `main` with the latest GitHub release tag and `dry_run=true`. It checks the exact tag commit and packs the launcher. Review the version and SHA before approving a second run with `dry_run=false`. Only that run publishes the inspected tarball with provenance and checks npm latest with bounded retries.
- The publish step requires the repository secret `NPM_TOKEN` with publish access to `create-sextant`.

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

## Architecture import check

Run `pnpm check:boundaries` for the fast app/package/server dependency guard.
It reads source and TypeScript configuration without building or contacting any
service. Template CI and generated-product CI run it alongside lint/typecheck;
`pnpm test` contains intentionally violating fixtures. See the exact allowed
[import directions and exceptions](ARCHITECTURE.md#enforced-import-directions).

## Dedicated operational & feature guides

Detailed contracts and runbooks live in focused guides rather than this manual:

- **Architecture & boundaries**: [ARCHITECTURE.md](ARCHITECTURE.md)
- **Billing, Paykeel modes & alerts**: [COMMERCE.md](COMMERCE.md), [PAYMENT-MODES.md](PAYMENT-MODES.md), [PAYMENT-ALERTS.md](PAYMENT-ALERTS.md)
- **Admin console, CLI & dual-plane MCP**: [ADMIN.md](ADMIN.md), [MCP-CLI.md](MCP-CLI.md)
- **Capabilities, profiles & launch**: [CAPABILITIES.md](CAPABILITIES.md), [DEPLOYMENT-PROFILES.md](DEPLOYMENT-PROFILES.md), [LAUNCH-CONFIGURATION.md](LAUNCH-CONFIGURATION.md)
- **Storage & avatars**: [STORAGE.md](STORAGE.md)
- **Operations, queues & OAuth**: [OPERATIONS.md](OPERATIONS.md), [OAUTH-TROUBLESHOOTING.md](OAUTH-TROUBLESHOOTING.md)
- **Content, SEO/GEO, analytics, Ghost & chat**: [CONTENT-PUBLISHING.md](CONTENT-PUBLISHING.md), [PUBLIC-SEO.md](PUBLIC-SEO.md), [DISCOVERY-OPERATIONS.md](DISCOVERY-OPERATIONS.md), [POSTHOG.md](POSTHOG.md), [GHOST.md](GHOST.md), [CHAT.md](CHAT.md)
- **Historical staging & acceptance logs**: [archive/DEVELOPMENT-ACCEPTANCE-NOTES.md](archive/DEVELOPMENT-ACCEPTANCE-NOTES.md)
