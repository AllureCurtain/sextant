# Hosted PostgreSQL acceptance

Observed on 2026-11-23 for deployed revision
`3101d160aea530f8e81e6cb1712761721482e47f`, as part of #37 / PR #40.
This record covers dedicated test resources; the public preview and existing
D1 staging deployments retain their original database and resources.

## Environment

- Supabase project: `sextant-test`, Free plan, Singapore, PostgreSQL 17.12.
- SaaS: `https://sextant-staging-postgres-saas.alluresocina.workers.dev`.
- Content: `https://sextant-staging-postgres-content.alluresocina.workers.dev`.
- Dedicated Hyperdrive, R2 and KV, with independent auth and Stripe webhook
  secrets. No D1 database was provisioned by PostgreSQL staging setup.
- Hyperdrive and migrations use the same dashboard-provided IPv4 Session pooler
  on port 5432. The local network could not reach the IPv6 direct endpoint.
  Query caching is disabled, the origin connection limit is 5, and TLS uses
  `verify-full` with the downloaded Supabase CA. The Data API is disabled.
- Email uses the private test mailbox. Google credentials are absent. Stripe
  uses its sandbox, an independent webhook and the documented test card.

## Observed results

| Check                  | Result                                                                                                                                                                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup and deployment   | Provider-aware setup created independent resources; first secret upload initialized the new Worker; both apps deployed with the expected revision and no-index policy.                                                                          |
| Migrations             | All migrations applied; repeated standard `staging:migrate` commands succeeded. There are 17 public application tables and a separate Drizzle journal.                                                                                          |
| Authentication         | Two users registered through the hosted API; password login, session reads, browser login and browser logout succeeded. Anonymous API requests returned 401 and a normal user's admin request returned 403.                                     |
| Files                  | A text fixture uploaded to R2 with metadata in PostgreSQL, downloaded correctly, and was deleted. Another user received 404 for both download and deletion.                                                                                     |
| API keys               | A key was stored as a hash, usable only before revocation, and could not be revoked by another user. Two concurrent requests sharing an idempotency key consumed one credit.                                                                    |
| Concurrent consumption | After a ledger-backed fixture debit left 2 credits, four concurrent requests produced exactly two successes and two 402 responses. The final balance was 0 and exactly two corresponding debits existed.                                        |
| RLS                    | All 17 public tables have RLS enabled. A transaction temporarily granted `anon` SELECT on the populated user table, switched to that role and observed zero rows, then rolled back the grant.                                                   |
| Connection behavior    | Twelve concurrent authenticated balance requests completed successfully; the database had no idle-in-transaction sessions afterwards. This is bounded smoke evidence, not a long-duration leak or load test.                                    |
| Stripe payment         | Ego-browser completed a sandbox USD 9.00 Checkout. The real signed webhook recorded one settlement and granted 100 credits in PostgreSQL.                                                                                                       |
| Webhook replay         | Stripe CLI redelivered the actual Checkout event to the dedicated endpoint. The balance and single purchase ledger entry remained unchanged.                                                                                                    |
| Refunds                | After spending one purchased credit, a USD 4.50 refund reversed 50 credits. The remaining refund reversed the other 50, leaving 0 available credits and 1 credit of debt. Redelivering the full-refund event did not duplicate either reversal. |
| Browser result         | The dashboard displayed the paid order, then `Refunded`, two refund ledger rows and the 1-credit debt. Logout returned to the login form.                                                                                                       |

The initial migration command and one later balance read encountered transient
connection failures. The migration was inspected and safely reapplied. The refund
had already succeeded when the balance read failed; its persisted result was
checked before continuing, and the same Stripe idempotency key was reused.

## Reproduction and evidence

Use the dedicated staging configuration described in `development.md` and run
`pnpm staging:setup`, `pnpm staging:migrate`, `pnpm staging:secrets`,
`pnpm staging:deploy`, and `pnpm staging:check`. Export the provider CA before
starting pnpm. Process environment values may override the primary `.env` so
the existing D1 staging profile can remain configured there.

The owner machine stores private configuration, temporary acceptance scripts,
sanitized result summaries and browser screenshots under the ignored
`.sextant.local/staging-postgres/`. Passwords, cookies, API keys and Checkout URLs
are not part of this repository. The public API routes, Stripe test resources,
and direct database queries supplied the observations above; no test endpoint was
added to the deployed application.

## Scope limits

- Real email receipt and recovery remain tracked by #22; real Google consent
  remains tracked by #23. The private mailbox and signed-provider CI tests do
  not close those external-provider checks.
- Hosted PostgreSQL subscription renewal and cancellation were not repeated in
  this run. Their business behavior remains covered by shared D1/PostgreSQL
  integration suites; prior hosted Stripe lifecycle evidence used D1.
- Direct IPv6 connectivity, sustained load, outage recovery and backup restoration
  were not validated by this run. Existing-data transfer remains separate work.
- The database work remains in stacked PRs #38, #39 and #40 until review and merge.
