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
See `HOSTED-OPERATIONS-ACCEPTANCE.md` for measured results and remaining duties.

The independent staging workflow checks every 15 minutes when explicitly enabled.
Three failures trigger one notification; recovery triggers one, with a rolling
maximum of two accepted emails per day. Monitor state loss, GitHub availability,
missed scheduled runs and alert-provider failures still need an operator. The
current acceptance permits only two test emails; ongoing alert mail is disabled.
