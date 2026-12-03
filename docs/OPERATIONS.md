# Operations and recovery

## Monitoring contract

Use `/api/health` for process liveness and `/api/ready` with a private `OPS_TOKEN`
for database/R2/KV dependency checks. Expect `200` with `ready: true`. `401` means
monitor credentials are wrong; `503` means configuration or dependency failure.
Readiness reads a real user table but does not inventory every migration or test
queue/email/payment completion. Keep separate synthetic business checks.

Before serving real customers, configure a monitoring service and an alert
destination, then deliberately fail a disposable check and confirm receipt.
The optional independent GitHub Actions monitor is described in the development
guide. Alert delivery is opt-in; a fresh fork has no destination enabled. Start with these actionable
thresholds and tune from observed traffic:

| Signal                                  | Initial threshold                                        | First response                                                                        |
| --------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Readiness                               | Three failed checks one minute apart                     | Inspect status labels and deployment revision; compare liveness                       |
| API 5xx                                 | More than 5% over five minutes with at least 20 requests | Group safe request IDs by registered route; inspect bindings/provider status          |
| Authentication enqueue failures         | Any `email_enqueue_failed`                               | Check R2 and queue bindings; ask affected testers to request a new email after repair |
| Failed email outbox / dead-letter queue | Any failed job or DLQ backlog                            | Check provider/configuration; retry only eligible unexpired jobs                      |
| Scheduled maintenance failure           | Two consecutive `scheduled_maintenance_failed` events    | Check Cron delivery and inspect outbox/storage cursor progress                        |
| File cleanup failure                    | Repeated errors or growing stale reservations            | Check R2 permissions and DB state; retry bounded cleanup                              |
| Probe latency                           | p95 above two seconds on three runs                      | Measure region/network/DB latency; do not infer capacity from a 20-request probe      |

Logs must contain registered route names, request IDs and fixed event/status
labels only. Never copy raw auth callback URLs, reset links, queue payloads,
private outbox objects, email bodies or database connection strings into tickets.
For email recovery follow the durable-jobs section of `development.md`; retain
provider idempotency keys and original expiry when manually retrying.

## KV usage

Cloudflare's free KV allowance is account-wide: 100,000 reads and 1,000 each of
writes, deletes and list requests per day. Daily limits reset at 00:00 UTC
(08:00 Asia/Shanghai). A 50% notification is an early warning, not a quota failure.
Operations on missing keys also consume usage. Dashboard/CLI key operations
count too; local emulated KV tests do not use the hosted namespace. Check the
[current pricing](https://developers.cloudflare.com/kv/platform/pricing/) before
planning capacity.

The five-minute Cron reads two scan cursors, at most 576 cursor reads per full day
per deployment. It now persists only changed progress and deletes a cursor only
when a previously paginated scan finishes. An idle deployment therefore makes no
cursor writes or deletes. Recovery cadence and queue behavior are unchanged.

An investigation on 2026-11-26 queried `kvOperationsAdaptiveGroups`, grouped by
UTC date, operation and namespace. Cloudflare reported:

| UTC date   | Sextant deletes | PostgreSQL staging deletes | ReleaseKit deletes | Account deletes |
| ---------- | --------------- | -------------------------- | ------------------ | --------------- |
| 2026-11-24 | 256             | 256                        | 0                  | 512             |
| 2026-11-25 | 388             | 100                        | 290                | 778             |

These analytics are the provider's reported request counts, not an exact billing
ledger. The original alert email's timestamp remains unverified. The previous
unconditional deletes explain the pattern: two calls every five minutes would
produce 576 deletes per full idle deployment-day. On the inspection date, only
Sextant production and ReleaseKit had active recovery Crons; both Sextant staging
Crons were absent. Preserve that allocation during deployment.

Use [KV analytics](https://developers.cloudflare.com/kv/observability/metrics-analytics/)
to compare each namespace and operation before changing plans. `/api/ready` uses
one KV read, while the public configuration cache can write on cache misses;
neither explains the repeated idle cursor deletes. A fix does not reset usage
already incurred. Verify the next Cron window and the next complete UTC day.

## Backup policy to activate before launch

Choose an RPO (maximum lost data) and RTO (recovery time) for the actual product.
A provisional low-volume target is RPO 24 hours and RTO four hours, pending a
measured hosted restore. Neither is a guarantee provided by these local drills.

1. Enable and verify the chosen database provider's backup/PITR capabilities for
   the actual account/plan. Add a private daily export if needed, with encryption,
   separate access controls and a measured retention policy. Never assume a free
   tier includes the required retention or PITR.
2. Preserve R2 file objects separately. Database exports contain metadata only.
   Keep a manifest of keys/checksums and an independent copy appropriate to the
   product's deletion and retention policy. Private authentication email payloads
   expire quickly and must not become a long-lived customer-data backup.
3. Run monthly restores into new isolated resources and after migration changes.
   Record age of restored data, elapsed recovery time, file checksum matches and
   application-level sign-in, file retrieval and credit/payment consistency.
4. Alert on missed backups and failed restore drills; test the alert destination.

Backup credentials and exports are sensitive even on a test project. CI only
uses disposable fixture data and must never receive a production restore target.

## Recovery procedure

1. Identify the last healthy revision, incident time and data-loss window. Stop
   affected writes before taking a consistent export; leave a status page.
2. Restore into a new database first. For D1, install table definitions before
   rows, defer foreign keys for the data import and install triggers after rows.
   Replaying ledger triggers during import can corrupt restored credit balances.
   For PostgreSQL, restore the reviewed dump into a fresh compatible database.
3. Verify migration state, table counts, credit ledger/balances, foreign keys,
   PostgreSQL RLS, representative restored credentials and required R2 objects.
4. Deploy the last known-good compatible application against the isolated restore.
   Exercise real HTTP login, owned file download and a test credit debit. Replay
   only reviewed provider events through normal idempotent reconciliation.
5. Switch production bindings only after those checks pass, then rerun readiness
   and business acceptance. Retain the original failed resources for investigation
   according to the chosen retention policy. Record actual RPO/RTO.

The automated `test:recovery:*` commands never perform these production switches.
They prove local database export/restore and executable ledger behavior, not
hosted PITR, object recovery, disaster recovery time or post-restore HTTP login.

## Hosted fixture acceptance

The opt-in `pnpm test:recovery:hosted` command extends the local database drills
with newly provisioned Cloudflare D1/R2 resources and HTTP acceptance. It encrypts
a database/object bundle and checks restored login, owned file bytes, ledger
balances, ownership denial and idempotent/new credit debits. Its eight concurrent
business writes are a bounded correctness smoke workload, not a capacity claim.
See `archive/HOSTED-OPERATIONS-ACCEPTANCE.md` for measured results and remaining duties.

The independent staging workflow requests a check every 15 minutes when explicitly
enabled; GitHub may delay or drop scheduled events. Actual recent runs are separated
by hours, so this workflow currently provides periodic smoke checks rather than
15-minute outage detection. See `archive/MONITORING-ACCEPTANCE.md` for measured delivery.
Three failures trigger one notification; recovery triggers one, with a rolling
maximum of two accepted emails per day. Monitor state loss, GitHub availability,
missed scheduled runs and alert-provider failures still need an operator. The
current acceptance permits only two test emails; ongoing alert mail is disabled.
