# Architecture and boundaries

Sextant is a TypeScript monorepo with two independently deployed Cloudflare
Workers. The SaaS Worker is a modular application with one HTTP entry point;
the public content Worker is a separate publication surface. Both surfaces share
one unified design-system specification in [`DESIGN.md`](../DESIGN.md) (`Alabaster
Ceramic` light mode + `Pure Obsidian Glass` dark mode with `Maritime Brass`
instrumentation accents) without sharing runtime code or databases.

## Runtime responsibilities

| Component                  | Owns                                                                                                          | Does not own                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `apps/content`             | Astro pages, local or Ghost publication inventory, content metadata, sitemap/robots/llms, Pagefind            | Authentication, billing, user database, support inbox |
| `apps/saas`                | TanStack Start pages, Hono API, Better Auth, billing/credits, files, account/admin workflows, background work | Astro publication pipeline                            |
| `packages/content-trigger` | Optional signed Ghost webhook intake, durable deduplication and rebuild dispatch                              | Public page rendering, Ghost hosting or admin         |

The content site's newsletter form calls the SaaS public newsletter API over
HTTP. Product calls to action link to a configured SaaS origin. Optional PostHog
handoff uses a short-lived signed token with explicit consent. These are explicit
cross-origin interfaces, not shared database access or application source imports.
See [PostHog](POSTHOG.md) for its identity boundary.

## SaaS request and data flow

```mermaid
flowchart TD
  Request[HTTP request] --> Entry["src/server-entry.ts"]
  Entry -->|/api/*| Hono["server/app.ts · Hono + server/routes/*"]
  Entry -->|Public sitemap and robots| Discovery["lib/public-seo.ts"]
  Entry -->|Other page routes| Start["TanStack Start SSR + React"]
  Hono --> Contract["server/api.ts · Zod and API_ROUTES"]
  Hono --> Auth["Better Auth and server authorization"]
  Hono --> Business["Billing, files, generations, account services"]
  Business --> Store["server/data/contracts.ts · AppStore"]
  Auth --> AuthDB["server/data/index.ts · auth adapter"]
  Store --> D1["data/d1 · Drizzle SQLite"]
  Store --> PG["data/postgres · Drizzle PostgreSQL"]
  AuthDB --> D1
  AuthDB --> PG
  Entry -->|Queue and scheduled events| Jobs["Job consumers and recovery"]
  Jobs --> Store
```

[`server-entry.ts`](../apps/saas/src/server-entry.ts) also dispatches queue batches
and scheduled maintenance. Scheduled cleanup and recovery can finish outstanding
work after new capability requests are disabled.

[`server/api.ts`](../apps/saas/src/server/api.ts) defines input/output schemas,
route names and API behavior. [`server/app.ts`](../apps/saas/src/server/app.ts)
installs shared request-ID/logging, scoped CORS, capability-gate and rate-limit
middleware in deterministic order, then delegates domain endpoints to focused
registrars under `apps/saas/src/server/routes/`:

- `routes/system.ts` — `/api/health`, `/api/ready`, `/api/config`, and KV cache demo (`/api/cache/:key`)
- `routes/auth-account.ts` — `/api/auth/*`, `/api/session`, `/api/account/delete`, `/api/account/avatar*`, `/api/analytics/*`, and `/api/notifications*`
- `routes/billing.ts` — `/api/entitlement`, `/api/products`, `/api/orders*`, `/api/credits/*`, `/api/checkout`, `/api/billing-portal`, and signed payment webhooks (`/api/webhooks/stripe`, `/api/webhooks/creem`, `/api/webhooks/alipay`, `/api/webhooks/wechat`)
- `routes/redemptions.ts` — `/api/credits/redeem`, `/api/credits/redemptions`, and `/api/admin/redemption-codes*`
- `routes/workspace.ts` — `/api/keys*`, `/api/usage`, `/api/files*`, `/api/ai/tasks*`, and legacy 410 `/api/ai/*` guards
- `routes/public-admin.ts` — `/api/waitlist`, `/api/newsletter/*`, account administration, L3 approvals, settings, and human recovery actions
- `routes/investigations.ts` — `/api/admin/overview`, `/api/admin/schema`, `/api/admin/reports*`, `/api/admin/keys*`, and Admin MCP (`/api/admin/mcp`)
- `routes/user-mcp.ts` — Product User MCP (`/api/mcp`, scoped to `sk_live_*` keys)
- `routes/openapi.ts` — live Zod v4 OpenAPI 3.1.0 specification (`/api/openapi.json`)
- `routes/custom.ts` — adopter-owned extension registrar for custom product endpoints

Shared session, admin-role, API-key verification, rate-limit reply and fire-and-forget
notification/analytics helpers live in [`server/http-context.ts`](../apps/saas/src/server/http-context.ts).
[`server/api-parity.test.ts`](../apps/saas/src/server/api-parity.test.ts) verifies
bidirectional 1-to-1 parity between `API_ROUTES` in `server/api.ts` and the
non-wildcard routes registered on the Hono `app`.

Better Auth owns `/api/auth/*`; the application blocks its generic admin interface
in favor of its own administration policy. Public sitemap/robots handling precedes
SSR.

Business modules depend on [`AppStore`](../apps/saas/src/server/data/contracts.ts).
[`getStore`](../apps/saas/src/server/data/index.ts) selects the D1 or PostgreSQL
implementation. Hosted PostgreSQL uses Hyperdrive; direct database URLs are
restricted to loopback development/test connections. Both backends have separate
schemas and migrations. Changing the provider selects another datastore; it does
not migrate existing accounts, balances or sessions.

Payments use integer minor units and an atomic credit ledger. Stripe signatures
are verified before settlement; event IDs and authoritative payment resources
support deduplication/reconciliation. File ownership and quotas, admin roles and
capabilities are checked on the server. Browser visibility is not authorization.
See [commerce](COMMERCE.md), [storage](STORAGE.md) and [capabilities](CAPABILITIES.md).

## Shared packages

| Package           | Responsibility                                                  | Boundary                                                               |
| ----------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `site-config`     | Brand, public navigation, SEO defaults and capability selection | Browser-visible; never store secrets here                              |
| `seo`             | Pure sitemap, llms, Article/FAQ/product JSON-LD helpers         | Receives public data; no auth or database imports                      |
| `analytics`       | Browser provider loading, consent and handoff                   | Separate from server business accounting                               |
| `email`           | Resend wrapper and escaped email templates                      | Used by SaaS delivery; private outbox/queues belong to SaaS            |
| `admin-cli`       | Commander-based `sextant-admin` CLI for reports, writes & MCP   | Node CLI tooling; communicates only via authenticated Worker HTTP APIs |
| `create-sextant`  | Standalone npm project creator (`npx create-sextant`)           | Node CLI tooling; not a runtime dependency                             |
| `deploy-cli`      | Create/setup/launch/update project commands                     | Node tooling, not a browser or Worker dependency                       |
| `deploy`          | Deployment verification helpers                                 | Tooling only                                                           |
| `content-trigger` | Optional independent Ghost webhook Worker                       | Separate secrets, state and deployment                                 |
| `guides-search`   | Optional hostname-scoped guide search Worker                    | Reads live public content manifest over HTTPS; no SaaS imports         |
| `monitor`         | Independent Cloudflare operational monitor Worker               | Probes SaaS over HTTPS via Durable Object alarms; no app imports       |

Edge-native multi-provider payments (Creem MoR, Alipay OpenAPI V3, and WeChat Pay API V3) are provided by the vendored WebCrypto SDK under `vendor/paykeel/` (consumed by `apps/saas` alongside the official Stripe SDK).

Each app has its own Wrangler configuration: content uses `wrangler.toml`, SaaS
uses `wrangler.jsonc`. Root pnpm scripts orchestrate the workspaces; they do not
make the two runtimes share state. Source packages are consumed directly, so a
shared change needs consumer builds. This is runtime separation, not a promise
that deleting a directory leaves every root command working.

## Content flow

Local publications or a sanitized Ghost snapshot produce one validated inventory.
Astro emits public pages and a manifest, validates links/metadata/sitemap
consistency, then builds Pagefind. Ghost import errors fail the build before
publication. The optional rebuild Worker dispatches a guarded GitHub workflow;
it never edits the SaaS database. See [SEO and GEO](SEO-GEO.md),
[publishing](CONTENT-PUBLISHING.md) and [Ghost](GHOST.md).

## Architectural guards and invariants

- **Boundary enforcement:** `pnpm check:boundaries` enforces the source import
  rules below in template and generated-product CI. Passing it does not certify
  authorization, secrets handling or the final browser bundle.
- **Modular HTTP composition:** `server/app.ts` composes global middleware and
  domain route registrars under `server/routes/*` while preserving identical
  middleware ordering (`*` request ID/headers -> scoped CORS -> `/api/health` and
  `/api/ready` -> `/api/*` capability & rate-limit guard -> domain handlers).
- **Automated contract parity:** `server/api-parity.test.ts` asserts that every
  entry in `API_ROUTES` is mounted on the Hono `app` with the exact HTTP method
  and path, and that no undocumented non-wildcard `/api/*` endpoint is mounted.
- **Design system contract:** [`DESIGN.md`](../DESIGN.md) defines canonical color,
  typography, surface, elevation and motion tokens across `apps/saas` and
  `apps/content`.

## Enforced import directions

Run `pnpm check:boundaries` before pushing. The check parses TypeScript/JavaScript
and Astro syntax, resolves TypeScript aliases and workspace exports, and follows
physical paths (including symlinks). It checks static imports, type imports,
re-exports, `require`, literal dynamic imports, relative source scripts and
literal import globs. Computed module names and unresolved local/workspace
imports fail instead of being silently skipped. Every runtime module is scanned,
so a public barrel cannot conceal a private import in another shared module.

| Source                                   | Allowed local destinations                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Content source                           | Its own source and public shared packages                                                              |
| Public `site-config`, `seo`, `analytics` | Public shared packages only                                                                            |
| `admin-cli`                              | Its own source only. The CLI discovers reports through the authenticated Worker API.                   |
| `email`                                  | Its own source and public shared packages                                                              |
| `content-trigger`                        | Its own source and public shared packages                                                              |
| SaaS browser/shared source               | Its own public source, public packages, `server/api.ts` and the three reviewed server-function bridges |
| `server/api.ts` public contract          | Public SaaS helpers/contracts and public packages; no private server or bridge imports                 |
| SaaS server and data source              | SaaS source, public packages and email; no content or deployment tooling                               |
| Reviewed bridges                         | SaaS source, public packages and email, with framework server-function splitting still required        |

The bridges are exactly `lib/auth-server.ts`, `lib/seo-server.ts` and
`lib/i18n-server.ts`. Adding a new bridge requires a policy change and review of
its `createServerFn` exports; naming a file `*-server.ts` does not exempt it.
Browser imports of private server modules are rejected even when type-only; use
the public API contract. Node/Cloudflare builtins and known private provider SDKs
are rejected in public code. Better Auth's React/client SDKs are permitted in SaaS
browser code. Drizzle/PostgreSQL drivers belong in `server/data` or `db`, and
business services cannot import database schemas directly.

Root scripts, app configuration/scripts and `deploy`/`deploy-cli` are Node tooling,
not runtime roots. Tests, declarations, generated files, build output and local
worktrees are not scanned as runtime roots. Runtime imports of tooling or tests
are still forbidden. The one generated runtime entry is SaaS `routeTree.gen.ts`,
whose routes are scanned independently and verified by normal builds. Astro root
public-asset/HTTP script URLs are deployment references, not source modules; their
contents remain subject to normal build/browser acceptance. Globs must be relative
literals and all positive matches must be allowed; exclusions do not excuse a
forbidden positive match.

The guard enforces repository dependency direction, not arbitrary JavaScript data
flow or third-party package internals. In particular, it does not prove the
framework stripped server-function code or that a configuration value is public.
Typechecking, both app builds, runtime/browser tests and secret review remain
required. Keep policy exceptions narrow and add violating fixtures when changing
an allowed direction.

## Working safely in this architecture

1. Define the API contract and acceptance criteria before adding a handler.
2. Keep private bindings in the typed server environment, not public config.
3. Add behavior through data contracts and implement it for both backends.
4. Use the existing queued-work and settlement patterns for retryable side effects.
5. Run the relevant checks in [contributing](../CONTRIBUTING.md); preserve the
   distinction between local fixtures and real provider acceptance.

[`docs/decisions.md`](decisions.md) records design changes. [`docs/archive/PLAN.md`](archive/PLAN.md)
is the original scaffold plan, not the current operating manual.

`packages/monitor` is an independently deployed operational Worker. Its imports
are restricted to its own source and `scripts/monitor-probe.mjs` /
`monitor-state.mjs`; it probes the SaaS app over authenticated HTTPS and cannot
import application auth, billing, content or browser code. The shared monitor
modules also serve the manual CLI. A Durable Object owns its alarm and safe state.

The optional guide-search Worker imports only its own modules. Its route serves searchable excerpts on the configured guide host and reads the live public content manifest over HTTPS.
