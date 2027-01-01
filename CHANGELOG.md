# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Concurrent payment channels and QR checkout (#327)**: Configure multiple providers with `PAYMENT_PROVIDERS`, select a provider per checkout, publish provider-specific product availability and CNY prices, and show Alipay/WeChat QR checkout with order settlement polling.

## [0.3.0] - 2026-12-26

### Added

- **Multi-provider payments via Paykeel**: Integrated the `@paykeel/*` WebCrypto SDK for Creem MoR, Alipay OpenAPI V3, and WeChat Pay API V3 credit packs alongside Stripe, with capability-gated catalogs and protocol-native webhook acknowledgements (#280, #313).
- **FIFO credit lots & bounded redemption codes**: Added atomic expiring credit grant lots with FIFO allocation, expiry materialization, refund clawback, and bounded `SXT-*` redemption codes stored only as SHA-256 digests (#283).
- **Dual-database Admin Control Plane**: Extended D1 and PostgreSQL schemas to 31 tables with a mandatory `.enableRLS()` parity gate, shared admin operation registry, L3 human-in-the-loop approvals with channel-aware separation of duties, idempotency cache with secret redaction, and per-key `sk_admin_*` rate limiting (#287).
- **Scoped User API & self-hosted OpenAPI 3.1.0**: Expanded `Authorization: Bearer sk_live_*` programmatic access with optional least-privilege scopes, generated live Zod v4 OpenAPI 3.1.0 specs (`/api/openapi.json`, `/api/admin/openapi.json`), and added a zero-CDN `/docs/api` explorer, capability-aware `/agent.md`, and `START.md` (#289).
- **Admin CLI & dual-plane Remote MCP**: Built the Commander-based `sextant-admin` CLI with local profiles, export helpers, and semantic exit codes, alongside decoupled Product (`/api/mcp`) and Admin (`/api/admin/mcp`) Streamable HTTP Remote MCP servers (#282, #291).
- **Modular `/admin/*` Governance Console & user credit UI**: Shipped nested `/admin/*` routes with zero-dependency SVG charts, a 4-tab `UserDetailSheet` (Actions, Credits, Orders, API Keys), `CreditAdjustDialog` with `TriModeCodeWell`, side-by-side audit diff drawer, grouped scoped admin key creation, allowlisted dynamic settings, redemption campaign management, and member-facing FIFO credit lots and redemption cards (#293, #295, #303).
- **Unified `pnpm dev` launcher & tailored downstream exports**: Added zero-dependency `scripts/dev.mjs` (`pnpm dev`) to run SaaS and Content dev servers concurrently with prefixed logs, generated brand-tailored `README.md` and `AGENTS.md` for exported projects (protected in `pnpm project:update`), excluded upstream `docs/assets/` from exports, and improved interactive `project:create` prompts (#318, #321).
- **Release parity validation & automated GitHub Release workflow**: Added `scripts/check-release.mjs` (`pnpm check:release`) and `.github/workflows/release.yml` for tag-based GitHub Releases and verified `create-sextant` npm provenance publishing (#320, #323).

### Changed

- **Agent-Native repositioning, productized storefront & `ofyao.com` demo migration**: Repositioned Sextant around Agent-Native Cloudflare SaaS Operations with an interactive Agent Ops workbench tab, migrated live demo domains from `785777.xyz` to `sextant.ofyao.com` / `guides.sextant.ofyao.com`, refreshed all four clean preview screenshots (`saas-preview.png`, `agent-ops-preview.png`, `content-preview.png`, `api-docs-preview.png`), reorganized `docs/README.md` into four audience tracks, unified `README.md`/`START.md`, aligned in-app `/docs` pages, and documented `vendor/paykeel/*.tgz` SHA-256 provenance (#308, #315, #317, #319, #322).
- **Type-aware ESLint, erasable TypeScript & parallel CI**: Enforced Google TS Style Guide rules via type-aware ESLint, erasable TypeScript syntax, unified package typechecks, native TypeScript `admin-cli`, and parallelized CI jobs with database-aware product workflows (#314, #316).
- **Verified Stripe promotion & refund reconciliation**: Kept original order terms immutable while reconciling verified Stripe discounts and calculating refunds per individual settlement (#281).
- **Codebase deduplication & documentation consolidation**: Deduplicated admin write handlers and D1/PostgreSQL control plane queries, and consolidated top-level `docs/` guides (#299).
- **Content & CI alignment**: Aligned `apps/content` guides, reference topics, and `packages/site-config` metadata with current capabilities, and trimmed redundant CI steps (#301).

### Fixed

- **Payments, CLI, security & OpenAPI edge cases**: Fixed WeChat H5 client IP forwarding, incremental partial refund accumulation for WeChat/Creem, `sextant-admin` `--profile` precedence, missing `Origin` checks on admin cleanup/retry routes, legacy `/admin?view=*` redirects, and OpenAPI parity drift (#297).
- **Project creator & deploy CLI**: Sanitized exported `guides-search` and `monitor` configs in `deploy-cli` and added Alipay, WeChat Pay, and PostHog configuration support (#301).
- **PostgreSQL teardown stability**: Added PostgreSQL connection pool teardown guards in tests and scripts (#303).

### Removed

- **Unused dependencies, vendored tarballs & dead UI components**: Trimmed unused vendored Paykeel tarballs and pruned unused workspace dependencies and dead UI components during codebase cleanup (#299, #313).

## [0.2.0] - 2026-12-17

### Added

- **SSE streaming chat, Creem MoR & multi-locale i18n**: Added real-time multi-turn SSE streaming chat (`POST /api/ai/chat/stream`) backed by atomic credit reservations, pluggable Creem MoR checkout/webhooks, Stripe promotion and invoice flags, and cookie-persisted Latin multi-locale i18n (`en`, `es`, `fr`) with `<slug>.<locale>.md` localized blog overrides (#267–#274).

### Changed

- **Documentation, preview assets & project creator**: Synchronized the Round 8 audit baseline, refreshed `README.md` preview screenshots and documentation, and released `create-sextant` `0.2.0` pinned to `v0.2.0` (#276, #278).

## [0.1.0] - 2026-12-03

### Added

- **Initial open-source Cloudflare SaaS starter**: Shipped the MIT-licensed monorepo pairing `apps/saas` (TanStack Start + Hono, Better Auth, Stripe subscriptions and integer credit ledger, D1 and PostgreSQL via Hyperdrive, private R2 storage with atomic quotas, durable Queues, and Workers AI) with an independent `apps/content` Astro SEO/GEO Worker (guides, Pagefind search, RSS, sitemap, and `llms.txt`).
- **Project creator & optional growth stack**: Published `create-sextant` (`pnpm create sextant`) with presets (`free-tool`, `subscription-saas`, `ai-credit`), deployment/update CLI workflows, optional consent-gated PostHog, Ghost CMS import, Chatwoot/Crisp chat, and archived historical acceptance ledgers (#238, #263).

[Unreleased]: https://github.com/AllureCurtain/sextant/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/AllureCurtain/sextant/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/AllureCurtain/sextant/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/AllureCurtain/sextant/releases/tag/v0.1.0
