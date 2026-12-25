# Admin console, investigations & governance

Apply pending database migrations using the [development guide](development.md). Open the modular `/admin/*` console (such as `/admin`, `/admin/billing/orders`, `/admin/users`, `/admin/security/approvals`, and `/admin/security/audit`) with a current administrator session. Use the sidebar navigation or `Ctrl`/`Cmd` + `K` to jump across sections. Each report page returns up to 20 rows by default (configurable up to 100 via API).

## Check a credit purchase

1. In **Users**, find the account and choose **Orders**. A reader with an order ID can start on the Orders page. Search by an exact user, order, subscription, settlement, invoice or payment intent ID.
2. Choose **Inspect**. Compare the order's list price and currency with the selected payment and cumulative refund. Each renewal has its own settlement. The order status describes the initial purchase.
3. Check **Credit status**. An unsettled order has no receipt. A zero-credit plan needs no grant. A missing or mismatched grant needs reconciliation. The grant ID and latest reversal ID link back to the individual payment. **View order ledger** shows all ledger lines for the order, including other renewal periods.
4. Check **Receipts by currency** for the sum of settled amounts less cumulative refunds, grouped by currency. An empty filter includes all history. A user or order ID narrows the total. This measures collected payments before processing fees. Credit grants and usage do not contribute revenue.

The other reports cover subscriptions, credit history, usage, AI tasks, storage, user API key status, newsletter sync, waitlist entries, payment alerts and mail jobs. Mail jobs use R2 object order and an opaque continuation cursor. Inspect a failed job to retry it from a full administrator session. Reports omit email addresses, file names and paths, prompts, generated content, delivery payloads and key material.

## Access profiles

An administrator can assign a profile under **Users → View → Change role**. Changing a role invalidates the user's current sessions. Demotion and bans also revoke existing operator keys. Self-modification is blocked. All reads honor the deployed capability switches.

| Profile            | Reports and actions                                                                |
| ------------------ | ---------------------------------------------------------------------------------- |
| Administrator      | All enabled reports, audit, account actions, job recovery and agent key management |
| Support reader     | Orders, subscriptions, ledger, usage, tasks, files and mail jobs                   |
| Billing reader     | Orders, subscriptions, receipts, ledger and payment alerts                         |
| All reports reader | All enabled operational reports except audit                                       |

**Agent keys** (`sk_admin_*`) creates an expiring scoped credential for reports, L1/L2 safe writes, and L3 approval-queued operations. Choose a name, 1–90 day TTL, and the smallest set of scopes needed (for example, `orders:read` + `ledger:read` to inspect grant and reversal details, or `redemptions:write` / `credits:write` for governed writes). Copy the key once; the database stores only its SHA-256 digest. Use **Revoke** to end access immediately. Direct API requests and MCP discovery re-verify current authority and expiry on every call. `HUMAN_ONLY` operations (key management, role changes, and approval decisions) always require a live human administrator browser session. The audit log records the operator ID, key ID, channel, operation, outcome, request ID, and timestamp; search by exact actor, key, or request ID.

## CLI and MCP

Set `SEXTANT_ADMIN_URL` to the HTTPS app origin or a loopback development origin and supply `SEXTANT_ADMIN_KEY` (or configure named profiles in `~/.config/sextant/admin.json`). The upgraded `sextant-admin` CLI (`packages/admin-cli`) supports machine schema discovery, windowed overview KPIs, filtered reports, L1/L2 safe writes, and L3 approval submission with semantic exit codes `0`–`5` (`4` indicates `202 pending_approval`), while retaining legacy investigation shorthands:

```sh
pnpm admin schema
pnpm admin overview --days 30
pnpm admin orders list --q ORDER_ID
pnpm admin credits adjust --user USER_ID --delta 50 --reason "Support goodwill" --dry-run
pnpm admin list
```

The stateless Streamable HTTP MCP server at `POST /api/admin/mcp` exposes scoped read tools, L1/L2 safe write tools, L3 approval-queued write tools, and read-only MCP resources (`sextant://admin/capabilities`, `sextant://admin/schema`, `sextant://admin/overview`). `HUMAN_ONLY` operations are never exposed. Returns JSON by default and SSE for `Accept: text/event-stream`. See [MCP-CLI.md](MCP-CLI.md) for the full CLI reference, exit code table, MCP tool/resource catalog, client configuration snippets, and the separate Product User MCP plane (`/api/mcp`).

## Redemption codes

When the `credits` capability is enabled, bounded credit redemption codes are
managed by full human administrators or scoped `sk_admin_*` agent keys
(`redemptions:read` / `redemptions:write`):

- `GET /api/admin/redemption-codes` lists code metadata (name, credit grant,
  claim caps, claimed count, lot TTL, expiry, revocation status, creator, and
  timestamps) using `?cursor=<offset>` pagination. Accessible to full human
  admins and agent keys with `redemptions:read`.
- `POST /api/admin/redemption-codes` mints a new high-entropy code
  (`SXT-XXXX-XXXX-XXXX`), stores only its normalized SHA-256 digest, records an
  `admin_audit_log` entry (`operation: "redemption_code.create"`), and returns
  the raw code once in the `201` response. Agent calls with `redemptions:write`
  require an `Idempotency-Key` header and support `dryRun: true`; high-value
  mints exceeding the L2 budget threshold escalate to an L3 approval queue
  (`202 pending_approval`) for human review.
- `POST /api/admin/redemption-codes/revoke` revokes an active code by UUID and
  records an `admin_audit_log` entry (`operation: "redemption_code.revoke"`).
  Accessible to full human admins and agent keys with `redemptions:write`
  (requiring `Idempotency-Key`).

Human browser mutations enforce `Origin === PUBLIC_SITE_URL` CSRF validation.
Raw redemption codes and their SHA-256 hashes are strictly excluded from list
responses, user receipts, operator reports, `admin_idempotency` snapshots,
`admin_audit_log`, and server logs.

## Control plane operations, idempotency, and L3 approvals

The admin control plane extends scoped `sk_admin_*` credentials beyond read-only
reports while keeping privileged governance actions strictly `HUMAN_ONLY`:

- **Read & overview endpoints**: `GET /api/admin/overview?days=7|30|90` returns
  windowed user growth, Contracted List MRR vs. cash receipts by currency,
  credit flow (combining direct `consume` and net AI `reserve`/`release`
  consumption) and liability, AI task health, and attention counts.
  `GET /api/admin/reports/:name` supports multi-dimensional filters (`q`,
  `status`, `kind`, `currency`, `from`, `to`, `limit` 1–100, numeric or keyset
  `cursor`, and `projection=redacted|full`). `GET /api/admin/reports/:name/export`
  streams up to 5,000 rows as formula-neutralized CSV or JSON (`export` scope).
  Default projections exclude PII unless a full human admin session or an agent
  key with explicit `pii:read` requests `projection=full`.
- **Safe writes (L1/L2)** (`ops:retry`, `notifications:write`, bounded
  `redemptions:write`, and low-risk `settings:write` such as
  `announcement_banner`): executable directly by full human admins or scoped
  agent keys. Agent writes require an `Idempotency-Key` header; replaying the
  same key with the same payload returns the cached redacted response
  (`Idempotency-Replayed: true`), while reusing a key with a different payload
  returns `409`. All writes support `dryRun: true` for non-mutating previews.
  One-time secrets (such as newly minted redemption codes) are redacted before
  writing to `admin_idempotency` and `admin_audit_log`.
- **High-risk writes (L3)** (`credits.adjust`, `users.ban`/`unban`/`revoke-sessions`,
  high-risk allowlisted settings `maintenance_mode`, `registration_open`,
  `welcome_credits_*`, and high-value redemption mints): agent calls return
  `202` with `{ status: "pending_approval", approvalId }` (deduplicated by
  `Idempotency-Key`). An active full human admin reviews and executes them via
  `POST /api/admin/approvals/:id/approve` or rejects via `/reject` under a
  single-worker execution lease. Solo founders may approve requests submitted
  through `api`/`mcp` channels from their human browser session; human-submitted
  approvals require a distinct reviewer.
- **Human-only red lines**: `users.set-role`, `/api/admin/keys*`, and
  `/api/admin/approvals/:id/{approve,reject}` reject `Authorization` headers
  with `403` and require a live full-admin browser session with exact `Origin`
  matching `PUBLIC_SITE_URL`.

## Verification

Run `pnpm test:integration --suite investigations`,
`pnpm test:integration --suite admin-control-plane`,
`pnpm test:integration --suite dual-mcp`, and their PostgreSQL equivalents
(`pnpm test:postgres --suite investigations`,
`pnpm test:postgres --suite admin-control-plane`,
`pnpm test:postgres --suite dual-mcp`) against the disposable databases.
Run `pnpm test:e2e --suite investigations` for the browser flows. Hosted
acceptance requires a separately configured staging Worker, a temporary key and
a client that can supply the header. Compare the same order in the console and
client, then revoke the key and confirm the next discovery fails.
