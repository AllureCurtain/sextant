# Decisions

Append-only log. Newest at the bottom. Read this before changing a technology choice.

## 2026-11-14 — Initial stack

- Language: TypeScript. The whole outbound-site ecosystem (TanStack, Astro, Hono, Better Auth, Drizzle, Stripe SDK) is TypeScript-first, and coding agents write TypeScript web code fastest. Rust stays with oxsum and Rove.
- Content site: Astro + `@astrojs/cloudflare`. Content-driven, static-first, fits the GEO playbook (hundreds of pages from a keyword table).
- SaaS app: TanStack Start + Hono, React 19. Type-safe routing, server functions, Cloudflare Workers native.
- Runtime: Cloudflare Workers (Wrangler). D1 + Drizzle for data, R2 for files.
- Auth: Better Auth (email + password, Google OAuth, sessions on D1).
- Payments: Stripe, test mode by default. Money and credits are integers in minor units.
- Email: Resend (free tier) + react-email templates; Cloudflare Email as fallback.
- Analytics: Cloudflare Web Analytics (no cookies).
- Styling: Tailwind CSS v4. Components: shadcn/ui (SaaS app). Icons: lucide-react. Forms: React Hook Form + Zod. Server state: TanStack Query.
- Validation: Zod everywhere; API contract (schemas + routes table) before handlers.
- Background jobs: Cloudflare Queues. Scheduled work: Cloudflare Cron Triggers. No extra job vendor in v1.
- Content search: Pagefind (build-time, no backend).
- Testing: Vitest (unit) + Playwright smoke.
- Lint/format: ESLint (flat config) + Prettier.
- Package manager: pnpm workspaces. Runtime: Node 22 LTS or newer.
- Language of the repo: all English (docs, comments, commits, branches, UI). No Chinese in the repo.
- i18n: English only in v1. No i18n framework bundled; add when a site needs a second language.
- No paid template code (TanStarter, TanLaunch, ShipKit).

## 2026-11-14 — No third-party starter or reference template

- Sextant is written by us, from the official minimal starters (Astro, TanStack Start) and the libraries' own documentation. No forked boilerplate, no reference template.
- Reason: full ownership, no dependency on a small unknown boilerplate, and the build itself is how the stack is learned.
- Cost: more work for the implementing agent (auth, billing, and dashboard wiring are written from scratch instead of adapted), and a higher chance of small mistakes in that wiring. Mitigation: follow the official docs of Better Auth, Drizzle, and Stripe, and the review checks the acceptance list in PLAN.md section 7.
- Libraries stay dependencies: Better Auth, Drizzle, Stripe SDK, and the rest are installed as packages and used as documented, not re-implemented.

## 2026-11-14 — Scaffold implementation choices

- **Custom server entry for the SaaS app.** The default TanStack Start Cloudflare entry (`main = "@tanstack/react-start/server-entry"`) only renders routes. To serve the Hono API (Better Auth + Stripe webhook) alongside SSR on one Worker, `src/server-entry.ts` dispatches `/api/*` to the Hono app and everything else to `createStartHandler(defaultStreamHandler)`. `wrangler.jsonc` `main` points at it.
- **Wrangler config format per app.** `apps/content` uses `wrangler.toml`; `apps/saas` uses `wrangler.jsonc` (what the official TanStack Start + Cloudflare starter emits and what holds the D1 binding). The plan said "each app has its own wrangler.toml" — the file format differs per app but each app has its own single wrangler config; recorded as a deviation.
- **Env/bindings access.** Cloudflare bindings and secrets are read via `import { env } from "cloudflare:workers"` (the `@cloudflare/vite-plugin` runtime), typed once in `src/server/env.ts`. Hono routes use the same env rather than `c.env` so server functions and the API share one source.
- **Better Auth on D1.** Sessions/accounts use the Drizzle adapter (`provider: "sqlite"`) over the `DB` binding; the schema in `src/db/schema.ts` matches `better-auth`'s generated core tables plus the `admin` plugin columns. `trustedOrigins` includes localhost so email/OAuth flows work in dev.
- **100 pages from 10 keywords.** Each keyword row yields an overview page, a Q&A index, and one page per FAQ entry (8 each) — 10 pages per keyword = 100 keyword pages, plus the site index pages (103 HTML pages total). The keyword table stays the single source of truth.
- **pnpm `onlyBuiltDependencies`.** pnpm blocks postinstall build scripts by default in this environment; `esbuild`, `workerd`, `sharp`, and `lightningcss` are allow-listed in `pnpm-workspace.yaml` so installs don't error and the native binaries are provisioned.

## 2026-11-14 — Payment provider abstraction, rate limiting, transactional email

- **Payment provider abstraction.** Billing operations go through a `PaymentProvider` interface (`src/server/payments/`) with `createCheckout`, `createPortal`, and `handleWebhook` returning a normalized event. `PAYMENT_PROVIDER` (default `"stripe"`) selects the implementation; Stripe is the only one so far — Creem/Waffo are noted as TODOs. The webhook URL keeps `/api/webhooks/stripe` because that is where the Stripe dashboard points.
- **Rate limiting.** A small helper (`src/server/rate-limit.ts`) wraps the Cloudflare `RATE_LIMITER` binding (`ratelimits` in wrangler.jsonc) with an in-memory sliding-window fallback, so local dev works without the binding. Policies are per-IP: `/api/credits/consume` 10/min, `/api/keys` 20/min, `/api/auth/*` 30/min.
- **Transactional email.** Sends go through `@sextant/email` (Resend) via `src/server/emails.ts`, always fire-and-forget with `waitUntil` from `cloudflare:workers` — welcome on sign-up (Better Auth `databaseHooks.user.create.after`), password reset (`sendResetPassword`), and receipt on `checkout.session.completed`.

## 2026-11-14 — API keys, R2 file storage, newsletter, legal pages, design system

- **API keys.** `api_key` table stores SHA-256 hashes (never raw keys); `sk_live_` + 32 hex chars; `verifyApiKey` checks Bearer header, updates `lastUsedAt`. Only `/api/credits/consume` accepts Bearer auth — other endpoints stay session-only. Settings page (`/settings`) manages keys and shows usage history (`usage_event` table, last 50 actions).
- **R2 file storage.** `BUCKET` binding in `wrangler.jsonc`; `user_file` table tracks metadata (name, key, contentType, sizeBytes). Upload/download/delete via `/api/files`; 10 MB cap per file.
- **Newsletter.** `newsletter_subscriber` table (email unique, confirmedAt, unsubscribedAt); subscribe/unsubscribe endpoints are public (no auth) but idempotent. Content site has a `Newsletter.astro` component that posts to the SaaS API.
- **Legal pages.** Static pages in both apps: `/privacy`, `/terms`, `/cookies` — content site uses Astro pages, SaaS uses TanStack routes. Footer links added.
- **Design system.** Two registers under one token system: content site is brand register (warm paper `#f4f1e9`, ink `#1a1714`, terracotta `#a8331f`, Newsreader serif display type, grain texture); SaaS app is product register (teal `#176c6b` + clay `#c4633f`, cool paper `#e9eeed`, dark rail `#10211f` for dashboard/admin, KPI tiles, tabular-nums). Shared token names (`--color-*`) map differently per register.

## 2026-11-14 — AI playground, marketing pages, theme, waitlist, profile

- **AI playground.** Workers AI binding (`ai` in wrangler.jsonc). Four endpoints under `/api/ai/*` (summarize, translate, chat, image) — each consumes 1 credit, logs a `usage_event` row, refunds the credit on failure. `/playground` page has four tabs. Models used: `@cf/meta/llama-3.2-3b-instruct` (summarize/chat), `@cf/meta/m2m100-1.2b` (translate), `@cf/black-forest-labs/flux-1-schnell` (image). `bart-large-cnn` and `llama-3.1-8b-instruct` were requested in the spec but don't exist in the current Workers AI catalog — substituted with what works.
- **Blog + docs + changelog + showcase.** All on the SaaS app as public routes (not the content site — that one is for keyword/GEO pages). Blog posts are markdown files in `src/content/blog/` loaded via `import.meta.glob` with `?raw` at build time, parsed with `marked`. `gray-matter` was avoided — it pulls `Buffer` into the client bundle and breaks hydration; a 10-line frontmatter parser replaces it.
- **Theme toggle.** `.dark` class on `<html>` toggled by a sun/moon button in `SiteHeader` and `AppShell`. Persisted to `localStorage["sextant-theme"]`. Bootstrap script in `__root.tsx` before hydration to avoid flash; falls back to `prefers-color-scheme` on first visit.
- **Settings tabs.** Profile / API Keys / Files / Usage — four tabs in one page instead of three sections stacked vertically. Profile tab supports `authClient.updateUser`, `authClient.changePassword`, `authClient.deleteUser` (two-step danger zone).
- **Waitlist.** `waitlist_entry` table (email unique, source nullable); `POST /api/waitlist` public + idempotent + rate-limited at 10/min. Homepage signup form posts to it with `source: "homepage"`.
- **SEO meta.** `og:title/description/type/image`, `twitter:card`, `description` on the root document — references `/og-image.png` which is a placeholder for a future generated image.

## 2026-11-14 — i18n removed, English-only restored

- The scaffold briefly shipped a Chinese locale pack (`src/locales/zh.ts`) plus a `LocaleSwitcher` — added with no decision record and against the v1 rule "English only, no i18n framework". Both are removed.
- The typed `t()` / `LocaleProvider` plumbing stays, backed by `src/locales/en.ts` alone, so UI copy remains centralized and a second language can be reintroduced deliberately. `Locale` is now the literal `"en"`; there is no locale cookie and no switcher.
- Multi-language support, if ever needed, gets its own issue and a recorded decision first.

## 2026-11-14 — Content pages emitted directly, not via content collections

- `docs/PLAN.md` §4 originally specified Astro content collections for the keyword pages. The shipped implementation emits them directly: `src/data/keywords.ts` is the single source of truth and `getStaticPaths` in the route files produces the overview, Q&A index, and per-question pages at build time (106 HTML pages). No content-collection schema is involved.
- Functionally equivalent for this use case — the "collection" here is a typed TypeScript table, which is simpler to validate and review than markdown/MDX entries. Recorded as a deviation from the plan's wording.

## 2026-11-21 — Isolated acceptance resources and real Worker tests

- Keep public-preview resources unchanged. Generate explicit staging Wrangler
  configurations from a local resource manifest; only dedicated staging names
  may be provisioned or deployed by the staging commands.
- Store durable manual state, isolated automated test runs and sanitized sandbox
  evidence under the primary checkout's ignored `.sextant.local/`, shared with
  repository-local worktrees through Git's common directory. Local migrations
  and Vite use the same persistence path.
- Exercise HTTP routes and Better Auth cookies in the actual workerd runtime,
  with local D1/R2/KV bindings and controlled external services. Run integration
  and full Playwright suites on every PR, in addition to all existing gates.
- Use a private R2 mailbox for controlled test email in test/staging; real email
  delivery and OAuth acceptance remain explicitly separate.

- Static Astro pages prerender in Node using the adapter's supported
  `prerenderEnvironment` option. The content build uses no Worker bindings;
  this avoids a reproducible workerd self-fetch failure on this local runtime.
  Deployed content still uses the Cloudflare adapter and dedicated Worker.

## 2026-11-21 — Owned orders and atomic credit accounting

- The server catalogue owns product code, USD minor-unit amount, mode, credit
  grant and environment-specific Stripe price. Checkout accepts product code
  only and snapshots the catalogue in an owned, idempotently created order.
- Separate event deduplication from business settlement deduplication. A payment
  intent grants one credit pack; the first paid Pro invoice and every paid
  renewal invoice grant 1,000 credits once. Subscription status events never
  grant credits. Verify signatures on the raw body and retrieve canonical test
  resources before applying effects. Unsettled, mismatched and foreign payments
  cannot grant credits.
- Use D1 batches and SQLite ledger triggers rather than read/modify/write
  balances. Opening balances, signup, purchases, subscription invoices, usage,
  compensation and refunds all have source-linked ledger records. Consumption
  and usage history commit together; payment effects and event markers commit
  together. Injected failures must roll back the complete batch.
- Refund policy is cumulative proportional reversal, rounded down, with the
  entire grant reversed at full refund. Spent credits become debt; future grants
  repay debt first. Available balances never become negative. Cancellation
  preserves paid credits and only current active/trialing paid subscriptions
  have Pro entitlement. Historical canceled subscriptions cannot clear a newer
  active subscription. Anonymized financial records survive account deletion.
- Keep real Stripe acceptance separate from deterministic CI provider doubles.
  Prove actual hosted payments, signatures, D1 reconciliation and lifecycle
  actions on staging. Keep credentials/private fixtures separate from sanitized
  evidence. Email delivery and real OAuth remain outside this phase's claims.
- Disable credential form submission until hydration and use native POST form
  semantics, preventing premature SSR submission from placing passwords in URLs.

## 2026-11-21 — Scheduled cancellation normalization

- A real customer-portal cancellation on a flexible-billing test subscription
  returned `cancel_at` equal to the period end with `cancel_at_period_end=false`.
  Normalize both representations into `cancelScheduled`; retain the deployed
  SQL column name `cancel_at_period_end` to avoid a destructive schema change.
- Scheduled cancellation retains active Pro and paid credits. Only canonical
  provider terminal state removes the plan. Cover both representations in real
  Worker tests and the timestamp form in actual Stripe sandbox acceptance.

## 2026-11-22 — Authentication email acceptance and recovery

- Keep authentication email dispatch asynchronous to preserve the same reset
  response for existing and unknown accounts. Treat Resend `{ error }` results
  as failures, and log only a fixed failure message without provider payloads.
- Revoke all existing sessions after password recovery. Reset tokens are
  consumed by Better Auth; verification links remain idempotent after verification
  and do not create sessions.
- CI reads only its own private R2 mailbox, through local filesystem access.
  No mailbox or test endpoint is exposed by the application.
- Enable real staging delivery only through explicit `--email` configuration,
  a verified sender and an exact designated recipient. Default staging remains
  the private mailbox. Public-preview configuration is unaffected.

## 2026-11-22 — Controlled Google identity provider

- The installed Google code-exchange adapter decodes its identity token in
  `getUserInfo` without invoking its signature verifier. Wrap that mapping with
  Better Auth's exported `verifyProviderIdToken` in all environments. Reuse its
  Google keys, issuer, audience, algorithms and expiry policy; do not implement
  a separate verifier. Invalid callback identity tokens cannot create sessions.
- CI redirects the Google adapter's authorization/token/key endpoints to a
  loopback-only signed OIDC provider through Better Auth's plugin initialization.
  Its Google profile mapping and Better Auth callback, state, PKCE and identity
  token verification remain active. Test signature, audience, issuer and expiry
  failures; do not bypass identity validation.
- The override requires `APP_ENV=test` and loopback application/provider URLs.
  Default and hosted deployments use the built-in Google provider. Never map
  `GOOGLE_OAUTH_TEST_BASE_URL` into staging secrets.
- Real Google acceptance has a separate explicit `--google` staging profile,
  dedicated client, exact callback and owner-completed consent. Restore defaults
  by clearing acceptance secrets and redeploying. Keep #23 open until hosted
  consent, session and logout have been observed.
- Better Auth diagnostics retain only component, level and a fixed event name.
  Its raw callback failures can contain OAuth state or provider response bodies;
  neither messages nor payloads enter application logs.

## 2026-11-22 — Dedicated Resend test accounts for hosted acceptance

- Allow the official `onboarding@resend.dev` test sender on the explicit staging
  email profile, with the inbox associated with a dedicated test Resend account.
  A custom domain and a personal daily-use account are unnecessary for this route.
  Custom sender domains still require verified-domain preflight.
- The default test-sender preflight validates configuration without sending or
  claiming API-key validity and recipient ownership. Resend enforces its own
  default-sender recipient restriction. Application dispatch retains its exact
  designated-recipient guard in both sender modes.
- Official Resend simulation recipients exercise provider events but cannot
  satisfy observed inbox receipt or link completion. Keep #22 open until those
  outcomes are observed with a dedicated inbox.

## 2026-11-23 — Safe hosted OAuth diagnostics

- Defer real Google consent to the owner's later Cloudflare deployment and
  existing Google account. Keep isolated signed-provider tests active; do not
  create an external account or claim real provider acceptance.
- Correlate authentication stages with a server-generated request UUID,
  environment and build revision. Preserve allowlisted failure categories,
  token-exchange and identity-verification outcomes, and explicit session creation.
  Never log provider messages, identities, codes, state, tokens or cookies.
- Show the callback request reference on retryable login errors. Authorization
  and callback requests have distinct ids; do not correlate them using OAuth state.
- Filter Wrangler tail envelopes before emitting local evidence. The raw envelope
  can include sensitive callback URLs even when application console logs are safe.
- Bake the source revision into normal SaaS builds and mark the ordinary Worker
  configuration as production; explicit test/staging revisions retain precedence.

## 2026-11-23 — First deployment from a configured template

- Treat checked-in bindings as existing template data. Validate and update SaaS
  JSONC structurally with MIT-licensed `jsonc-parser`, and validate content TOML
  with BSD-3-Clause-licensed `smol-toml` before editing its root name/account.
  Preserve unrelated configuration and named environments.
- Use an ignored minimal provisioning config and propagate the chosen account
  through the tooling environment because some account-level Wrangler commands
  deliberately skip config loading. Resolve D1/R2/KV resources by exact project
  names and reuse them on reruns. Disable Wrangler's automatic config edits.
- Apply remote migrations before deployment and create the auth signing secret
  only if absent. Keep the generated value private and retain existing secrets.
  Recognize only Wrangler's exact missing-Worker response as an empty secret
  list; permission and network failures stop setup. Secret creation can initialize
  the new Worker before the app deploys.
  Build and deploy both apps with explicit configs; pass content canonical and
  SaaS origins into both first-deploy and CI content builds.
- Keep dry runs free of commands and writes. Setup-only mode still provisions
  resources and applies local migrations, while skipping hosted changes to
  migrations, secrets and Worker deployments.
- Invoke JavaScript pnpm entries with Node and native pnpm entries directly.
  This supports the standalone CI installation and nested deployment/migration
  commands on Windows without executing a command shim through a shell.

## 2026-11-23 — User-scoped KV demo storage

- Scope authenticated demo values under `user-cache:v1:<encoded-user-id>:<key>`.
  Internal configuration retains a separate namespace. Never read or migrate
  legacy unscoped values through the user API.
- Validate logical keys and strict value bodies before KV operations. Limit keys
  to 128 safe ASCII characters and values to 64 KiB of UTF-8 data.
- Actual Worker regressions prove two-user isolation and internal configuration
  integrity, including attempts to write a logical `config:<revision>` key.

## 2026-11-23 — Retained hosted authentication diagnostics

- Persist application console logs for ordinary SaaS and generated staging
  deployments at full sampling, allowing later request-id lookup after the
  owner's hosted login test. Cloudflare controls retention and account limits.
  Filtered local capture remains available for durable sanitized evidence.
- Disable automatic invocation records and traces because URLs can contain
  OAuth callback parameters or password-reset tokens in paths. Enable query-string
  redaction as well. Retain the application's safe registered-route request
  records and allowlisted authentication stages instead.

## 2026-11-23 — Application data boundary and PostgreSQL support plan

- Keep D1 as the default. Each deployment selects one backend; PostgreSQL,
  validated first with Supabase, will be an additional backend. Better Auth
  and R2 remain the authentication and object storage choices.
- Expose typed application repositories and atomic credit/payment operations.
  Domain records contain ordinary TypeScript values, never driver types.
  Handlers and provider orchestration use the application store; dialect
  schemas, queries and transaction mechanics stay inside database adapters.
- Better Auth continues to use its official Drizzle adapter through a dedicated
  factory. Shared pricing, refunds and entitlement policy stay above drivers.
- Preserve D1 ledger batches/triggers and migrations. Maintain independent
  PostgreSQL schemas/migrations and run the same business acceptance against
  both implementations. Moving existing data between engines is separate work.
- Phase 1 extracts the D1 implementation (#35); PostgreSQL (#36) and deployment
  integration (#37) follow. Hosted Supabase acceptance requires dedicated owner
  resources and must not be claimed from local PostgreSQL evidence.

## 2026-11-23 — PostgreSQL backend and shared settlement policy

- Add `DATABASE_PROVIDER=postgres` alongside the default `d1`, with independent
  Drizzle schemas and migration histories. PostgreSQL is first targeted at
  Supabase; the application continues to own authentication with Better Auth.
- Keep application records identical across drivers. PostgreSQL uses bigint
  for integer units and epoch timestamps, timestamptz for Date values, and
  boolean for flags. Safe-integer constraints protect money and balances.
- Share payment ownership, amount and lifecycle validation above the adapters.
  D1 accumulates its existing atomic batch; PostgreSQL executes the policy in
  a transaction with account row locks and an event advisory lock. PostgreSQL
  ledger validation/application triggers retain the same debit, debt, usage
  and idempotency behavior as D1, including direct database maintenance writes.
- Node-postgres pools belong to a single Worker request, with cleanup after
  tracked background data work. Hosted PostgreSQL requires Hyperdrive; direct
  URLs are allowed only for loopback test/development. Keep Hyperdrive query
  caching disabled when provisioning it in the deployment phase.
- Enable RLS with no client policies on application tables, preventing
  Supabase's anonymous/authenticated Data API roles from exposing backend data.
  The server uses a trusted owner connection; user authorization remains in
  Better Auth and ownership-scoped repository operations.
- Run shared actual-Worker HTTP, email, signed OAuth and browser acceptance
  against disposable PostgreSQL databases. Keep a PostgreSQL upgrade/RLS test
  alongside the D1 upgrade test. Hosted Supabase evidence remains pending.

## 2026-11-23 — Provider-aware database setup and deployment

- Keep D1 as the template default; select the deployed backend in Wrangler vars
  and bind either DB or HYPERDRIVE. Setup accepts a dedicated Hyperdrive id for
  PostgreSQL, validates disabled query caching and the migration origin/owner,
  and checks connectivity before provisioning or writing configs.
- Supply PostgreSQL migration credentials only through the tooling environment.
  Hosted migrations use TLS and the same direct origin as Hyperdrive; local
  migrations accept only loopback targets. Never upload migration URLs as Worker
  secrets, print them in commands, or commit local emulation connection strings.
- PostgreSQL setup provisions R2/KV but no D1. Keep local PostgreSQL provisioning
  separate from hosted setup. Use an independent PostgreSQL staging namespace and
  state directory; preserve the original D1 staging resources.
- Gate deploy on both D1 and PostgreSQL Worker/browser CI suites. Use disposable
  PostgreSQL service databases; publish only sanitized test summaries. Route remote
  migrations through the committed deployment provider before deploying the Worker.
- Hosted Supabase/Hyperdrive acceptance remains open until dedicated resources are
  available. Existing data transfer, alternate payment providers and other platform
  capabilities remain separate work.

## 2026-11-23 — Hosted Supabase connection and first staging deployment

- A dedicated Free Supabase project in Singapore is used for PostgreSQL staging.
  The local runner cannot reach its IPv6-only direct endpoint. Explicitly use
  the dashboard-provided IPv4 Session pooler for both migrations and Hyperdrive,
  retaining exact origin/owner matching and disabled Hyperdrive query caching.
  Session mode preserves the migration advisory lock; transaction mode is excluded.
- Verify TLS with the provider CA from the authenticated dashboard. Export
  Node's `NODE_EXTRA_CA_CERTS` before launching migration tooling and upload the
  CA for Hyperdrive `verify-full`. Keep connection credentials and certificates
  in ignored local state. Data API is disabled for this server-only test project;
  application migrations still enable RLS on every public application table.
- Allow staging secret upload to initialize an absent Worker. Accept only
  Wrangler's exact missing-Worker error for the selected staging name; all other
  secret-list failures stop setup without revealing provider details.

## 2026-11-23 — Private R2 outbox and Cloudflare job delivery

- Persist rendered transactional mail in a reserved private R2 prefix before
  publishing a UUID-only queue message. This avoids new dialect-specific job
  tables and keeps credentials/recipient data out of queue payloads and logs.
- Use conditional writes for processing leases, bounded backoff, six attempts,
  dead-letter routing and a cursor-based five-minute maintenance scan. Successful
  and expired records lose payloads; expired records are eventually removed.
- Preserve provider idempotency keys and bound retries below Resend's 24-hour
  retention. Document at-least-once behavior for providers without deduplication
  and the separate account/payment-to-outbox transaction boundary.
- Auth awaits persistence but keeps generic responses on failure; enqueue errors
  must alert operators. Real receipt and user-completed links remain separate
  hosted acceptance gates.

## 2026-11-23 — Hosted abuse policies and verified-user limits

- Generate per-project integer namespaces for separate 10/20/30/120 per-minute
  Cloudflare policies. Hosted configuration is required; unavailable bindings
  fail protected requests with 503 rather than silently using process memory.
- Apply a broad IP ceiling before identity lookup and a verified-user counter
  for protected operations. Public auth/email capture retain IP limits. Never
  accept forwarded-IP headers outside the loopback development/test harness.
- Cloudflare counts are approximate per location. Correct earlier documentation
  that described a strict distributed ceiling or identical local behavior.
  Financial and storage quotas require database transactions.

## 2026-11-23 — Reserved file quotas and recoverable R2 writes

- Reserve metadata before writing R2, using one conditional D1 insert or a
  PostgreSQL transaction locked on the owning user. Sum and count include all
  file states, so concurrent reservations cannot exceed configured quotas.
- Keep uploading/ready/deleting states. Return only ready files; release quota
  after confirmed object deletion. Compensation and bounded maintenance handle
  partial failures without pretending a database/R2 distributed transaction exists.
- Reserve a new object prefix for safe orphan reconciliation. Existing files
  remain ready and keep their keys; never sweep arbitrary bucket contents.

## 2026-11-23 — Dependency readiness and isolated recovery evidence

- Separate public liveness from credential-protected dependency readiness. Probe
  database schema access, R2 and KV in parallel with bounded response time; return
  only fixed status labels. Monitoring authentication must survive database loss.
- Keep timed-out database work tracked until settlement before connection cleanup.
  Do not claim that a response timeout cancels a provider operation.
- Exercise exports and restores only into newly created disposable databases.
  Validate restored authentication hashes, ledger triggers and file metadata;
  preserve RLS on PostgreSQL and foreign-key integrity on D1.
- Install D1 triggers after data restoration to avoid replaying credit mutations.
  Treat local restore, hosted recovery and object recovery as separate evidence.
- Keep alert destinations and hosted backup schedules explicit deployment gates;
  implementing probes does not mean an operator has received an alert.

## 2026-11-25 — Public TanStarter feature benchmark and template priority

The owner explicitly selected tanstarter.dev as the functional benchmark and
prioritized finishing Sextant before the independent ReleaseKit product (#57).
Public documentation and visible workflows may be used to identify missing
capabilities. This clarifies the earlier restriction against third-party
reference templates: implementation remains independent, and no proprietary
source, branding or assets are reused. Astro, TanStack Start, Hono, English-only
UI and the tested Stripe default remain the accepted architecture. Comparison,
source dates and closure evidence live in `TANSTARTER-ALIGNMENT.md`; #58 tracks
the roadmap reconciliation and #59-#61 track newly identified existing-feature
gaps. A completed product plan does not establish template or product acceptance.

## 2026-11-25 — Durable generation tasks and credit reservations

Replace synchronous playground debits with persisted, owner-scoped generation
tasks on D1 and PostgreSQL. The existing queue transports a versioned generation
message distinct from mail; database leases and terminal transitions control
execution. A single model attempt, bounded input/output, three pending tasks per
user and 100 accepted tasks per rolling day constrain external work. Store result
and credit settlement atomically; expired/failed reservations release once.
Ambiguous attempts are not retried automatically against the model. Cron recovers
unpublished work and expired leases. Unsupported image editing is explicitly
retired, and image generation validates the documented base64 JPEG contract.
TanStack Query polls saved task state; refresh does not lose completed results.

## 2026-11-25 — Retryable account deletion and account-scoped client state

Use an application deletion endpoint after password verification or a five-minute
fresh-session check. Freeze new external work before bounded object cleanup and
only then delete the user atomically. Preserve nullable financial records;
active billing, pending work, debt and administrators block the operation.
Generic auth deletion and administrator removal cannot bypass these checks.
Keep failed cleanup retryable through Settings. Query cache identity and local
form state follow the authenticated account, with cancellation at account changes.

## 2026-11-25 — Bounded administration and atomic privilege changes

Keep account management behind explicit application contracts. Read bounded joined
pages and safe details; serialize role/status updates with session revocation and
fresh actor authorization. Protect the actor's own account and require another
active administrator when changing a target, so reciprocal mutations cannot remove
all administrators. Block generic auth administration, including impersonation, to
prevent alternate paths around lifecycle and role invariants. D1 uses an atomic
batch; PostgreSQL uses a short user-table lock for rare administrative writes.

## 2026-11-25 — Independent monitoring and bounded hosted recovery

Use GitHub Actions outside the Worker runtime for dependency and synthetic-account
monitoring. Keep mail explicitly opt-in, transition-based, rate-bounded and
idempotent; preserve non-sensitive counters across runs. A real inbox receipt is
separate evidence from provider acceptance. Exercise encrypted D1 and owned R2
recovery using newly provisioned fixture resources only, with application-level
sign-in/checksum/credit assertions. Export tables/data before restoring triggers
so credit ledger imports do not replay balance mutations. Keep PostgreSQL hosted
recovery and actual production backup scheduling as separate deployment duties.

## 2026-11-25 — Durable newsletter intent and truthful provider support

Replace fire-and-forget stubs and the Resend owner notification with persisted
per-subscriber desired state and serialized provider synchronization. Share the
existing queue/Cron machinery using UUID-only typed messages. Pin rows to their
provider destination, stop interrupted calls for reconciliation, bound retries,
and keep unsubscribe consistent with the latest intent. Support current Resend
Contacts and Beehiiv contracts, remove unsupported MailCheap behavior, and keep
local mode the default. No broadcast or remote acceptance is implied. Scope CORS
to public preference endpoints for the independently deployed Astro form.

## 2026-11-25 — First-party ReleaseKit validation resumes

After the template follow-up merged, the owner explicitly selected ReleaseKit
as a real overseas website built with Sextant. Resume #57 in the independent
private AllureCurtain/releasekit repository, starting with clean revision b61ad4a.
Product-specific code stays there; reusable setup/runtime defects return here
through focused issues and PRs. #56 remains open for real scheduled execution.

## 2026-11-25 — Temporary staging Cron allocation

The owner approved pausing the five-minute schedule on
`sextant-staging-postgres-saas` to free one of the account's five Cron slots for
the independent ReleaseKit preview. Requests and queue consumers remain active;
scheduled recovery on PostgreSQL staging is paused. Retain its desired config
and record the live exception in `archive/RELEASEKIT-VALIDATION.md`. Coordinate the slot
before staging redeployment or restoration. No paid upgrade was authorized.

## 2026-11-25 — Public site configuration across independent apps

Use a framework-independent `@sextant/site-config` workspace package for public
identity, metadata defaults, contact destinations, navigation and widget visibility.
Both apps and email templates import it directly; neither app imports the other's
pipeline or auth/billing code. Keep runtime origins, credentials and the existing
price catalogue separate. Widget switches control presentation only; server access
checks and provider contracts remain authoritative. Missing contact channels render
no placeholder destinations. Brand text is escaped in HTML emails and JSON-LD.

The owner reaffirmed TanStarter template adoption as the main goal. ReleaseKit
remains a first-party example for finding reusable defects; its private CI account
limitation does not block this template work. Guided project/repository creation
follows public configuration as a separate task. Editorial demo and legal content
still need product-specific review after a rename.

## 2026-11-25 — Independent project export and resumable adoption

Add a local-first `project:create` command for #78. Export tracked regular files
from an immutable template commit, apply public identity and replace deployment
configuration with isolated local defaults. Keep the source revision in a public
manifest and optional new Git history; never inherit source secrets, resource IDs,
history or state through a parent repository. Run the TypeScript entry point with
the supported Node runtime so dry run does not emit build products.

Installation and local migrations are the default. Git initialization, GitHub
publication and Cloudflare deployment require explicit flags. Reuse `deploy:setup`
for provisioning, migrations and hosted verification; leave provider credentials
and GitHub Actions secrets with the operator. Persist private step completion and
verify identity on resume. Stop ambiguous repository creation rather than adopting
an unproven existing remote. Never force-push, delete resources, pause another
service's Cron or upgrade account capacity as part of project creation.

Fresh-project acceptance exposed remote Workers AI initialization and a debugger
port collision when both dev apps start together. Disable remote bindings in Vite
unless the operator explicitly exports `SEXTANT_REMOTE_BINDINGS=true`, and allocate
a free SaaS inspector port. Hosted Worker bindings are unchanged; local AI doubles
remain test fixtures rather than claims of real inference.

## 2026-11-25 — Configurable account and public social navigation

Extend public site config with existing account destination keys and labelled
HTTPS social URLs. Use Radix's MIT-licensed dropdown primitive for keyboard,
focus, dismissal and collision behavior. Keep logout fixed, retryable and coupled
to private-query cleanup after successful sign-out. Signed-in public headers and
the authenticated app shell share the same menu. Persist Settings selection in
validated URL search state so the profile destination works from another tab.
The consistently dark sidebar uses fixed light text rather than the page token,
which becomes black in dark mode. Astro renders public social links without
importing SaaS authentication or components.

## 2026-11-25 — Opt-in browser analytics adapters (#82)

Preserve Cloudflare Analytics Engine for server business events and add an
independent, dependency-free browser adapter shared by Astro and TanStack Start.
Each app selects one provider with public build variables; development is disabled
unless explicitly opted in. Retain the original Astro Cloudflare token fallback
while allowing explicit disabling. Avoid HTML interpolation in app loaders and
validate provider IDs and HTTPS script URLs.

Use manual sanitized pageviews for GA4, Umami and current Plausible scripts.
Cloudflare and Clarity own their navigation collection. Keep initialization
singleton and pending events bounded; provider failure must not break navigation.
Do not claim third-party recordings or automatic events share template payload
guarantees. Use isolated browser doubles in CI, with real dashboard receipt and
provider configuration explicitly left to the adopting owner.

## 2026-11-25 — Review bundles for independent template updates (#83)

Guided exports intentionally start independent Git history. Prepare binary-capable
patches between the manifest's committed template baseline and a selected descendant
revision rather than merging unrelated repository histories. Import base Git objects
only when the operator applies the reviewed patch in a dedicated product worktree.

Protect identity, Wrangler configuration, repository workflows, generated project
content and database migrations from ordinary patch application. The preparation
command writes only a new external review directory, rejects dirty product state
and unsupported links, and never runs selected template code or remote operations.
Advance the manifest only after source acceptance and protected-file decisions,
recording intentional skips in the product PR.

## 2026-11-25 — Explicit origin and GitHub launch configuration (#86)

Keep domain ownership and deployment separate from configuration. Preview local
identity/origins by default; explicit writes preserve resource bindings and named
environments while adding exact custom-domain routes. Verify the project GitHub
origin before setting repository variables or syncing allowlisted deployment
credentials through private stdin. Application runtime secrets never enter this
path. Leave the deploy gate disabled through partial configuration and enable it
only in a separate command after matching main/configuration and secret names.

Public analytics variables flow into the respective CI app build. Repository
metadata and provider doubles establish configuration contracts, not real DNS,
certificate, credential permissions or callback acceptance. Those remain the
adopter's domain/provider acceptance tasks. No domain deletion or Cron reallocation.

## 2026-11-25 — Structured examples on durable AI tasks (#88)

Extend the saved-task contract with taglines and support decisions rather than
introducing a second synchronous inference path. Keep the existing Llama model
for taglines with JSON mode; use Workers AI Clef/Clef Flash for typed decisions.
Validate the returned option probabilities, score/legend and selected model.
Never invent confidence from free-form text or automatically act on a ticket.

Store bounded validated structured output as JSON within the existing result
column, preserving both database adapters without a migration. The frontend
parses saved results and renders text/lists; malformed provider output refunds
through the existing terminal transition. External model charges and availability
remain distinct from one internal credit and controlled provider tests.

## 2026-11-25 — Saved speech through Workers AI (#90)

Reuse durable generation tasks for bounded English speech, selecting an
allowlisted Aura 2 voice with explicit MP3 encoding. Bound the binary stream in
time and bytes, validate the file header, and use existing owned R2 upload and
cleanup contracts. A saved audio control reads the authenticated result URL;
there are no public uploads or third-party URLs. Preserve one internal credit
and atomic settlement, with file compensation when a result cannot be committed.

Use a checked-in original silent MP3 for browser decoding/playback acceptance.
Tests do not depend on paid inference or runtime media tooling. Document real
provider charges and hosted speech separately from deterministic fixtures.

## 2026-11-25 — Owned image inputs for saved captions (#91)

Reuse the private file store and durable task contract for image descriptions.
Accept only an owned file ID, never a remote URL or image bytes in the task JSON.
Check ready ownership again at execution, bound input bytes/read time, check its
signature and pass inline data to the verified Gemma 4 vision contract. Source
files remain under the user's existing storage quota and deletion controls.

Offer brief, detailed and accessible alt-text presets with bounded additional
instructions. Reject truncated, refused, empty or oversized output and release
the task credit. Signature inspection is deliberately not claimed as full image
decoding. Text within images and generated descriptions are untrusted content;
results are text for human review and never trigger actions.

## 2026-11-25 — Private reference images and Klein model choice (#92)

Implement editing through the documented Workers AI Flux 2 Klein multipart
contract, reusing owned image input and durable settlement. Keep Schnell as the
generation default and offer Klein 4B/9B for generation or single-reference edits.
The template intentionally uses Cloudflare for editing rather than adding a fal
account dependency; this is capability equivalence, not a claim of fal support.

Resize local edit inputs in the browser before upload, and enforce provider input
dimensions on the server. Use a fixed 512-square output to bound example work.
Validate JPEG/PNG result size and dimension headers before storage; keep source
files and result files separate. Private downloads, quota limits, cleanup and
one integer credit per task remain unchanged across model choices.

## 2026-11-25 — Explicit gateway source search (#93)

Use Cloudflare's Web Search binding for Ceramic/Exa/Linkup and require an explicit
gateway setting. Expose configuration availability, not secret provider keys or
an unverified service-health claim. Optional BYOK alias selection preserves the
provider's fail-closed no-credit-fallback behavior. Search is a saved durable task
with one integer credit, the existing isolation and exactly-once terminal paths.

Store bounded source links and plain-text snippets, never fetched pages or generated
claims of source verification. Validate safe URL schemes/credentials and drop
provider metadata. Empty results are a complete response; malformed or unavailable
responses fail and refund. Configuration, controlled contracts and actual gateway
acceptance remain separate evidence.

## 2026-11-25 — Saved translation language controls

Keep translation on the existing Workers AI Llama model and durable credit lifecycle while exposing ten validated source/target languages and automatic source detection. Preserve the source text on swap and label saved results with their requested pair, so reversing controls cannot relabel an earlier result. Store versioned metadata inside the existing result field; render older plain-text results unchanged. This avoids a migration and retains source-text erasure after settlement. Model equivalence and multilingual quality are not implied by matching controls.

## 2026-11-25 — Best-effort server caching

Use the existing optional Workers KV binding for reusable validated read-through helpers. Separate server cache keys from private demo values and internal maintenance keys. Cache public configuration for 60 seconds; keep auth, credits, payment and newsletter state authoritative in the database. KV errors must not turn a healthy origin read into an application outage. Invalidation is bounded and explicitly eventual; short TTLs and versioned keys mitigate stale cross-region values without claiming strong consistency.

## 2026-11-25 — Payment alerts as settlement-atomic work

Persist a payment-alert row only with a new successful settlement and its credit grant, using the payment identity as the primary key. Keep webhook URLs/signing secrets only in Worker secrets; the row stores a destination hash and minimal payment/product fields. Provider sends happen after commit through Queues and Cron recovery. Disabled or malformed notification configuration cannot prevent payment settlement; malformed configuration emits a fixed diagnostic and does not backfill old payments.

Discord and Feishu do not supply a delivery idempotency key for these webhook calls. Retry only definite rate limits automatically; network errors, 5xx, invalid receipts and interrupted leases require operator reconciliation and explicit duplicate-risk acknowledgement. Stable destination hashes prevent replay to another channel after configuration changes. This provides durable work and payment-event deduplication, not guaranteed exactly-once external messaging.

## 2026-11-25 — Private purpose folders and stable file pages (#106)

Retain owner-prefixed generated R2 keys and derive purpose folders from that key,
avoiding a schema migration or public folder API. Use creation-time/UUID keyset
pagination with per-query ownership checks. User upload policy is server-owned,
fails closed and stays within the existing 10 MiB hard ceiling. AI output and
image-input validation retain their separate bounded provider contracts.

## 2026-11-25 — Validated English Markdown blog (#110)

Keep the existing author-controlled Vite/Marked pipeline separate from Astro.
Share one strict frontmatter parser between the application and prebuild, reject
duplicate slugs and malformed metadata, and add optional covers/categories plus
stable URL pagination. No Content Collections dependency or CMS is introduced.

## 2026-11-25 — Configurable presentation defaults (#111)

Keep theme selection in the SaaS pre-hydration bootstrap and shared branding in public build-time configuration. Optional fields preserve existing exports. Disabled switching honors the configured theme; blocked storage cannot suppress the system preference. Local decorative logos accompany readable brand text, with a dark-rail override. Astro keeps its existing content palette and light asset.

## 2026-11-25 — Owned private profile avatars (#112)

Reuse ready private files and the existing image signature/size checks. Store a typed file marker in the existing user image field and resolve each display against the current account/file records, avoiding stale auth-session images. Generic client image writes cannot bypass this path. Replacing/removing selection preserves user files for explicit cleanup. OAuth remote images remain metadata and are not fetched by the avatar UI.

## 2026-11-25 — Server-authoritative login method switches (#118)

Select authentication methods with server variables and derive public availability from the same helper plus actual provider credentials. Guard direct Better Auth starts/linking/callbacks as well as UI. Keep existing sessions and account lifecycle intact; a deployment flag is not a substitute for explicit session revocation. Invalid explicit flags fail closed.

## 2026-11-25 — Independent SaaS public discovery (#117)

Use the deployment's validated public origin for canonical URLs and curate an explicit public route catalog. The SaaS sitemap does not depend on the Astro content pipeline or account data. Blog disablement controls both routes and discovery. Staging noindex remains separate from authorization; metadata/crawler files never confer privacy by themselves.

## 2026-11-25 — Evidence-scoped benchmark and onboarding claims (#95)

Keep functional alignment separate from identical providers, implementation and
commercial offerings. The alignment ledger names retained architecture/model
choices and external acceptance. Use the guided clean export as the public
quickstart. Correct sample content and old documentation that promised zero-config
deployment, unbuffered uploads, absent Node compatibility or silent email success.
These corrections supersede such historical descriptions; they do not change the
existing runtime or durable delivery contracts.

## 2026-11-26 — Serialize recurring checkout and reconcile interrupted creation

Reserve or resume one unresolved subscription order per account before any
provider request. D1 uses a guarded atomic insertion; PostgreSQL serializes
reservations with an account advisory transaction lock. Reuse the original order
and provider key when a caller supplies a different request key. Treat every
subscription status except canceled/incomplete_expired as nonterminal.

Pin new subscription checkout expiry to order creation plus 24 hours. Resume
creation only during the first 23 hours; after expiry retrieve or search provider
state before releasing the reservation. A bounded incomplete search or provider
failure denies replacement; an ambiguous completed checkout waits for settlement.
This avoids creating a second payable subscription merely because a client lost
its response or a provider idempotency record aged out. Existing provider sessions
remain authoritative. A private request-alias table preserves each UUID across resumed orders and is
backfilled for existing orders. It is deleted with the account; payment amounts
and retained financial records are unchanged.

## 2026-11-26 — Retain isolated Google staging after owner acceptance (#23)

The owner's real Google consent, verified session, single signup credit grant,
logout protection and repeat login passed on dedicated D1 staging. This completes
the deferred hosted acceptance recorded on 2026-11-22; isolated signed-provider
CI coverage remains separate and enabled. See `archive/GOOGLE-ACCEPTANCE.md` for evidence.

Keep the dedicated client in External / Testing mode for continued owner testing,
with no linked billing account and only identity/email/profile scopes. Secrets
stay in ignored configuration and the dedicated D1 staging Worker. Production,
PostgreSQL staging and ReleaseKit require their own Google acceptance if enabled.
Retain the intentionally paused staging Cron configuration when deploying or
rolling back OAuth; generic profile regeneration must not restore those schedules.

## 2026-11-26 — Enforce shared plan allocations (#140)

Public pricing and backend allocations share `config/entitlements.ts`. Active or
trialing known plans grant paid limits; all other states use Free. Storage caps
are optional deployment ceilings, not replacements for plan policy. D1 resolves
the current entitlement inside each conditional INSERT; PostgreSQL locks the
owner and entitlement while checking usage and inserting. API keys count only
unrevoked rows. File limits include unfinished and deleting rows, including AI
outputs. Downgrades never delete resources. Existing explicit storage overrides
remain ceilings and must be removed to expose larger paid-plan capacity.

## 2026-11-26 — Explicit Stripe payment mode (#141)

Keep test as the default. Live requires explicit mode, production environment,
HTTPS and matching live credentials; reject Stripe doubles on that path.
Validate canonical resources and signed event/object modes before accounting.
A valid signature from the wrong mode is a verification failure, not an event to
process or deduplicate. Keep test and live deployments, data and signing secrets
isolated. Local signed fixtures verify the new contract without activating or
charging a live account.

## 2026-11-26 — Validated commercial configuration and immutable order terms (#142)

Use one public `config/commerce.ts` for signup credit policy, plan limits and
products. Keep provider credentials in deployment secrets and price IDs in
declared server variables. New checkouts derive entirely from active source
configuration; the legacy product table is retained for compatibility but no
longer authorizes sales. Snapshot plan ID and interval alongside all existing
commercial terms on each order. Backfill previous subscription orders as Pro
monthly. Renewals, cancellation and refunds resolve those snapshots, never the
mutable catalog. Yearly credits grant on each paid annual invoice, not monthly.
Retain retired plan definitions for existing subscribers; retiring a product
only removes new sales. Direct portal plan changes are not supported: fail
closed on changed price/interval and reconcile before allowing such a migration.

## 2026-11-26 — Persist explicit deployment choices (#143)

Separate public environment profiles from credentials. Validate selected
origins, resources, services and bounded numeric UTC Cron fields before cloud
mutations; scope resource manifests by project/environment. Optional service
credentials are required only when enabled. Bulk updates preserve omitted
secrets, and explicit disablement uses runtime switches instead of deleting
keys. Legacy staging preserves existing provider availability without inferring
permission to copy credentials. First profile adoption pauses Cron even when a
stale generated file contains a schedule; subsequent commands reuse the saved
explicit choices. Fresh exports start with Cron paused.
Catalog-driven Stripe checks are read-only; historical Sextant provisioning
requires a named legacy flag. Live activation remains the separate reviewed
PAYMENT-MODES procedure.

## 2026-11-26 — Public modules with shared enforcement and product presets (#144)

Use explicit build-time capability booleans shared by server policy, public
configuration, menus, routes and guided project creation. Disabled module APIs
return 404 before provider work. Keep auth/account mail and durable recovery as
core infrastructure; hiding user uploads must not remove the mail bucket/queue.
Missing optional providers are reported as unconfigured, not as enabled service
health. Disabling AI refunds queued reservations without inference.

Generate free-tool, subscription and AI-credit starting configurations as normal
public files, preserving one implementation and migration history. Product
presets select a neutral homepage using configured copy. Extend menus with
validated local business destinations and optional audience/capability filters,
while retaining route/API authorization and existing builtin keys.

## 2026-11-26 — Separate stable library fixtures from configured product acceptance (#145)

Library unit tests use explicit contract fixtures instead of inheriting a product's
editable commercial or capability choices. Product runtime/browser acceptance
reads the actual config and exercises enabled and disabled paths. Preset exports
select those portable checks on both adapters while the template retains its
demonstration regressions. Provider doubles declare UTF-8 for non-USD currencies.
This keeps product validation useful without forcing disabled features back on
or editing core handlers for a fixture.

## 2026-11-26 — Validate existing defaults before expanding providers (#152, #153)

The owner prioritizes usable, correctly configured defaults over matching every
TanStarter provider. Keep Stripe as the payment implementation; do not add payment,
database, AI or storage providers as part of this audit. Retain D1/PostgreSQL,
Better Auth, R2, durable jobs and existing optional integrations with explicit
hosted-evidence boundaries.

Treat empty optional provider selectors in the environment example as omitted
defaults. Advertised Stripe checkout availability must also require webhook
signing configuration, and direct checkout must reject incomplete configuration
before any order or provider writes. Configuration checks do not prove credentials,
registered endpoints or delivery; real signed sandbox acceptance remains separate.

## 2026-11-27 — Explicit growth content lifecycle (#157)

Keep the existing SaaS blog and legacy keyword URLs. New acquisition content uses
one validated build-time inventory with stable IDs/slugs, publication states,
sources, authors and real dates. Plain authored data and Markdown keep this small
initial collection inspectable and provider-neutral; no auth/billing imports enter
the content app. Optional remote providers must adapt to the same inventory.

Only published entries create pages, aliases or discovery records. Fail builds on
invalid dates, collisions, broken related links, canonical mismatch and broken
local links. Generate 301 asset rules for explicit aliases; withdrawal removes
pages and aliases (404). Local/placeholder/noindex builds omit crawler discovery
but retain a local search over published content. Structured data reflects visible
facts without invented prices or reviews. Use fixed campaign identifiers for
product entry, with no automatic cross-origin identity sharing.

## 2026-11-27 — Opt-in explicit PostHog events (#158)

Use the Capture API with an authored field allowlist instead of loading a broad
browser SDK. Keep operational Cloudflare analytics separate. Store account consent
in the selected database; never treat a missing preference as consent. Allow a
short-lived encrypted anonymous handoff only between configured origins and after
consent at both ends. Reset browser identity across logout/account changes.

Claim server event UUIDs atomically before bounded best-effort delivery. Conversion
telemetry cannot alter business results; the financial ledger remains authoritative.
This intentionally accepts loss after a claim/crash or exhausted attempts instead
of adding a financial-grade analytics outbox. Paid settlement, including zero-credit
subscriptions, is distinct from credit-grant success. See POSTHOG.md for limits.

## 2026-11-27 — Public Ghost snapshots and a separate rebuild trigger (#159)

Adapt public Ghost posts at build time to the existing publication inventory.
Keep local content as the default. Reject malformed, partial, empty-unless-approved
or canonical-conflicting snapshots; sanitize remote HTML before rendering. Leave
images on Ghost's HTTPS host and draft preview inside authenticated Ghost Admin.
Use explicit aliases for renamed posts. Do not import memberships or billing.

An optional separate Durable Object Worker validates Ghost's verified raw-body
HMAC format, deduplicates bounded recent bodies, coalesces events and dispatches a
serialized success-only build/deployment workflow. Configuration must explicitly
opt in to the remote source in both main deployment and rebuild paths. Build
failure preserves the running deployment; trigger dispatch success is not proof
of publishing. See GHOST.md for recovery and live acceptance boundaries.

Keep the main content deployment in its own job, sharing the content-production
environment and concurrency group with webhook rebuilds. SaaS migrations and
deployment stay outside this group because GitHub replaces an older pending job
when another arrives, even with cancel-in-progress disabled. A content trigger
must never displace a queued SaaS deployment. Exported projects gate both push
deployment jobs on their deployment opt-in variable.

## 2026-11-27 — One anonymous support widget with account reset (#160)

Add explicit none/Crisp/Chatwoot selection, keeping legacy Crisp website IDs as an
omitted-selector fallback. Validate public config before loading one provider.
Use provider runtime APIs for position/route visibility. Wait for settled auth and
reset the anonymous conversation on new documents and account changes, including
same-origin cross-tab signals. Keep hidden until reset completes; provider faults
must not affect navigation. No automatic account identity, email or name is shared.
Verified identity association and inbox channels/bots remain outside this release.

## 2026-11-27 — Real local provider acceptance (#167)

Retain the controlled provider suites and add a browser handoff journey plus a
real workerd trigger restart/alarm check to CI. The trigger previously declared
2026-11-27, but the locked runtime supports at most 2026-11-20; bundle-only checks
did not detect the startup failure. Use the supported date in both the template
and generated project configuration. No application relies on a newer flag.

Run real Ghost and Chatwoot in disposable local services when hosted accounts are
unavailable. Record exact versions, backend receipt and browser evidence. Keep
public TLS, hosted GitHub dispatch/deploy, actual PostHog storage and external
indexing separate from these results. Optional providers remain disabled in the
public deployment until their intended production configuration is accepted.

## 2026-11-27 — Native fetch receiver and public provider evidence (#169)

Call platform fetch through a closure when it is a controller dependency. Cloudflare
rejects a native fetch stored and invoked as an instance method with an illegal
receiver. The previously exercised missing-config alarm branch could not reveal
this. Preserve a receiver-sensitive unit regression and an actual workerd alarm
that redirects only the expected GitHub URL to a local HTTP receiver while retaining
native fetch invocation semantics.

Use isolated production-mode Ghost/MySQL and public TLS Chatwoot test services with
synthetic accounts. Keep short-lived test workflows and resource credentials out
of the final template. Public provider receipt does not establish the future
production origin's CSP, uptime, search indexing or AI citation outcomes.

## 2026-11-27 — Occurrence timestamps and real Cloud analytics acceptance (#169)

Record signup occurrence time before deferred identity delivery. Real Cloud
latency exposed activation preceding the old signup timestamp and breaking an
ordered funnel despite successful receipt. Preserve the timestamp through retries;
keep business responses independent of best-effort analytics. A deterministic
clock-advancing regression reproduces this ordering defect.

Provide explicit private-file opt-in for real Cloud browser acceptance, keeping
ordinary CI synthetic. Verify stored UUIDs, one person, consent cutoff and the
ordered provider funnel separately from HTTP response observations. Navigation
cancellation can occur after successful ingestion, and provider raw rows may
contain transient/retried duplicates; no exactly-once financial claim is made.

## 2026-11-28 — Content directory URLs follow the asset host (#172)

Use trailing slashes for content HTML pages, explicit Astro directory output and
Cloudflare `force-trailing-slash` asset handling. Keep file endpoints and SaaS
routes independent. Emit normalized discovery, canonical/JSON-LD and internal
links; aliases in both old shapes land directly on the final canonical page.
Reject output that requires an internal redirect or advertises a noncanonical
page. Preserve query strings through host redirects and verify fragments in the
browser. No mass withdrawal of legacy sample URLs: review product relevance and
prepare explicit redirects before consolidation. Technical checks do not establish
indexing, rankings or AI citation outcomes.

## 2026-11-28 — Parse and resolve runtime import boundaries in CI (#173)

Use the existing TypeScript compiler and the exact MIT Astro compiler version
already in the lockfile to inspect syntax, rather than matching import text with
regular expressions. Declare the Astro parser as a direct dev dependency so the
check does not rely on a transitive package layout. Resolve aliases, workspace
exports and relative paths before applying a small role matrix. Scan public
contracts and shared barrels as roots; reject computed/unresolved local imports.

Keep Node tooling and generated/test roots explicit, while forbidding runtime
imports into those exemptions. Allow only the three existing reviewed TanStack
server-function bridges. The guard is dependency policy, not a bundle/security
proof; preserve both builds and runtime/browser acceptance. Generated product CI
retains the same guard. Route composition/parity work remains separate.

## 2026-11-28 — Exact-host project Custom Domains (#179)

Use `sextant.785777.xyz` for the public template application and
`guides.sextant.785777.xyz` for the independent content hub. Keep complete project
identity rather than introducing an ambiguous abbreviation. Cloudflare Workers
Custom Domains manage exact-host DNS and TLS, including deeper subdomains, without
adding a reverse proxy or changing the root zone's other services.

Keep each application's canonical origin distinct and align content build inputs
with GitHub variables. Preserve workers.dev access for recovery while emitting
custom-domain canonicals; alias requests do not broaden authentication trust.
Provider activation and real search outcomes remain separate acceptance.

## 2026-11-28 — A shared publication model with distinct presentation layouts (#180)

Retain the Astro/TanStack runtime boundary and local/Ghost publication inventory.
Give home/list/read pages their own widths and structure instead of forcing all
pages through an article-width shell. Keep hub copy in public site configuration;
project creation rebrands it. Use system sans-serif typography, responsive native
navigation, authored illustrations and existing Tailwind styling.

Parse reviewed/sanitized HTML at build time with the existing MIT parse5 package
for unique stable heading anchors and reading outlines. Do not replace Ghost
sanitization. Allow safe local covers as well as HTTPS images, preserve alt text,
and use an article's cover consistently across visible and social metadata.

Derive an RSS summary feed from published guides, empty it in noindex mode and
validate its URL inventory before Pagefind. Filters use query state with one
canonical guide index; no automatic category pages or duplicate full articles.
Keep all existing content URLs. Editorial replacement of template topic examples
and external indexing/citation measurements remain separate responsibilities.

## 2026-11-28 — Separate deployed access evidence from GEO outcomes (#185)

Add a manual Node deployment diagnostic using bounded, DNS-pinned public HTTPS
requests and HTML/XML parsing. Keep live Internet checks outside deterministic
unit CI. Preserve robots purpose choices and label all UA probes synthetic;
verified provider access, indexing, citation and conversion remain separate
observations. Use parse5 (MIT) and saxes (ISC) directly in the tooling package.

Evaluate pinned BeatGEO as an optional local operator workbench. Its PostgreSQL,
browser extension, provider sessions and optional paid research are independent
of the Workers template. Use a fixed question ledger with failure denominators;
never infer improvement from crawler counts or install an unrequested schedule.

## 2026-11-28 — Remove the unused experimental SVG optimizer (#187)

Astro 7.4.12 dynamically imports SVGO only through its opt-in experimental
optimizer. Sextant does not enable that optimizer; ordinary imported SVG
components use Astro's ultrahtml path. Remove exactly `astro@7.4.12>svgo` using
pnpm's dependency-removal override and pin the direct Astro version so upgrades
require review. Do not alias a parser, fork it or downgrade SAX: newer upstream
versions include CDATA allocation and entity/depth corrections. The content
Worker URL suite builds and serves an imported SVG with nested style content,
viewBox and props to exercise the retained native path.

Enabling SVGO now requires a deliberate dependency and license review; it is not
an available template feature. This removes the inherited SAX path. A full workspace inventory found other
pre-existing licenses outside the default policy. The owner explicitly approved
exact package/version/license exceptions on November 28. Keep the default for
new dependencies, retain notices, and enforce the ledger in template and generated
project CI. This is not a blanket certification of every distribution artifact.

## 2026-11-28 — Consolidate short references with explicit URL preservation (#193)

Keep the ten topic overviews and Q&A indexes. The 80 legacy standalone answers
are short references, so preserve each answer at its stable Q&A anchor and add
an explicit historical URL registry. Both old slash forms redirect permanently
to that canonical page and anchor. Validate missing/colliding entries and actual
built anchors, preserve queries at the asset host and test browser fragments.
Discovery and search contain current pages only; no page-count acquisition claim.

Use primary-source links and dated topic reviews; publish the database adoption
workflow as a distinct guide with reproducible local steps and explicit hosted
and cross-engine migration limits. This is an editorial and URL change, not
evidence of search indexing or AI citation.

## 2026-11-28 — Distinguish template adoption from demo conversion (#201)

Keep the existing full-template versus product-homepage decision and reuse it for
public navigation, pricing context and About copy. Template actions lead to
creation documentation and the configured source repository. Demo accounts and
billing remain available with explicit labels; product-mode signup and pricing
remain product actions. Replace placeholder testimonials with verifiable selection
facts and publish one sourced fit/limitations guide through the existing inventory.

Run optional external GEO tools in a separate operator environment, pinned to a
reviewed revision. Their lexical/structural outputs guide manual review; they are
not runtime dependencies, CI score targets or evidence of AI recommendations.
Preserve the existing external-discovery baseline and its independent acceptance.

## 2026-11-28 — Keep discovery tools external and prepare ownership after build (#203)

Use external Bing/Ahrefs reports and a pinned local SiteOne binary for operator
work. Keep template dependencies unchanged. Generate optional IndexNow proof
files after successful builds from per-deployment GitHub secrets; do not commit
keys or add them to public configuration/browser code. The manual preparation
command is network-free and removes only its own matching old proof files.
Main and Ghost deployments both prepare the content proof. Notifications remain
reviewed, bounded operator actions with separate receipt/index/citation evidence;
no recurring task or automatic bulk submission is introduced.

## 2026-11-29 — Template intent and local adoption evidence (#214)

Extend the existing consent-controlled Capture API contract with authored source/setup
click events and a bare site origin for environment separation. Preserve ordinary,
modified and middle-click navigation; retain the existing consent and identity boundary.
Full-template presentation owns these markers; product signups are not template adoption.

Creation and deployment occur outside browser analytics. Expose a local, sanitized
report from the existing resumable creator state and a receipt saved only after both
setup URL checks succeed. No network submission, persistent adoption identifier in the
report or browser-to-project join is introduced. Missing evidence means unrecorded,
not failed or zero usage; locally editable reports cannot prove a unique adopter count.

## 2026-12-01 — Scope public AI retrieval in each application's robots policy (#243)

The Cloudflare zone's Agents policy is Block on pages with ads with Bot Preference
Sync enabled. Its managed prelude disallows user-requested retrieval even where
HTTP requests succeed. Keep this zone policy and the sibling training protection
unchanged. Use an explicit optional `seo.allowAiRetrieval` site setting for the
three requested retrieval agents in both applications; retain every SaaS private
path in the named group and emit no exceptions in noindex mode. Other adopters
can omit or disable the setting. Matching managed and origin groups combine under
RFC 9309, with the longer private paths taking precedence and Allow winning equal
root paths. Live synthetic probes remain distinct from real provider outcomes.

## 2026-12-01 — Dedicated Cloudflare monitor after scheduler gaps (#217)

The owner selected a separate Cloudflare Worker after observing multi-hour GitHub
schedule gaps. Use one SQLite Durable Object alarm at a 15-minute target, without
consuming another account Cron slot. Persist the next alarm before probing and
claim each time slot durably to avoid duplicate counts after a retry. Retain the
existing read-only synthetic probes, opt-in bounded alerts and a 96-entry safe
history. This replaces the primary GitHub schedule only after activation; manual
Actions remain available. This monitor detects application/dependency failures
but shares Cloudflare's failure domain and cannot independently detect a platform
outage. Alarms are not an exact-time SLA. No paid plan upgrade is required.

## 2026-12-02 — Host-scoped agent search pilot (#256)

The parent Cloudflare zone serves other hosts. Use a website-source AI Search instance limited to the public guides hostname and paths. A small Worker owns only the search route. The static editorial app publishes discovery metadata on opt-in. Public retrieval checks the current guide inventory before returning matches.

## 2026-12-03 — Reposition storefront as MIT TanStarter alternative and archive historical ledgers (#263)

Move the 21 dated `*-ACCEPTANCE.md` reports and five historical review/sample files into `docs/archive/` so top-level `docs/` stays focused on onboarding, configuration, architecture, and operations. Reposition the root `README.md`, SaaS landing copy, and flagship guides explicitly around Sextant's core differentiators — an MIT-licensed Cloudflare Workers SaaS starter (TanStack Start + Hono, D1 or PostgreSQL via Hyperdrive) paired with an independent Astro SEO/GEO Worker — while keeping existing E2E contracts and factual comparison boundaries intact.

## 2026-12-09 — Close remaining TanStarter benchmark gaps: SSE streaming chat, Creem MoR, promotion codes, and multi-locale i18n

- **SSE streaming multi-turn chat (`POST /api/ai/chat/stream`):** Uses the existing `generation_task` reservation and settlement database triggers (`tasks.reserve` -> in-process `tasks.claim` -> SSE token stream -> `tasks.settle`) so real-time multi-turn conversations maintain the exact 1-credit hold, idempotent replay, 24-hour budget enforcement, and automatic refund-on-failure guarantees as queued background tasks.
- **Pluggable Creem MoR & Stripe promotion/invoice flags:** Added `creemProvider` (`PAYMENT_PROVIDER=creem`, `/api/webhooks/creem` with constant-time HMAC-SHA256 verification and `refund.created` reconciliation) alongside `STRIPE_ALLOW_PROMOTION_CODES` and one-time `STRIPE_INVOICE_CREATION` flags on `stripeProvider`.
- **Latin multi-locale `i18n` (`en`, `es`, `fr`) & localized blog suffixes:** Enabled cookie-persisted locale switching (`sextant_locale`, `<LocaleSwitcher />`) and `<slug>.<locale>.md` blog overrides while keeping `"en"` as the strict default when no cookie is present so canonical SEO metadata, English-only repository hygiene (`AGENTS.md`), and deterministic browser suites remain intact.

## 2026-12-22 — Adopt Paykeel unified WebCrypto payment SDK for Creem MoR, Alipay V3, and WeChat Pay V3

- **Unified edge-native payment adapters (`paykeel`):** Replaced hand-rolled Creem HTTP/HMAC plumbing in `apps/saas/src/server/payments/creem.ts` with `paykeel/creem` (gaining comma-separated zero-downtime webhook secret rotation) and added `alipayProvider` (`paykeel/alipay`) and `wechatProvider` (`paykeel/wechat`) for direct CNY one-time credit-pack checkouts (`currency: "cny"`).
- **Capability-gated catalog & protocol-native webhook ACKs:** Recurring subscription cards and `/api/billing-portal` automatically disable when `PAYMENT_PROVIDER` is `"alipay"` or `"wechat"` (`subscription: false`, `customerPortal: false`). `/api/webhooks/alipay` and `/api/webhooks/wechat` verify raw wire bytes before parsing/decryption, deduplicate via `billing.eventSeen`, promote `*_pending_<userId>` customer placeholders atomically on first settlement, and return gateway-required plain-text `"success"` / JSON `{ "code": "SUCCESS", "message": "OK" }` acknowledgements.

## 2026-12-23 — Reconcile approved promotions per settlement (#281)

Keep the original order terms immutable. Accept a reduced positive payment only
when the canonical Stripe item, promotion and totals explain the full difference.
Use the original checkout's promotion permission and the invoice's expanded
discounts so later configuration changes cannot break renewals or delivery
retries. Calculate refunds from the individual settlement and preserve the
original credit grant. Other providers retain the exact amount requirement.

## 2026-12-23 — Shared operator reports and read-only machine access (#282)

Use one capability-filtered report registry and per-report field schemas for the
browser, CLI and stateless MCP endpoint. Both data adapters bind the same SQL
projections. Retain the admin token and add restrictive profile tokens for human
readers. Account changes, recovery and key administration require the full role.
Agent keys have a separate digest, expiry and revocation record. The orders
projection includes credit detail only with ledger access. Audit events exclude
filters, results and secrets. The MCP tool callback rechecks authority and owns
its database context so streaming responses can finish after the handler returns.

## 2026-12-23 — Credit grant lots, FIFO expiry, and bounded redemption codes (#283)

Track credit grants as individual lots with optional `expires_at` while keeping
the entitlement balance/debt summary and immutable ledger as the canonical
accounting view. Debits allocate FIFO by earliest `expires_at`, then
`created_at`, then `id`, leaving perpetual lots last; expired lots materialize
before reads/debits and AI task release never resurrects expired lots. Refund
reversals claw back payment-origin lots first and record `credit_debt` when
spent. Bounded redemption codes store only normalized SHA-256 digests, require
human browser sessions and UUID idempotency keys on user redemption, restrict
admin create/list/revoke endpoints to full human admin sessions under the
`credits` capability gate, and exclude raw codes and hashes from logs, receipts,
and read-only operator tools.

## 2026-12-24 — Unified admin control plane, L3 approvals, and RLS parity gate (#287)

Extend both database backends to 31 tables (`0016_admin-control-plane.sql` on D1
and `0013_admin-control-plane.sql` on PostgreSQL) with `admin_idempotency`,
`admin_approval`, `app_setting`, expanded `admin_audit_log` diff/reason columns,
`admin_api_key.last_used_at`, nullable `api_key.scopes`, and 12 operational/KPI
indexes. Harden `pnpm check:schema` to verify that every PostgreSQL `pgTable`
chains `.enableRLS()`.

Route admin mutations through one shared operation registry and execution engine
supporting scoped `sk_admin_*` keys, `dryRun` previews, `Idempotency-Key`
payload-hash collision detection (`409`), and a `redactForCache` hook so
one-time secrets such as newly minted redemption codes never persist into
idempotency caches or audit logs. High-risk agent writes (`credits.adjust`,
`users.ban`/`unban`/`revoke-sessions`, high-risk `app_setting` updates, and
large redemption code mints) queue `admin_approval` rows deduplicated by
`Idempotency-Key`. Role changes (`users.set-role`), admin key management, and
approval decisions remain strictly `HUMAN_ONLY` behind live human admin browser
sessions and exact `Origin` checks.

Use a channel-aware separation-of-duties constraint on `admin_approval`
(`reviewer_id IS NULL OR requester_channel IN ('api','mcp') OR reviewer_id <> requester_id`)
so a solo founder can approve L3 requests initiated by their own agent key in a
human browser session without deadlocking, while preserving four-eyes review for
human-initiated approvals and retaining `admin.act()`'s live-session and
self-protection guards. Single-lease atomic claiming prevents duplicate L3
execution.

Compute Overview KPIs in one D1 `batch` or parallel PostgreSQL queries with
direct `Date` bounds on `timestamptz` columns, explicitly separating Contracted
List MRR from cash receipts by currency and counting AI `reserve`/`release` net
consumption alongside direct `consume` entries. Apply per-key rate limiting to
`sk_admin_*` credentials so machine traffic cannot bypass admin ceilings.

## 2026-12-24 — Scoped User API, Zod v4 native OpenAPI 3.1.0, and self-hosted `/docs/api` (#289)

Expand `Authorization: Bearer sk_live_*` support across programmatic user
workloads (files, AI tasks and SSE chat, entitlement, orders, credit ledger,
lots, redemptions, usage, notifications, and per-user KV cache) while enforcing
optional least-privilege scopes (`read`, `ai`, `files`, `credits`) stored on
`api_key.scopes` (`null` preserves legacy full user-API access). Session-only
boundaries remain strictly enforced on `/api/auth/*`, `/api/keys*`,
`/api/account/*`, `/api/checkout`, `/api/billing-portal`, `/api/credits/redeem`,
and `/api/admin/*`.

Generate live OpenAPI 3.1.0 specifications directly from Zod v4's built-in
`z.toJSONSchema()` (`GET /api/openapi.json` filtered by enabled capabilities and
`GET /api/admin/openapi.json` filtered by caller role/scopes without exposing
`HUMAN_ONLY` routes to machine keys), guarded by `api-parity.test.ts` so every
`API_ROUTES` entry stays documented. Build a zero-CDN, self-hosted interactive
API explorer at `/docs/api` (avoiding third-party CDN bundles such as Scalar),
add capability-aware `GET /agent.md` for agent discovery, and publish `START.md`
for rapid engineer and coding-agent onboarding.

## 2026-12-24 — Commander-based Admin CLI and dual-plane Remote MCP (#291)

Upgrade `packages/admin-cli` (`sextant-admin`) on `commander@15.1.0` (single MIT
dependency with zero transitive dependencies) paired with a native aligned table
renderer rather than adopting heavy CLI frameworks, keeping install footprints
small while adding structured command trees, local profiles
(`~/.config/sextant/admin.json`), auto-JSON output on non-TTY pipes, and
semantic exit codes (`0`–`5`, including `4` for L3 `pending_approval`).

Extract a framework-independent `runAdminMutation()` helper so REST route
handlers and Streamable HTTP MCP tool callbacks execute identical risk-tiering,
`Idempotency-Key` enforcement, redacted response caching, and L3 approval
queuing without coupling to Hono `Context` lifetimes during SSE responses.

Expose `GET /api/admin/schema` alongside read-only Admin MCP resources
(`sextant://admin/capabilities`, `sextant://admin/schema`, and
`sextant://admin/overview`) so coding agents can discover enabled modules,
authorized scopes, and live KPI snapshots without guesswork.

Decouple Product User Remote MCP (`POST /api/mcp`, authenticated with
`Authorization: Bearer sk_live_*`, gated by `capabilities.apiKeys`, and filtered
by `capabilities ∩ api_key.scopes`) from Admin Remote MCP (`POST /api/admin/mcp`,
`sk_admin_*`), preserving strict separation from session-only user routes and
`HUMAN_ONLY` administrative governance actions.

## 2026-12-24 — Modular `/admin/*` Console UI, locked MIT UI primitives, and zero-dependency SVG charts (#293)

Refactor `apps/saas/src/routes/admin.tsx` into a nested TanStack Router layout
with capability- and role-gated child routes across Overview (`/admin`), People
(`/admin/users`), Billing (`/admin/billing/{orders,subscriptions,revenue,alerts}`),
Credits (`/admin/credits/{ledger,usage}`), Operations
(`/admin/operations/{tasks,storage,newsletter,jobs,waitlist,user-keys}`), and
Governance (`/admin/security/{audit,keys}`), preserving legacy
`/admin?view=...&q=...` deep-link redirection.

Adopt headless UI primitives locked to verified MIT releases
(`@tanstack/react-table@^8.21.3`, `cmdk@1.1.1`, `sonner`, and Radix UI
primitives) styled strictly to Sextant's `DESIGN.md` tokens (Alabaster Ceramic /
Pure Obsidian Glass, Maritime Brass accents, non-inverting `#09090b`/`#050506`
rail with WCAG AA >= 4.5:1 contrast, Editorial Serif headers, and `#0c0c0e`
Web/CLI/MCP `TriModeCodeWell` blocks). Implement overview telemetry charts as
zero-dependency custom React SVG primitives (`AreaSparkline`,
`GroupedBarChart`, `HorizontalSegmentedBar`) instead of heavy or license-gated
charting libraries (`recharts`, `@unovis/*`, `@visx/*`). Mount `sonner`'s
`<Toaster />` exclusively inside `AdminShell` so public and `/dashboard` routes
keep their strict live-region contracts.

## 2026-12-24 — Governance UI, L3 approvals, audit diff inspection, dynamic settings, and user credit lots UI (#295)

Complete the `/admin/*` governance console and member-facing credit surfaces on
top of the unified admin control plane:

- **Human-in-the-loop L3 approval queue (`/admin/security/approvals`)**:
  Surface pending, executed, rejected, failed, and expired `admin_approval`
  records with status filtering, read-only payload inspection, and mandatory
  review context. Approve and reject actions stay strictly `HUMAN_ONLY` behind
  live full-admin browser sessions, preserving single-lease execution and
  channel-aware separation of duties.
- **Audit diff inspection (`/admin/security/audit`)**: Extend the audit record
  detail sheet with a non-inverting `#0c0c0e` side-by-side `Before state` /
  `After state` JSON diff well alongside actor, key, channel, request,
  idempotency, approval, and reason metadata.
- **Grouped scoped Admin Keys (`/admin/security/keys`)**: Replace inline key
  forms and native browser dialogs with a structured creation dialog grouping
  read, L1/L2 safe write, and L3 approval-queued scopes, explicit risk callouts
  for PII (`pii:read`) and audit (`audit:read`) scopes, a one-time `sk_admin_*`
  secret reveal banner, and a Radix `AlertDialog` revocation gate.
- **Allowlisted dynamic settings (`/admin/settings`)**: Manage typed, non-secret
  business settings (`announcement_banner`, `maintenance_mode`,
  `registration_open`, and welcome-credit controls) with optimistic version
  locking (`version`), required change reasons, and read-only visibility into
  deployment capabilities.
- **Redemption campaign administration and FIFO credit lots UI**: Pair
  `/admin/credits/redemptions` (minting `SXT-*` codes with one-time reveal and
  Radix `AlertDialog` revocation while excluding raw codes from table listings)
  with member-facing `CreditLotsCard` (FIFO expiration order across `/dashboard`
  and `/settings?tab=usage`) and `RedeemCodeCard` (UUID idempotency keys,
  generic failure alerts, and recent campaign receipts).
