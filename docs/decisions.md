# Decisions

Append-only log of technical decisions. Read before overturning an existing choice.

> **Archive:** Pre-December 2026 decisions (`2026-11-14` through `2026-11-29`, 87 entries) are archived in [archive/decisions-2026-11.md](archive/decisions-2026-11.md).

## Active ADR index (December 2026+)

- 2026-12-01 — Scope public AI retrieval in each application's robots policy (#243)
- 2026-12-01 — Dedicated Cloudflare monitor after scheduler gaps (#217)
- 2026-12-02 — Host-scoped agent search pilot (#256)
- 2026-12-03 — Reposition storefront as MIT TanStarter alternative and archive historical ledgers (#263)
- 2026-12-09 — Close remaining TanStarter benchmark gaps: SSE streaming chat, Creem MoR, promotion codes, and multi-locale i18n
- 2026-12-22 — Adopt Paykeel unified WebCrypto payment SDK for Creem MoR, Alipay V3, and WeChat Pay V3
- 2026-12-23 — Reconcile approved promotions per settlement (#281)
- 2026-12-23 — Shared operator reports and read-only machine access (#282)
- 2026-12-23 — Credit grant lots, FIFO expiry, and bounded redemption codes (#283)
- 2026-12-24 — Unified admin control plane, L3 approvals, and RLS parity gate (#287)
- 2026-12-24 — Scoped User API, Zod v4 native OpenAPI 3.1.0, and self-hosted `/docs/api` (#289)
- 2026-12-24 — Commander-based Admin CLI and dual-plane Remote MCP (#291)
- 2026-12-24 — Modular `/admin/*` Console UI, locked MIT UI primitives, and zero-dependency SVG charts (#293)
- 2026-12-24 — Governance UI, L3 approvals, audit diff inspection, dynamic settings, and user credit lots UI (#295)
- 2026-12-26 — Enforce type-aware ESLint, erasable TypeScript, unified package typechecking, and native TS `admin-cli` (#312)
- 2026-12-31 — Publish the launcher template revision in npm metadata (#328)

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

## 2026-12-26 — Enforce type-aware ESLint, erasable TypeScript, unified package typechecking, and native TS `admin-cli` (#312)

- **Unified strict TypeScript baseline**: Add `erasableSyntaxOnly`,
  `noImplicitOverride`, and `noFallthroughCasesInSwitch` to
  `tsconfig.base.json`, extend it from `apps/saas` and all Worker packages,
  remove the unused `@/*` alias in `apps/saas`, add `tsconfig.json` +
  `typecheck` scripts to `site-config`, `seo`, `analytics`, `email`, and
  `admin-cli`, and migrate `packages/admin-cli` to Node 22 native `.ts`.
- **Type-aware ESLint (`projectService`)**: Enable `projectService: true` across
  `apps/*/src` and `packages/*/src` with `no-floating-promises`,
  `no-misused-promises`, `no-unnecessary-type-assertion`, `no-base-to-string`,
  `switch-exhaustiveness-check`, `unbound-method`, `eqeqeq` (`smart`), `no-var`,
  and `no-explicit-any` aligned with the Google TypeScript Style Guide.

## 2026-12-31 — Publish the launcher template revision in npm metadata (#328)

Keep the launcher version and immutable templateRevision in the same package manifest. The launcher reads this pin directly so registry metadata, release checks and generated manifests can be compared without executing a downloaded package. GitHub tags and manually approved npm publication remain separate steps.

## 2027-01-02 — Dual-Register Design System v2.0 (Brand vs Console) (#337)

- **Separate Brand and Console visual registers**: Keep Alabaster Ceramic (`#fafaf9`) + Smoked Charcoal (`#09090b`, replacing pure `#000000`) with `Instrument Serif` display accents and selective `.glass-surface` elevation for public marketing and Astro guide pages, while moving authenticated consoles (`/admin/*`, `/dashboard`, `/settings`, `/playground`) and `/docs/api` onto a compact, serif-free Console Register (`Plus Jakarta Sans` + `Sextant Mono` `tabular-nums`, `16px/12px/8px/6px` radii, `h-7/h-8/h-9` tool heights, no frosted-glass cards).
- **Canvas & Island console shell**: Replace the forced `#09090b` light-mode obsidian sidebar with a unified `ConsoleShell` (`#f4f4f2` light / `#0d0d10` dark canvas, borderless sidebar with solid charcoal active item, floating `#ffffff` / `#141418` content island) shared by both `AppShell` and `AdminShell`, with collapsible `Operations` navigation persisted in `localStorage` and live pending-approval counts.
- **Grouped settings & trustworthy governance**: Introduce `SettingsGroup` / `SettingsRow` / `SettingsDisclosure` / `SettingsCommitBar` (`max-w-3xl`) for `/admin/settings` and member `/settings`, add `--color-auto` / `--color-needs` governance salience tokens, move developer `TriModeCodeWell` blocks into an `AdminPageHeader` slide-over drawer, and adopt `keepPreviousData` + `<Delayed delayMs={150}>` to eliminate table pagination flicker and short-request loading flashes.
