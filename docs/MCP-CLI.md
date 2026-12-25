# Admin CLI & Dual-Plane Remote MCP Guide

Sextant exposes two strictly decoupled **Streamable HTTP MCP** planes alongside the `sextant-admin` CLI (`packages/admin-cli`). Every surface is generated from one shared Zod v4 contract (`apps/saas/src/server/api.ts`, `apps/saas/src/lib/admin-contract.ts`, `apps/saas/src/lib/admin-operations.ts`) and filtered dynamically by the active `capabilities` matrix in `packages/site-config/src/capabilities.ts`.

## 1. Architecture Overview

| Surface                     | Endpoint / Binary                                                                  | Credential                            | Purpose & Boundary                                                                                                 |
| :-------------------------- | :--------------------------------------------------------------------------------- | :------------------------------------ | :----------------------------------------------------------------------------------------------------------------- |
| **Admin CLI**               | `pnpm admin` / `sextant-admin` (`packages/admin-cli`, built on `commander@15.1.0`) | `sk_admin_*` via env or local profile | Operator & coding-agent CLI for investigations, overview KPIs, L1/L2 safe writes, and L3 approval submission       |
| **Admin Remote MCP**        | `POST /api/admin/mcp`                                                              | `Authorization: Bearer sk_admin_*`    | Stateless Streamable HTTP MCP server exposing scoped admin read/write tools and read-only MCP resources            |
| **Product User Remote MCP** | `POST /api/mcp`                                                                    | `Authorization: Bearer sk_live_*`     | Stateless Streamable HTTP MCP server for end-user automation, gated by `capabilities.apiKeys` and `api_key.scopes` |

Disabled capabilities automatically disappear from `GET /api/admin/schema`, `GET /api/openapi.json`, `GET /api/admin/openapi.json`, `/api/admin/mcp`, and `/api/mcp`.

---

## 2. `sextant-admin` CLI Reference

### Authentication & Profiles

Configure credentials either through environment variables or named local profiles stored in `~/.config/sextant/admin.json` (mode `0600`, never committed to git):

```sh
export SEXTANT_ADMIN_URL="https://your-app.example"
export SEXTANT_ADMIN_KEY="sk_admin_..."
```

Example `~/.config/sextant/admin.json`:

```json
{
  "defaultProfile": "prod",
  "profiles": {
    "local": {
      "url": "http://localhost:3000",
      "key": "sk_admin_..."
    },
    "prod": {
      "url": "https://your-app.example",
      "key": "sk_admin_..."
    }
  }
}
```

Environment variables (`SEXTANT_ADMIN_URL`, `SEXTANT_ADMIN_KEY`) override profile fields. The client refuses HTTP redirects to prevent credential leakage.

### Global Flags

| Flag                      | Description                                                                                                                                               |
| :------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--format <json\|table>`  | Output format. Defaults to aligned `table` on interactive TTYs and automatically switches to `json` when stdout is piped or non-TTY                       |
| `--profile <name>`        | Select a named profile from `~/.config/sextant/admin.json` (explicit `--profile` takes precedence over ambient `SEXTANT_ADMIN_URL` / `SEXTANT_ADMIN_KEY`) |
| `--dry-run`               | Preview a mutation without applying side effects (`dryRun: true`)                                                                                         |
| `--idempotency-key <key>` | Supply an explicit `Idempotency-Key` header (auto-generated for mutations when omitted)                                                                   |
| `--reason <text>`         | Audit reason recorded on mutating requests                                                                                                                |
| `--limit <n>`             | Page size (`1`–`100`)                                                                                                                                     |
| `--cursor <token>`        | Opaque or offset continuation cursor from the previous response                                                                                           |

### Command Tree

```sh
# Discovery & Auth
pnpm admin schema
pnpm admin auth status
pnpm admin auth profiles

# Overview KPIs
pnpm admin overview [--days 7|30|90]

# Users
pnpm admin users list [--q <query>] [--role all|admin|user] [--status all|active|banned] [--limit <n>] [--offset <n>]
pnpm admin users get <userId>
pnpm admin users ban <userId> --reason <text> [--expires-days <n>] [--dry-run]
pnpm admin users unban <userId> [--dry-run]
pnpm admin users revoke-sessions <userId> [--dry-run]

# Billing & Revenue
pnpm admin orders list [--q <id>] [--status <s>] [--currency <iso>] [--limit <n>] [--cursor <c>]
pnpm admin orders get <orderId>
pnpm admin subscriptions list [--q <id>] [--status <s>] [--limit <n>] [--cursor <c>]
pnpm admin revenue summary [--q <id>] [--currency <iso>]
pnpm admin export <report> [--export-format csv|json] [--out <file>] [--q <id>] [--status <s>] [--limit <n>]

# Credits & Redemption Codes
pnpm admin credits ledger [--q <id>] [--kind <k>] [--limit <n>] [--cursor <c>]
pnpm admin credits lots <userId> [--limit <n>] [--cursor <c>]
pnpm admin credits adjust --user <id> --delta <int> --reason <text> [--ttl-days <n>] [--allow-debt] [--dry-run]
pnpm admin redemptions list [--cursor <c>]
pnpm admin redemptions create --name <name> --credits <n> --max-claims <n> [--max-per-user <n>] [--lot-ttl-days <n>] [--expires-days <n>] [--dry-run]
pnpm admin redemptions revoke <codeId> [--reason <text>] [--dry-run]

# Operational Reports
pnpm admin tasks list [--q <id>] [--status <s>] [--limit <n>] [--cursor <c>]
pnpm admin files list [--q <id>] [--status <s>] [--limit <n>] [--cursor <c>]
pnpm admin keys list [--q <id>] [--status <s>] [--limit <n>] [--cursor <c>]
pnpm admin newsletter list [--q <id>] [--status <s>] [--limit <n>] [--cursor <c>]
pnpm admin waitlist list [--q <id>] [--limit <n>] [--cursor <c>]
pnpm admin alerts list [--q <id>] [--status <s>] [--limit <n>] [--cursor <c>]
pnpm admin jobs list [--cursor <c>]

# Safe Operational Writes (L1/L2)
pnpm admin jobs retry <jobId> [--dry-run]
pnpm admin alerts retry <alertId> --acknowledge-duplicate [--dry-run]
pnpm admin newsletter retry <subscriberId> [--dry-run]
pnpm admin storage cleanup [--cursor <c>] [--dry-run]
pnpm admin notifications send --user <id> --type <info|success|warning|billing|system> --title <text> [--body <text>] --reason <text> [--dry-run]

# Dynamic Settings, Approvals & Audit
pnpm admin settings list
pnpm admin settings get <key>
pnpm admin settings set <key> <json> --reason <text> [--expected-version <n>] [--dry-run]
pnpm admin approvals list [--status <status>] [--limit <n>] [--cursor <c>]
pnpm admin approvals get <approvalId>
pnpm admin audit list [--q <id>] [--limit <n>] [--cursor <c>]
```

Backward-compatible investigation shorthands remain supported:

```sh
pnpm admin list
pnpm admin orders --id ORDER_ID
pnpm admin ledger --id ORDER_ID
pnpm admin jobs --cursor NEXT_CURSOR
```

### Semantic Exit Codes

| Exit Code | Meaning                                                                                                                     |
| :-------: | :-------------------------------------------------------------------------------------------------------------------------- |
|    `0`    | Success (read completed, dry-run succeeded, or L1/L2 write applied)                                                         |
|    `1`    | Network error, transport failure, or unexpected server error (`5xx`)                                                        |
|    `2`    | Client-side argument or Zod validation error (`400`)                                                                        |
|    `3`    | Authentication or authorization failure (`401` / `403`, missing scope, or `HUMAN_ONLY` action)                              |
|    `4`    | L3 high-risk write queued for human approval (`202 pending_approval`); inspect `approvalId` and `reviewPath` in JSON output |
|    `5`    | Idempotency payload mismatch or resource state/version conflict (`409`)                                                     |

---

## 3. Admin Remote MCP (`/api/admin/mcp`)

### Transport & Security Model

- **Stateless Streamable HTTP**: Accepts JSON-RPC `POST` requests at `/api/admin/mcp`. Returns JSON by default, or Server-Sent Events when the client sends `Accept: text/event-stream`.
- **Origin validation**: Native CLI/desktop MCP clients may omit `Origin`. Browser requests must match `PUBLIC_SITE_URL` exactly.
- **Scoped lifecycle & DB hygiene**: Each request runs inside `withDataContext()` so PostgreSQL pools close cleanly after JSON or SSE responses complete.
- **Live revalidation**: Every tool invocation revalidates the `sk_admin_*` key's revocation/expiry status and owner's active `admin` role in the database before executing.
- **Zero `HUMAN_ONLY` exposure**: Role changes (`users.set-role`), admin key management (`/api/admin/keys*`), and approval decisions (`/api/admin/approvals/:id/{approve,reject}`) are never registered as MCP tools and always require a human browser session.

### Admin MCP Tool Catalog

Tools are registered dynamically per request based on `capabilities ∩ key.scopes`:

- **Read tools**:
  - `admin_overview` (`overview`)
  - Operational reports: `admin_orders`, `admin_revenue`, `admin_subscriptions`, `admin_ledger`, `admin_usage`, `admin_tasks`, `admin_files`, `admin_keys`, `admin_newsletter`, `admin_waitlist`, `admin_alerts`, `admin_jobs`, `admin_audit` (each gated by its report scope or `audit:read`, with `pii:read` required for `projection="full"`)
  - `admin_users_list`, `admin_user_get` (`users:read`)
  - `admin_redemptions_list` (`redemptions:read`)
  - `admin_settings_list` (`settings:read`)
  - `admin_approvals_list`, `admin_approval_get` (`approvals:read`)
- **Safe Write tools (L1/L2 — require `idempotencyKey`, support `dryRun`)**:
  - `admin_job_retry`, `admin_alert_retry`, `admin_newsletter_retry`, `admin_storage_cleanup` (`ops:retry`)
  - `admin_notification_send` (`notifications:write`)
  - `admin_redemption_create` (bounded values; high-value mints escalate to L3), `admin_redemption_revoke` (`redemptions:write`)
  - `admin_setting_set` (low-risk keys such as `announcement_banner`; high-risk keys escalate to L3) (`settings:write`)
- **High-Risk Write tools (L3 — require `idempotencyKey`, support `dryRun`)**:
  - `admin_credits_adjust` (`credits:adjust`)
  - `admin_user_ban`, `admin_user_unban`, `admin_user_revoke_sessions` (`users:write`)
  - High-risk `admin_setting_set` (`maintenance_mode`, `registration_open`, `welcome_credits_*`) and high-value `admin_redemption_create`
  - Executing an L3 tool via MCP never mutates immediately; it returns structured `{ status: "pending_approval", approvalId, operation, riskTier: "L3", expiresAt, reviewPath: "/admin/security/approvals" }` for human review.

### Read-Only Admin MCP Resources

| Resource URI                   | Description                                                               |
| :----------------------------- | :------------------------------------------------------------------------ |
| `sextant://admin/capabilities` | Enabled capability flags and active deployment mode                       |
| `sextant://admin/schema`       | Caller-scoped machine schema (`GET /api/admin/schema` payload)            |
| `sextant://admin/overview`     | Default 30-day overview KPI snapshot (when caller holds `overview` scope) |

### Client Configuration Snippets

**Claude Code** (`.mcp.json` or `claude mcp add`):

```json
{
  "mcpServers": {
    "sextant-admin": {
      "type": "http",
      "url": "https://your-app.example/api/admin/mcp",
      "headers": {
        "Authorization": "Bearer ${SEXTANT_ADMIN_KEY}"
      }
    }
  }
}
```

**Cursor** (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "sextant-admin": {
      "url": "https://your-app.example/api/admin/mcp",
      "headers": {
        "Authorization": "Bearer ${env:SEXTANT_ADMIN_KEY}"
      }
    }
  }
}
```

**Generic Streamable HTTP MCP Client**:

```sh
curl -sS -X POST "https://your-app.example/api/admin/mcp" \
  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

---

## 4. Product User Remote MCP (`/api/mcp`)

End-user automation agents connect to `POST /api/mcp` using a scoped user API key (`Authorization: Bearer sk_live_*` minted in `/settings`):

- **Capability gate**: Enabled only when `capabilities.apiKeys` is `true` (returns `404` otherwise).
- **Rate limit**: Enforced at `30 requests/minute` per IP and per authenticated user key.
- **Dynamic tool filtering**: Tools are registered per request from the intersection of enabled `capabilities` and the key's `api_key.scopes` (`null` preserves legacy full user-API access):

| Tool Name             | Required Capability | Required `sk_live_*` Scope          | Description                                                  |
| :-------------------- | :------------------ | :---------------------------------- | :----------------------------------------------------------- |
| `account_entitlement` | _(always)_          | `read`, `credits`, `ai`, or `files` | Read current plan, limits, credit balance, and debt          |
| `credits_lots`        | `credits`           | `read` or `credits`                 | List active spendable credit lots and expirations            |
| `credits_consume`     | `credits`           | `credits`                           | Consume credits atomically with an optional `idempotencyKey` |
| `ai_task_create`      | `ai`                | `ai`                                | Queue a durable AI generation task                           |
| `ai_task_get`         | `ai`                | `read` or `ai`                      | Poll status and output of a single AI task                   |
| `ai_tasks_list`       | `ai`                | `read` or `ai`                      | List recent AI generation tasks                              |
| `files_list`          | `files`             | `read` or `files`                   | List paginated private user files                            |
| `orders_list`         | `billing`           | `read`                              | List billing orders for the authenticated account            |
| `usage_list`          | `credits`           | `read` or `credits`                 | List recent credit usage events                              |

### Explicit Security Boundary

`/api/mcp` is strictly isolated from browser-session account management and administrative operations:

- Session-only routes — `/api/keys*`, `/api/checkout`, `/api/billing-portal`, `/api/credits/redeem`, and `/api/account/delete` — are **never** exposed on `/api/mcp`.
- No `/api/admin/*` route, admin report, or `sk_admin_*` key is ever accepted or exposed on `/api/mcp`.
