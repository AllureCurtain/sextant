# Admin investigations

Apply the pending database migration using the [development guide](development.md). Open **Admin** with a current administrator session. Use **All sections** or Ctrl/Command + K to find a report. Each page returns up to 20 rows. Direct links use `/admin?view=orders` or another enabled report name.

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

**Agent keys** creates an expiring read-only credential for a subset of reports. Choose a name, 1–90 days and the smallest relevant selection. Choose both Orders and Credit ledger to include grant and reversal details. Copy the key once. The database stores its SHA-256 digest. Use **Revoke** to end access. Direct report requests and MCP discovery check current authority and expiry. Key management and account changes require a human administrator session. The audit log records the operator ID, key ID, channel, operation, outcome, request ID and timestamp for report reads and key changes. Search by an exact actor, key or request ID.

## CLI and MCP

Set `SEXTANT_ADMIN_URL` to the HTTPS app origin or a loopback development origin. Supply `SEXTANT_ADMIN_KEY` to the CLI process through a secret manager or shell environment. Run from the repository root.

```sh
pnpm admin list
pnpm admin orders --id ORDER_ID
pnpm admin ledger --id ORDER_ID
pnpm admin jobs --cursor NEXT_CURSOR
```

The CLI uses `GET /api/admin/reports` and `GET /api/admin/reports/:name?q=ID&cursor=CURSOR`. Read `next` from the previous response and repeat the same filter. Monetary amounts use integer minor units and timestamps use epoch milliseconds. The client refuses redirects.

For a Streamable HTTP MCP client, configure `https://your-app.example/api/admin/mcp` and set the `Authorization` header to `Bearer <admin key>` using the client's secret storage. Native clients may omit Origin. Browser requests must supply the exact app origin. A client that requires OAuth discovery needs separate integration. The stateless endpoint accepts JSON-RPC POSTs. Run `tools/list` and call `admin_orders` with `{"q":"ORDER_ID"}`. The result includes `structuredContent.rows` and `structuredContent.next`. Tools reflect the current key scopes. The transport returns JSON by default and SSE for an explicit `Accept: text/event-stream`.

## Verification

Run `pnpm test:integration --suite investigations` and `pnpm test:postgres --suite investigations` against the disposable databases. Run `pnpm test:e2e --suite investigations` for the browser flows. Hosted acceptance requires a separately configured staging Worker, a temporary key and a client that can supply the header. Compare the same order in the console and client, then revoke the key and confirm the next discovery fails.
