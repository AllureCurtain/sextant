# Sextant

Password recovery revokes existing sessions after a successful reset. Email
verification and recovery have isolated Worker/browser acceptance via
`pnpm test:auth:email`; real staging delivery can use a dedicated test Resend
account and its inbox with `onboarding@resend.dev`, or a verified custom sender
and a designated inbox. See [authentication acceptance](docs/AUTH-ACCEPTANCE.md).

`pnpm test:auth:google` checks OAuth consent, signed callbacks and logout against
a local controlled provider. Canceled sign-in returns a retryable login message.
Real Google consent, verified sessions, logout and repeat login passed on dedicated
D1 staging on 2026-11-26; see [Google acceptance](docs/GOOGLE-ACCEPTANCE.md).
OAuth failures include a support reference and safe stage records. Follow
[hosted OAuth diagnostics](docs/OAUTH-TROUBLESHOOTING.md) to validate Google
login with an existing account on your own Cloudflare deployment.
SaaS configurations retain application records in Workers Logs for later lookup
by that reference, subject to Cloudflare's retention and account limits.

**Sextant** — the navigator's instrument — is a Cloudflare-native template for building outbound sites fast: one repo, two decoupled apps, shared plumbing.

- `apps/content` — a content / GEO site (Astro). Hundreds of overview + Q&A pages generated from a keyword table, built for search engines and AI answers (SEO + GEO).
- `apps/saas` — a SaaS app (TanStack Start). Sign-up, login, Stripe billing, usage credits, admin console.

Each app deploys on its own to Cloudflare Workers. They share only the plumbing (`packages/*`): public site configuration, email, analytics, SEO/GEO helpers, deploy scripts. Their runtime boundaries are independent; removing an app also requires updating shared workspace and deployment commands.

## Status

The two-app template is implemented and deployed, with D1/PostgreSQL regression
coverage, tested Stripe sandbox billing, real email verification/recovery, durable
mail delivery, file quotas and recovery checks. See [hosted acceptance](docs/HARDENING-ACCEPTANCE.md)
for the tested environments and limits.

Copying the environment example preserves documented defaults for empty optional
provider selections: Stripe, Resend, local newsletter, Cloudflare server analytics
and disabled payment alerts. Required credentials and bindings still need setup.

Scheduled recovery saves KV cursors only when scan progress changes. Empty scans
do not write or delete cursor keys; see [KV usage](docs/OPERATIONS.md#kv-usage).

The template includes durable AI tasks, account lifecycle, administrator workflows
and newsletter synchronization. Acceptance records distinguish local contracts,
hosted execution and observed delivery. The [TanStarter comparison](docs/TANSTARTER-ALIGNMENT.md)
records implemented capabilities, intentional differences and owner-dependent acceptance; [TODO](TODO.md)
tracks remaining acceptance work. [Hosted Google consent](docs/GOOGLE-ACCEPTANCE.md)
passed with the owner on D1 staging, including logout protection and one signup
credit grant across repeat login. The dedicated client remains in Testing mode.
ReleaseKit is a [verified first-party adoption example](docs/RELEASEKIT-ADOPTION.md); Sextant's TanStarter alignment is
the main template roadmap, independent of the product repository's CI account limits.

Both apps support optional browser analytics with public build configuration.
Providers are disabled by default and do not change server business events. See
[browser analytics](docs/BROWSER-ANALYTICS.md) for setup, navigation behavior and
the boundary between isolated browser tests and live dashboard acceptance.

Independent projects can prepare reviewable template updates with
`pnpm project:update`. The command produces source/protected patches and a
revision report; application happens in a separate product worktree after review.
See the [template update guide](docs/TEMPLATE-UPDATES.md).

After resource setup, `pnpm project:launch` previews public origins, optional
custom-domain routes and GitHub deployment configuration. Local writes, credential
sync and deployment enabling require explicit flags. See
[launch configuration](docs/LAUNCH-CONFIGURATION.md).

## Stack

| Layer           | Choice                                                |
| --------------- | ----------------------------------------------------- |
| Language        | TypeScript                                            |
| Content site    | Astro + `@astrojs/cloudflare`                         |
| SaaS app        | TanStack Start + Hono, React 19                       |
| Runtime         | Cloudflare Workers (Wrangler)                         |
| Database        | Cloudflare D1 or PostgreSQL + Drizzle ORM             |
| Files           | Cloudflare R2                                         |
| Auth            | Better Auth                                           |
| Payments        | Stripe (test mode by default)                         |
| Email           | Resend (free tier) or Cloudflare Email                |
| Analytics       | Optional Cloudflare, GA4, Umami, Plausible or Clarity |
| Styling         | Tailwind CSS v4                                       |
| Components      | shadcn/ui (SaaS app)                                  |
| Icons           | lucide-react                                          |
| Forms           | React Hook Form + Zod                                 |
| Server state    | TanStack Query                                        |
| Validation      | Zod                                                   |
| Jobs            | Cloudflare Queues                                     |
| Cron            | Cloudflare Cron Triggers                              |
| Content search  | Pagefind                                              |
| Testing         | Vitest + Playwright smoke                             |
| Lint/format     | ESLint + Prettier                                     |
| Package manager | pnpm workspaces                                       |

## Quickstart

For an independent product with fresh local resources and your own brand:

```bash
git clone https://github.com/AllureCurtain/sextant.git sextant-template
cd sextant-template
pnpm install --frozen-lockfile
pnpm project:create --target ../my-product --name my-product --brand "My Product" --yes
cd ../my-product
pnpm dev:content
pnpm dev:saas
```

Run the two development servers in separate terminals. Creation defaults to local
D1 and test email, with a fresh private auth secret. Optional `--git`, `--repo`
and `--deploy` flags enable independent history, GitHub publication and Cloudflare
setup. `--dry-run` previews the plan; `--resume` continues saved work. See the
[project creation guide](docs/PROJECT-CREATION.md) for prerequisites, provider
setup, failure handling and the remaining launch checklist.

To work on the template itself:

```bash
git clone https://github.com/AllureCurtain/sextant.git
cd sextant
pnpm install
pnpm dev:content   # content site at http://localhost:4321
pnpm dev:saas      # SaaS app at http://localhost:3000
```

Copy `apps/saas/.dev.vars.example` to `apps/saas/.dev.vars` and fill in your own keys. Never commit `.dev.vars`.

Customize `packages/site-config/src/site.ts` to change the public brand, SEO
defaults, navigation, contact links and optional widgets across both apps and
transactional email. Unconfigured contacts are hidden. See
[customization](docs/CUSTOMIZATION.md) for examples, asset locations and the
editorial content that still needs review. Widget visibility never replaces
server authorization or provider configuration.

Signed-in headers provide a configurable account menu for dashboard, profile and
billing, with keyboard navigation and retryable logout. Shared social links appear
in both footers and the SaaS contact page; empty channels stay hidden. Settings
tabs are addressable by URL. See the customization guide for the public fields.

For a new deployment, authenticate Wrangler in your Cloudflare account and
preview setup with your project name and workers.dev subdomain:

```bash
pnpm deploy:setup --name my-project --subdomain your-workers-subdomain --dry-run
pnpm deploy:setup --name my-project --subdomain your-workers-subdomain --account-id YOUR_ACCOUNT_ID --yes
```

Setup replaces the template's existing resource bindings and Worker names with
your project's database, R2 and KV resources (D1 by default). It applies remote migrations, creates a
missing auth signing secret without rotating an existing one, builds both sites
with your origins, deploys and checks their URLs. `--setup-only` provisions and
configures without deploying; `--dry-run` makes no provider calls or file writes.

Each app has its own Wrangler config — `apps/content` uses `wrangler.toml`,
`apps/saas` uses `wrangler.jsonc`. After setup, `pnpm deploy:content` and
`pnpm deploy:saas` deploy their respective builds independently. See
[development](docs/development.md#deploy) for flags, credentials and subsequent
builds. Google/GitHub, Stripe and email credentials can be configured separately.

## Starting a new site from Sextant

1. Fork this repo.
2. Keep the app you need (`apps/content`, `apps/saas`, or both) and delete the other.
3. Replace the keyword table in `apps/content/src/data/keywords.*` (content site) or the product/plan config in `apps/saas` (SaaS app).
4. With both apps present, run `pnpm deploy:setup` with your project and account
   settings. If you removed an app, configure and deploy the remaining app
   independently as described in [development](docs/development.md#deploy).

## Rules

- MIT licensed. Reused open-source code keeps its original LICENSE / NOTICE files.
- No secrets in the repo. Ever. Keys live in `.dev.vars` (local) and Cloudflare secrets (production).
- All English: UI, docs, code, comments, and commits are in English.
- Money and credits are integers in minor units, never floating point.

## License

MIT. See [LICENSE](LICENSE).

### Acceptance environment and regression tests

Phase-one acceptance has isolated content/SaaS Workers and independent D1, R2
and KV resources. Run `pnpm staging:setup`, `pnpm staging:migrate`,
`pnpm staging:secrets`, then `pnpm staging:deploy` after configuring the primary
checkout's ignored `.env`. Staging is marked noindex and reports its revision
at `/api/health`. The content site's **Open app** link follows its configured
SaaS origin (`PUBLIC_SAAS_SITE_URL`).

`pnpm test:integration` exercises actual Worker HTTP routes, Better Auth cookies,
D1 and R2. `pnpm test:e2e` starts both apps and runs the full browser suite.
These commands reject occupied test ports and stale SaaS instances; stop an
earlier preview/test run before retrying.
Manual state and per-run evidence are durable under the primary checkout's
ignored `.sextant.local/`. See [development](docs/development.md) for commands,
configuration, isolation and evidence handling.

### Reconciled billing and credits

New checkout requires both a mode-matched Stripe API key and the deployment's
webhook signing secret. Incomplete configuration marks payments unavailable and
disables paid pricing actions while keeping free signup available. The server
rejects direct checkout before creating an order or contacting Stripe. Provider
credentials, endpoint registration and signed delivery still require sandbox acceptance.

Stripe defaults to test mode. Production billing requires explicit `STRIPE_MODE=live`,
`APP_ENV=production`, HTTPS and matching live credentials. See
[Payment modes](docs/PAYMENT-MODES.md) for isolated setup and rollback.

The validated catalog defines plans, monthly/yearly prices and credit packs.
Defaults preserve Pro monthly (USD 19 / 1,000 credits) and the USD 9 / 100-credit
pack, plus optional Pro yearly (USD 190 / 12,000 credits per paid year).
See [Commerce configuration](docs/COMMERCE.md) for alternate plans, retirement
and immutable order terms.
Business policy in `apps/saas/src/config/commerce.ts` drives pricing and atomic
backend enforcement: Free has 2 active API keys / 100 MiB / 100 files; Pro has
10 keys / 10 GiB / 1,000 files. Optional deployment storage caps can lower those
limits. Downgrades preserve existing data; revoking keys/deleting files releases
capacity. `/api/entitlement` reports the effective limits.
Checkout requests contain a product code and a UUID `Idempotency-Key` header;
amounts, modes and provider prices come from the server catalogue. Orders retain
purchase snapshots and ownership. The dashboard shows the current order while
waiting for payment confirmation, order history, available credits, refund debt,
and an auditable credit ledger.

Signed Stripe notifications are reconciled against current provider resources.
One-time settled payments grant 100 credits. The first paid subscription invoice
and each paid renewal grant 1,000 credits, once per invoice. Subscription state
notifications do not grant credits. D1 transactions and ledger triggers keep
balances, consumption history and payment-event markers consistent under retry
and concurrency. Existing balances migrate into opening ledger entries.

Partial refunds reverse cumulative proportional credits, rounded down; full
refunds reverse the entire payment's grant. Already spent credits become debt,
which future grants repay first. Spendable balances stay nonnegative.
Cancellation preserves paid credits and removes Pro when the subscription is no
longer active. Credential forms wait for hydration before allowing submission.

Use `pnpm stripe:setup --local` for repeatable sandbox price/webhook setup,
`pnpm test:acceptance` for real staging Checkout/lifecycle acceptance, and
`pnpm acceptance:persistence` to verify local orders/credits after Worker restart.
These commands require the owner's ignored local test configuration and are
separate from deterministic CI regressions.

See [phase-one acceptance](docs/PHASE-ONE-ACCEPTANCE.md) for actual sandbox
results, regression evidence and the migration/external-service boundaries.

The authenticated KV demo stores values separately for each user. Demo keys
cannot access internal runtime configuration or legacy unscoped KV values.
Keys are limited to 128 ASCII letters, digits, dots, underscores, colons and
hyphens; values are limited to 64 KiB of UTF-8 data.

### Database backends

D1 remains the default. `DATABASE_PROVIDER=postgres` selects the PostgreSQL
adapter, targeting Supabase PostgreSQL. Better Auth and R2 remain in use;
Supabase Auth and browser-side database access are not required. Both adapters
implement the same application repositories and atomic credit/payment behavior.

`pnpm test:postgres`, `pnpm test:postgres:email`, `pnpm test:postgres:google`, and
`pnpm test:postgres:e2e` run the existing real Worker suites on disposable local
PostgreSQL databases (Docker required unless a dedicated loopback CI database
is configured). See [database development](docs/development.md#postgresql-development).
Hosted Supabase/Hyperdrive acceptance passed on a dedicated free test project,
including authentication, file isolation, concurrent credits and real Stripe
sandbox payments/refunds. See [the evidence and limits](docs/DATABASE-ACCEPTANCE.md).

For a new Supabase deployment, create a dedicated Hyperdrive configuration with
query caching disabled, export its `HYPERDRIVE_ID` and a private
`DATABASE_MIGRATION_URL`, then run `pnpm deploy:setup --database postgres` with
your project/subdomain/account flags. Setup verifies the Hyperdrive origin and
migration connection, replaces the application DB binding, and applies PostgreSQL
migrations before deployment. It does not provision or migrate D1 in this mode.
`--setup-only` configures hosted resources without migrating the hosted database;
manage your loopback development database with `pnpm db:migrate:local`.
For IPv4-only tooling networks, select the Supabase Session pooler for both
Hyperdrive and migrations, and configure the provider CA for TLS verification.

CI runs D1 and PostgreSQL Worker/browser suites and requires both before deployment.
The committed Wrangler configuration selects the remote migration backend.
See `docs/development.md` for the Supabase setup, separate PostgreSQL staging,
credential handling and recovery procedure. Changing the provider creates a
separate data store; existing users, sessions and balances are not transferred.

Transactional emails use a private R2 outbox and Cloudflare Queues, with bounded
retry, a dead-letter queue and scheduled recovery of unpublished work. Setup
provisions the queues. Successful delivery removes private payloads; provider
acceptance and real inbox receipt remain separate checks. See the development
guide for safe replay, expiry and delivery guarantees.

Transactional email templates escape dynamic HTML values while preserving the
plain-text message, so account names cannot inject message markup.

Hosted abuse controls are configured by setup: public endpoints use IP policies
and protected operations also use verified-user policies. Missing hosted rate
limit bindings fail closed with 503. Cloudflare limits are approximate per
location; transactional credit accounting remains the authority for spending.
See `docs/development.md` for policies and troubleshooting.

File uploads enforce configurable per-user byte and file-count quotas on both
D1 and PostgreSQL. Incomplete uploads stay hidden, and failed storage operations
retain recoverable metadata. Admin cleanup reconciles stale operations and
orphaned objects under the application's managed prefix.

Credential-protected readiness probes check database, R2 and KV access separately
from public liveness. Disposable D1 and PostgreSQL backup/restore drills run in CI
and verify restored credentials, ledger behavior and file metadata.
See [operations and recovery](docs/OPERATIONS.md) for commands and the remaining
hosted alerting, backup and object-recovery gates.

The [owned-product brief](docs/OWNED-PRODUCT.md) defines a release communication
tool as the first proposed real use of Sextant, with a concrete MVP and customer
acceptance journey. Product implementation and branding belong in a separate
repository after foundation acceptance. The brief records hypotheses and launch
gates; it does not claim completed product validation.

Hosted backend validation now includes real Resend inbox receipt, email
verification and password recovery with old-session revocation. See
[authentication acceptance](docs/AUTH-ACCEPTANCE.md) and
[hardening acceptance](docs/HARDENING-ACCEPTANCE.md) for tested revisions,
observations and remaining external-service gates.

AI playground requests now create durable, owner-scoped tasks with saved results.
One credit is reserved at submission, committed with the result or returned on
failure. Repeated submissions share a task and charge; queued work survives page
refresh and queue publication failures. The playground also produces five validated
product taglines and typed Clef/Clef Flash support-ticket decisions with urgency,
team probabilities and severity. Decisions are saved suggestions for human review.
Text and image generation are bounded. Speech turns up to 1,000 English characters
into a private MP3 with eight voices, playback and download. Image editing is unavailable. See [AI acceptance](docs/AI-ACCEPTANCE.md) and the
[development guide](docs/development.md#durable-ai-generation) for API migration,
limits and opt-in hosted verification.

Queued AI work rechecks its owner before inference. Active bans or account
deletion stop the task and release its reserved credit once; expired bans allow
execution. An inference request already sent to the provider cannot be recalled.

Account settings support deliberate deletion after a current password or recent
sign-in. Pending work and active billing must finish first; cleanup removes owned
files and revokes sessions, while financial records remain without an account
link. Cleanup failures can be retried. Private browser state is isolated between
accounts, and required email verification offers a resend action. See
[account lifecycle](docs/development.md#account-lifecycle-and-private-browser-state)
for retention and operational limits.

Administrators can search and filter bounded account pages, inspect profile/status/
balance details, change roles, ban or unban users and revoke sessions. Every change
requires confirmation, revokes target sessions and rechecks authority atomically.
Self-modification is blocked to preserve administrator access. Ban reasons and
optional expiry are explicit; generic auth admin endpoints cannot bypass these
rules. See `docs/development.md` for the management contract and acceptance scope.

Independent staging monitoring and an opt-in hosted D1/R2 recovery drill are
available through `pnpm ops:monitor` and `pnpm test:recovery:hosted`. Alert email
is disabled by default. See [the operations guide](docs/OPERATIONS.md) and
[development commands](docs/development.md#independent-monitor-and-hosted-recovery)
for isolated resources, credentials, bounds and evidence limits.

Newsletter preferences support local storage (default), Resend Contacts or
Beehiiv synchronization with durable bounded retries for both subscribe and
unsubscribe. Missing provider configuration returns an error. The content form
reports saved or pending state without claiming email delivery. MailCheap's former
placeholder is unsupported. See `docs/NEWSLETTER-ACCEPTANCE.md` for required
configuration, recovery and the distinction between local tests and live acceptance.

Application navigation remains available on small screens, with the current
section indicated and administrator links shown only to administrators.

Checkout actions wait until authentication has loaded, preventing a signed-in
visitor from being redirected to signup while their session is still pending.

The saved AI playground also supports private image descriptions (#91): upload a
JPEG, PNG or WebP up to 4 MiB, choose brief, detailed or accessible alt text, and
review the saved result. Source uploads remain in Files until deleted. Caption
tasks send the selected image to Workers AI and use the same one-credit refund
contract as other tasks. See `docs/AI-ACCEPTANCE.md` for tested provider boundaries.

Image generation offers Flux Schnell and Flux 2 Klein 4B/9B. Image editing uses
an owned source, a Klein model and custom, watercolor, studio or illustration
instructions. The browser resizes edit inputs to fit 511 × 511 pixels before
upload; new results are saved as separate private files with a preview.

The saved search example supports Ceramic, Exa and Linkup through an explicitly
configured Cloudflare AI Gateway. It returns up to five source links and snippets,
including an explicit empty state, and retains results privately after refresh.
Search stays unavailable until the site owner supplies gateway access.

### Saved translations

The AI playground offers ten source/target languages plus automatic source detection. Swap changes the selected pair while preserving source text and saved results. Each new pair is an independent one-credit task; repeats with the same request key reuse the saved task. Results retain language labels after refresh. See `docs/AI-ACCEPTANCE.md` for controlled and live evidence.

Public runtime configuration uses validated, best-effort KV caching. Reusable server helpers provide bounded TTLs, unambiguous keys, read-through fallback and paginated invalidation; authentication and billing decisions stay on the authoritative database. See `docs/development.md` for usage and consistency limits.

Operator payment alerts can be enabled for Discord or Feishu. Successful settlements create durable notification work in the same database transaction; repeated payment events reuse it. Admin lists failed alerts and requires acknowledgement before replaying an uncertain delivery. Defaults send nothing. See `docs/PAYMENT-ALERTS.md` for setup and delivery boundaries.

API keys show their value only at creation, support copying/dismissing that value,
and list masked keys with creation, last use and expiry (`Never`). Keys stay valid
until revoked; revocation immediately disables bearer access. The template uses
an application-specific hash verifier for its supported credit endpoint.

Private R2 file management supports purpose folders below each owner namespace,
configurable upload size/extension limits, and cursor pagination in Settings.
Files retain authenticated downloads and atomic account quotas. See
[Storage](docs/STORAGE.md) for configuration and API compatibility.

The English Markdown blog validates article metadata during the SaaS build,
supports optional cover/category fields and paginates through URL state. Configure
`siteConfig.blog.pageSize` (1–50; the three-post demo uses 2) and follow
[Blog authoring](docs/BLOG.md) when replacing sample content.

Public configuration supports a default SaaS light/dark/system theme and local light/dark brand images. Brand text stays accessible; Astro retains its independent content palette. See `docs/CUSTOMIZATION.md` for asset placement and preference behavior.

Profile settings can upload a private PNG/JPEG/WebP avatar, show it in account navigation and remove the selection. Avatars use the existing owned storage quota and policy; old files remain available for explicit deletion. See `docs/PROFILE-AVATARS.md`.

Optional Crisp chat loads in production when `CRISP_WEBSITE_ID` is configured and `widgets.chat` is enabled. Development requires an explicit `VITE_CHAT_IN_DEVELOPMENT=true`; remounts reuse one widget. See `docs/CUSTOMIZATION.md`.

Login methods can be disabled independently with `AUTH_CREDENTIALS_ENABLED`, `AUTH_GOOGLE_ENABLED` and `AUTH_GITHUB_ENABLED`. The API enforces the same choices as the forms; existing account sessions retain their normal lifecycle. See `docs/development.md` before switching providers.

The SaaS app publishes curated public routes in its own sitemap and gives public pages/articles distinct metadata and canonical URLs. `NO_INDEX` keeps staging undiscoverable; disabling `siteConfig.blog.enabled` removes blog routes and navigation. Astro retains its separate content sitemap. See `docs/PUBLIC-SEO.md`.

Dashboard quick actions open API Keys, Files and Usage directly, with a reloadable settings URL.

Standalone `/waitlist` records launch interest with clear save/retry feedback.
`/roadmap` provides editable, explicitly labeled example stages. Both have public
metadata and configured footer links; see [Public pages](docs/PUBLIC-PAGES.md).

Public sample release entries and the planned video interest page are explicitly labeled.
Waitlist forms record interest without promising a message or delivery. See
[benchmark alignment](docs/TANSTARTER-ALIGNMENT.md) for capability and acceptance boundaries.

Concurrent subscription checkout requests reuse one pending order and Stripe
session. Expired checkout can be restarted with a new request key; completed
checkout waits for settlement, and existing nonterminal subscriptions use the
billing portal. One-time credit pack purchases remain independent.

Backend regression coverage, recovery behavior and remaining hosted acceptance
are tracked in the [backend acceptance ledger](docs/BACKEND-ACCEPTANCE.md).

An explicitly expired subscription checkout lets the next pricing-page attempt
start a fresh request. Ambiguous network/provider responses retain their retry key.

Deployment choices are reusable per-project environment profiles, including
optional services and explicitly enabled or paused Cron recovery. Preview with
`pnpm environment plan --profile deploy/staging.example.json`; see
[deployment profiles](docs/DEPLOYMENT-PROFILES.md). Re-running setup preserves
paused schedules and omitted provider secrets. New exports start with Cron
paused; enable recovery after reviewing capacity.

Create a focused product with `project:create --preset free-tool`,
`--preset subscription-saas`, or `--preset ai-credit`. Public capability choices
control backend access and interface visibility together; business navigation
can point to your own routes without editing the shell. Presets keep durable
account email/recovery infrastructure. See [capabilities and presets](docs/CAPABILITIES.md).

Three independent product presets have completed local adoption, both-database
contracts, browser checkout/recovery and reviewed update acceptance. See
[portability evidence](docs/PORTABILITY-ACCEPTANCE.md) for exact revisions and
provider boundaries. Product presets generate CI for their configured features.

Growth content now supports validated drafts, publication, stable URLs, redirects,
withdrawal, author/date/source metadata and product entry links. See
[Content publishing](docs/CONTENT-PUBLISHING.md) and the
[growth integrations roadmap](docs/GROWTH-ROADMAP.md).

Optional [PostHog product analytics](docs/POSTHOG.md) adds explicit opt-in,
account isolation and server-confirmed conversion events. Signup retains its business
occurrence time so slow identity delivery does not reorder the conversion funnel.
It is disabled by default.

Optional [Ghost content](docs/GHOST.md) keeps the local publication workflow and
can import public posts at build time, with HTML sanitization, shared SEO/search,
explicit rename aliases and failure-safe deployment. An independently configured
signed webhook trigger can request a new validated build. Ghost Admin, hosting,
memberships and newsletters remain external; the default source is local.

Optional [support chat](docs/CHAT.md) selects off, Crisp or Chatwoot, with a
configurable bubble position and route visibility. Anonymous conversations reset
on account changes; development stays off unless explicitly enabled. The actual
support inbox and service hosting remain with the chosen provider.

Growth integration checks now include a complete consent-controlled browser
handoff and a real Durable Object restart/alarm test. Dedicated local Ghost and
Chatwoot acceptance is recorded separately from hosted service acceptance; see
[provider acceptance](docs/GROWTH-PROVIDER-ACCEPTANCE.md).

The optional Ghost rebuild trigger has a real workerd native-dispatch regression;
public provider acceptance and remaining production-specific checks are recorded in
[Growth provider acceptance](docs/GROWTH-PROVIDER-ACCEPTANCE.md).
