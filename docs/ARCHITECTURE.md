# Architecture and boundaries

Sextant is a TypeScript monorepo with two independently deployed Cloudflare
Workers. The SaaS Worker is a modular application with one HTTP entry point;
the public content Worker is a separate publication surface. This guide describes
the implementation reviewed at `1ec6bb8` on November 27, 2026.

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
  Entry -->|/api/*| Hono["server/app.ts · Hono"]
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
route names and API behavior; [`server/app.ts`](../apps/saas/src/server/app.ts)
validates requests and checks sessions/roles before invoking services. Better Auth
owns `/api/auth/*`; the application blocks its generic admin interface in favor
of its own administration policy. Public sitemap/robots handling precedes SSR.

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

| Package           | Responsibility                                                  | Boundary                                                    |
| ----------------- | --------------------------------------------------------------- | ----------------------------------------------------------- |
| `site-config`     | Brand, public navigation, SEO defaults and capability selection | Browser-visible; never store secrets here                   |
| `seo`             | Pure sitemap, llms, Article/FAQ/product JSON-LD helpers         | Receives public data; no auth or database imports           |
| `analytics`       | Browser provider loading, consent and handoff                   | Separate from server business accounting                    |
| `email`           | Resend wrapper and escaped email templates                      | Used by SaaS delivery; private outbox/queues belong to SaaS |
| `deploy-cli`      | Create/setup/launch/update project commands                     | Node tooling, not a browser or Worker dependency            |
| `deploy`          | Deployment verification helpers                                 | Tooling only                                                |
| `content-trigger` | Optional independent webhook Worker                             | Separate secrets, state and deployment                      |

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

## Review findings and limits

The current layout follows the repository's intended two-app architecture. The
November 27 source review found no cross-app source imports and no direct Drizzle
imports in SaaS business modules outside the data layer. API contracts, provider
adapters, independent deployment configuration and both-database regression jobs
are present. These findings concern the reviewed source, not an external security
certification or a proof that every future change preserves the boundaries.

The review also identified maintainability work:

- **Boundary enforcement:** the no-cross-app rule is documented and currently
  respected, but ESLint/CI has no dedicated architectural import guard. A future
  change should enforce app/shared/server boundaries, including relative imports. Tracked in [#173](https://github.com/AllureCurtain/sextant/issues/173).
- **HTTP composition:** `server/app.ts` contains about 1,200 lines. Business and
  persistence logic already have separate modules; group route registration by
  domain when extending it, while preserving shared middleware ordering.
- **Contract drift:** the route table and Hono registrations are maintained
  separately. Tests exercise runtime behavior, but there is no exhaustive
  generated route-to-contract parity check.
- **Documentation drift:** the previous root/app READMEs and content AGENTS file
  did not describe the current architecture. This documentation pass updates
  those entry points; dated decisions/acceptance notes remain historical records.

No framework migration or broad service split is needed for this repository
presentation task. Treat import guards and route modularization as separate,
issue-driven engineering changes with focused regression checks.

## Working safely in this architecture

1. Define the API contract and acceptance criteria before adding a handler.
2. Keep private bindings in the typed server environment, not public config.
3. Add behavior through data contracts and implement it for both backends.
4. Use the existing queued-work and settlement patterns for retryable side effects.
5. Run the relevant checks in [contributing](../CONTRIBUTING.md); preserve the
   distinction between local fixtures and real provider acceptance.

[`docs/decisions.md`](decisions.md) records design changes. [`docs/PLAN.md`](PLAN.md)
is the original scaffold plan, not the current operating manual.
