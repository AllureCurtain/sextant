# Start Building with Sextant

A concise onboarding handbook for engineers and coding agents adopting Sextant on Cloudflare Workers.

## 1. Quickstart & Project Creation

Requirements: **Node 22.23.4+**, **Git**, and `corepack enable` (activates the pinned `pnpm@12.16.1` automatically; alternatively install with `npm i -g pnpm@12.16.1`). Local development requires no cloud account.

```bash
pnpm create sextant my-saas --yes
cd my-saas
pnpm dev
```

`pnpm dev` starts both Workers together — the SaaS app at `http://localhost:3000` (TanStack Start + Hono API) and the Astro guidebook at `http://localhost:4321`. You can also run `pnpm dev:saas` and `pnpm dev:content` independently in separate terminals.

Choose a focused preset when scaffolding (`--preset free-tool`, `--preset subscription-saas`, or `--preset ai-credit`). See [`docs/PROJECT-CREATION.md`](docs/PROJECT-CREATION.md) for `--brand`, `--payment`, `--dry-run`, and `--resume`.

> **From a local template checkout:** If you already cloned `https://github.com/AllureCurtain/sextant.git` locally, run `pnpm install --frozen-lockfile` and `pnpm project:create --target ../northstar --name northstar --brand "Northstar" --preset subscription-saas --git --yes` to scaffold an independent downstream repository without template credentials or git history.

Key project lifecycle commands:

- `pnpm project:create` — Scaffolds a clean downstream repository without template credentials or git history.
- `pnpm project:update` — Pulls upstream template improvements while preserving your product files.
- `pnpm project:launch` — Prepares reviewed Cloudflare origins, bindings, and GitHub deployment configuration.

For a first product preview, open the generated `GETTING-STARTED.md`. Follow the homepage route to `ProductHome`, connect a real task and verify the result in desktop and mobile browsers. The default `full` preset starts in showcase mode. Choose a focused preset to start in product mode.

### 3-Minute Local Verification Tour

After starting `pnpm dev` (or `pnpm dev:saas` and `pnpm dev:content`), verify your local stack with zero cloud credentials:

1. **Sign up locally** at `http://localhost:3000/signup` and confirm `/dashboard` loads your account, starter FIFO credits, and streaming AI playground.
2. **Open the live API explorer** at `http://localhost:3000/docs/api` to test Zod-generated OpenAPI 3.1.0 schemas and Try-It requests.
3. **Inspect agent discovery** at `http://localhost:3000/agent.md` to confirm capability-filtered routes and MCP endpoints.
4. **Explore the control-plane CLI** with `pnpm admin --help` (and after promoting your local account to `admin` and minting an `sk_admin_*` key in `/admin/security/keys`, run `SEXTANT_ADMIN_URL=http://localhost:3000 SEXTANT_ADMIN_KEY=sk_admin_... pnpm admin schema`).

## 2. Capability Trimming Matrix

Sextant exposes **7 explicit boolean switches** in `packages/site-config/src/capabilities.ts` (validated by `packages/site-config/src/capability-schema.ts`). Core authentication and durable transactional mail remain enabled across all presets.

| Capability   | Preset: `full` | Preset: `ai-credit` | Preset: `subscription-saas` | Preset: `free-tool` | Routes & Modules Disabled When `false`                                                                                              |
| :----------- | :------------: | :-----------------: | :-------------------------: | :-----------------: | :---------------------------------------------------------------------------------------------------------------------------------- |
| `billing`    |     `true`     |       `true`        |           `true`            |       `false`       | `/pricing`, `/api/checkout`, `/api/billing-portal`, `/api/products`, `/api/orders`, `/api/webhooks/*`, `/api/admin/payment-alerts*` |
| `credits`    |     `true`     |       `true`        |           `false`           |       `false`       | `/api/credits/*`, `/api/usage`, `/api/admin/redemption-codes*`, `/api/admin/credits/*`                                              |
| `apiKeys`    |     `true`     |       `true`        |           `true`            |       `true`        | `/api/keys*` (user `sk_live_*` key management & Bearer auth)                                                                        |
| `files`      |     `true`     |       `true`        |           `true`            |       `false`       | `/api/files*`, `/api/account/avatar*`, `/api/admin/storage/*`                                                                       |
| `ai`         |     `true`     |       `true`        |           `false`           |       `false`       | `/playground`, `/api/ai/*` (requires `credits: true` and `files: true`)                                                             |
| `cache`      |     `true`     |       `true`        |           `false`           |       `false`       | `/api/cache/*`                                                                                                                      |
| `newsletter` |     `true`     |       `true`        |           `false`           |       `false`       | `/api/newsletter/*`, `/api/admin/newsletter*`                                                                                       |

Disabled APIs return `404` automatically at the Hono capability middleware (`apps/saas/src/server/app.ts`), and disabled public pages return `404` and drop out of `/sitemap.xml`, `/llms.txt`, `/api/openapi.json`, and `/agent.md`.

## 3. Safe Directory Removal & Customization Checklist

`apps/saas` and `apps/content` are strictly decoupled Workers:

- **SaaS-only deployment**: You can leave `apps/content` undeployed or remove it entirely without affecting `apps/saas` builds, tests, or Cloudflare bindings.
- **Content-only deployment**: `apps/content` deploys standalone to Cloudflare Workers as a static Astro site; newsletter capture simply posts to your configured `PUBLIC_SAAS_ORIGIN` or can be toggled off.
- **Files you own and customize first** (preserved during `pnpm project:update`):
  - `packages/site-config/src/site.ts` — Brand name, tagline, contact links, navigation, SEO defaults.
  - `packages/site-config/src/capabilities.ts` — Active capability switches.
  - `apps/saas/src/config/commerce.ts` (alongside `apps/saas/src/config/products.ts` and `apps/saas/src/config/entitlements.ts`) — Canonical commerce config, plans, credit packs, and per-plan quotas.
  - `apps/saas/src/server/routes/custom.ts` — Your product-specific backend routes.
  - `apps/saas/src/components/product-home.tsx` — Downstream landing page when `isTemplateSite` is `false`.
  - `apps/saas/public/`, `apps/content/src/data/publications.ts`, & `apps/content/src/data/keywords.ts` — Brand assets, legal notices (`/privacy`, `/terms`, `/cookies`), and published guides.

## 4. Programmatic User APIs, OpenAPI 3.1.0 & `/agent.md`

Sextant generates a live **OpenAPI 3.1.0** contract directly from its Zod v4 schemas:

- **Product OpenAPI spec**: `GET /api/openapi.json` (capability-filtered, zero external dependencies).
- **Interactive Explorer**: `GET /docs/api` (self-hosted, zero CDN calls, includes schema viewer, `cURL`/`TypeScript`/`CLI`/`MCP` code wells, and an in-memory Try-It runner).
- **Product User Remote MCP**: `POST /api/mcp` (Streamable HTTP authenticated with `Authorization: Bearer sk_live_*`, dynamically filtered by `capabilities` and `api_key.scopes`).
- **Agent discovery entrypoint**: `GET /agent.md` (machine-readable Markdown listing canonical origin, OpenAPI URLs, auth conventions, enabled modules, and MCP endpoints).

Generate a fully typed TypeScript client in one command:

```bash
npx openapi-typescript http://localhost:3000/api/openapi.json -o api.d.ts
```

Call programmatic endpoints using `openapi-fetch` (or standard `fetch`) with a user API key:

```ts
import createClient from "openapi-fetch";
import type { paths } from "./api";

const client = createClient<paths>({
  baseUrl: process.env.SEXTANT_URL,
  headers: { Authorization: `Bearer ${process.env.SEXTANT_API_KEY}` }, // sk_live_*
});

const { data } = await client.GET("/api/entitlement");
```

User API keys (`sk_live_*`) support least-privilege scopes (`read`, `ai`, `files`, `credits`) and can be minted and revoked in `/settings`.

## 5. Admin Control Plane, `sextant-admin` CLI & `/api/admin/mcp`

Operators and authorized automation agents access the Admin Control Plane via scoped `sk_admin_*` keys (minted only from a human full-admin browser session at `/admin`):

| Risk Tier              | Examples                                                                                                             | Agent (`sk_admin_*`) Behavior                                                                                           | Human Full Admin Session                                     |
| :--------------------- | :------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------- |
| **Read**               | `overview`, `reports/*`, `users:read`, `settings:read`, `approvals:read`                                             | Executes directly if key holds the required scope (`pii:read` required for `projection=full` or unredacted user emails) | Executes directly                                            |
| **L1 / L2 Safe Write** | `ops:retry`, `notifications:write`, low-risk `settings:write`, bounded `redemptions:write`                           | Requires `Idempotency-Key`; executes directly (supports `dryRun: true`)                                                 | Executes directly                                            |
| **L3 High-Risk Write** | `credits.adjust`, `users.ban` / `unban` / `revoke-sessions`, high-risk `settings.update`, large `redemptions.create` | Requires `Idempotency-Key`; queues a `202 pending_approval` record instead of mutating immediately                      | Executes directly, or approves/rejects queued agent requests |
| **HUMAN_ONLY**         | `users.set-role`, `/api/admin/keys*`, `/api/admin/approvals/:id/(approve\|reject)`                                   | Always rejected with `403 Human session required`                                                                       | Executes with same-origin CSRF check                         |

- **Admin OpenAPI spec**: `GET /api/admin/openapi.json` (requires admin session or `sk_admin_*` key).
- **CLI**: `pnpm admin schema` and `pnpm admin overview --days 30` (configured via `SEXTANT_ADMIN_URL` / `SEXTANT_ADMIN_KEY` or `~/.config/sextant/admin.json`).
- **Streamable HTTP MCP**: `POST /api/admin/mcp` with `Authorization: Bearer sk_admin_...` and `Accept: application/json, text/event-stream`. Exposes scoped read/write tools plus read-only MCP resources (`sextant://admin/capabilities`, `sextant://admin/schema`, `sextant://admin/overview`). See [`docs/MCP-CLI.md`](docs/MCP-CLI.md) for the complete CLI and dual-plane MCP guide.

## 6. Extending with Custom Product Endpoints

Add your product's JSON or SSE endpoints inside `apps/saas/src/server/routes/custom.ts`:

1. Define Zod request and response schemas in `apps/saas/src/server/api.ts`.
2. Register each endpoint's `{ method, path }` in `API_ROUTES` inside `apps/saas/src/server/api.ts`.
3. Mount the matching Hono handler in `registerCustomRoutes(app)` inside `apps/saas/src/server/routes/custom.ts`, authenticating callers via `requireActor(c.req.raw, { allowApiKey: true })` (or `requireUser(c.req.raw)` for session-only routes).
4. Verify contract parity and guardrails before committing:

```bash
pnpm vitest run apps/saas/src/server/api-parity.test.ts
pnpm check:boundaries
pnpm check:design
```
