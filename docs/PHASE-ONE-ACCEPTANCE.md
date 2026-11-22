# Phase-one acceptance

Recorded on 2026-11-21. This report covers isolated staging, owned Stripe orders
and atomic credit accounting. Review environment PR #20 before payment PR #21;
the latter is stacked on `feat/acceptance-environment`. Neither PR changes the
public-preview resources.

## Environment and configuration

- Content: <https://sextant-staging-content.alluresocina.workers.dev>
- SaaS: <https://sextant-staging-saas.alluresocina.workers.dev>
- D1: `sextant-staging-saas`; R2: `sextant-staging-files`; KV: `sextant-staging-kv`.
- Both apps disable indexing. Canonical/sitemap URLs and the content-to-app link
  use the staging origins. `/api/health` exposes environment, source revision and
  binding presence. Request ids connect checkout/order and webhook/event logs.
- Primary-checkout `.env` is ignored and mode 0600. Local and staging auth/signing
  secrets are separate. `stripe:setup` validates test mode, the USD 9/100-credit
  pack, USD 19/month/1,000-credit Pro and a dedicated staging webhook. Staging
  secrets are mapped only to its Worker. Generated manifests live under
  `.sextant.local/staging/`.

## Stable regression results

| Gate                           | Result    |
| ------------------------------ | --------- |
| Format, lint, typecheck        | Passed    |
| Vitest unit tests              | 22 passed |
| Real Worker integration tests  | 12 passed |
| Full Playwright regression     | 13 passed |
| Content and SaaS builds        | Passed    |
| Environment PR #20 CI          | Passed    |
| Payment PR #21 CI at `9c6f810` | Passed    |

Integration runs use workerd, D1, R2, KV, real HTTP routes and Better Auth cookies
with a controlled signed Stripe HTTP provider. They cover owned snapshots and
idempotent requests, duplicate/concurrent event aliases, first/renewal invoices,
failure/cancellation/late events, proportional refunds and debt, failed-batch
rollback/retry, simultaneous debits, deleted owners and environment isolation.
The upgrade fixture preserves 37 credits and its Pro status as an opening ledger
entry; a second migration application is safe. Fresh databases apply every
migration before each suite.

Browser regression covers both complete purchases, an early return waiting for
the webhook, consumption/history, cancellation without a grant, login, owned
orders/files, admin denial and an actual admin view. No-JavaScript credential
forms remain disabled and use POST semantics.

Portable local evidence paths, relative to the primary checkout:

- `.sextant.local/test-runs/1795281796167-integration-21c47f/`
- `.sextant.local/test-runs/1795281848321-e2e-38c5dc/`
- `.sextant.local/commerce-*.log`

## Actual Stripe sandbox results

The initial complete two-test hosted acceptance passed against application revision
`9c6f81014d68cf18fab06371593b5de1e6423613`. Evidence is in
`.sextant.local/acceptance/stripe-1795280762107/`. Later reruns retain their own
timestamped directories and recorded revision; Obsidian indexes the latest run,
including verification after the cancellation-normalization fix below.

| Flow                           | Observed result                                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Content entry and registration | Generated independent accounts reached hosted Stripe Checkout                                                |
| USD 9 one-time payment         | Paid session, signed delivery, owned paid order and one 100-credit grant; balance 110                        |
| Pack consumption               | 11 successful debits; balance 99 and matching usage/ledger                                                   |
| Partial refund                 | USD 4.50 refunded; 50 credits reversed; balance 49                                                           |
| Remaining/full refund          | Total USD 9 refunded; another 50 reversed; balance 0 and debt 1                                              |
| USD 19/month Pro first payment | Paid invoice granted 1,000 once; balance 1,010 and Pro active                                                |
| Pro consumption and portal     | One debit left 1,009; real Stripe billing portal opened                                                      |
| Paid test-clock renewal        | Another invoice granted 1,000 once; balance 2,009                                                            |
| Failed renewal                 | Published failing test payment method produced an unpaid USD 19 invoice and `past_due`; balance stayed 2,009 |
| Immediate cancellation         | Entitlement became canceled/free; previously paid credits stayed 2,009                                       |
| Provider event replay          | Stripe CLI resent the original subscription-created event; canceled state and credit total were preserved    |

The harness waits for existing-customer test-clock initialization before advancing
time. It also verifies scheduled-cancellation persistence before resuming billing
in that run. Timestamp-based scheduling is verified after the normalization fix.
The first incomplete run exposed current Checkout iframe
selectors; the next exposed asynchronous clock initialization. Both diagnostic
runs are retained separately and are not counted as successful full acceptance.

Results include provider session/payment/invoice/refund/event ids, staging D1
snapshots, final entitlements and screenshots. Raw diagnostics and generated
credentials/cookies are `private-*`, ignored and mode 0600. Real-service traces
are disabled; sanitized logs replace hosted session/portal URLs. Never publish
private fixtures or the root configuration.

A portal UI follow-up used an earlier generated test account to schedule
cancellation through Stripe's actual interface. Stripe returned a `cancel_at`
timestamp equal to the period end while `cancel_at_period_end` stayed false. The
initial D1 snapshot exposed this missing normalization. The provider now maps
both representations to a scheduled-cancellation flag; Pro stays active and its
1,009 paid/signup credits remain preserved. The screenshot and reconciliation are in
`.sextant.local/acceptance/portal-ui-1795281320145/`. The harness now waits for
the rendered product and cancellation link before taking the portal screenshot;
reaching its URL alone is insufficient evidence of the usable interface.

## Local persistence and scope

`.sextant.local/acceptance/persistence-1795280746385/result.json` proves that the
same signed session retrieved the same unpaid real test Checkout order, 9-credit
balance and ledger after stopping/restarting the local Worker. The durable state
is `.sextant.local/worker-state/`; isolated automated runs never reuse it.

This phase uses a private R2 email mailbox. Real Resend delivery and Google OAuth
remain separate acceptance tasks; no real email or OAuth success is claimed and
the unconfigured Google button is disabled. A Google provider double has not been
added. Legacy balances/entitlements are migrated; historical Stripe subscriptions
without owned order metadata are not automatically backfilled. A verified import
is required before enabling this new lifecycle handler for such pre-existing
subscriptions. Staging started with an empty database and the tested subscriptions
were created through the owned Checkout flow.

Visual redesign, additional providers, production money and later roadmap phases
are outside this acceptance. Repository main remains unchanged until PR review
and merge.
