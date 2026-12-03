# Hosted operations acceptance

## Monitoring and alert delivery — 2026-11-25

The owner authorized exactly two status/time-only test messages to the existing
staging acceptance inbox. Dedicated PostgreSQL staging passed authenticated
readiness, synthetic email/password sign-in, entitlement/file reads and logout.
The monitor then observed three readiness failures with a deliberately invalid
monitor credential and recovery with the correct credential. This was a monitor
failure drill; it did not take the database or application offline.

Both messages were accepted by Resend, and both appeared in the actual 163 Inbox
at 16:25 Asia/Shanghai on 2026-11-25:

- `[Sextant staging monitor] Failure test`
- `[Sextant staging monitor] Recovery test`

The bodies contained status and UTC time only. Private inbox identifiers, sender
configuration, credentials and provider keys are not reproduced. A dedicated
persisted test state records exactly two accepted messages. Ongoing email alerts
remain disabled.

The independent GitHub workflow passed manual runs `45583313740` and
`45583453395` on main revision `91163729e05c8d71742bd7c777254ecbbeaa2ab3`.
Both checked readiness, sign-in, credits, files and logout against dedicated
PostgreSQL staging with no mail delivery. Probe times were 4,528 ms and 4,964 ms.
The second run downloaded state artifact `15007965975` from the first run before
probing and publishing its own state. This establishes independent execution and
state continuity.

Actual scheduled execution is now observed: GitHub Actions run `45684567794`
was created by event `schedule` at `2026-11-25T19:22:33Z`, using main source
`b0dbfe3055c3004a145d1110cbbaeb145da9c920`. The monitor job completed successfully
at `2026-11-25T19:22:51Z`. It downloaded previous state artifact `15007951242`,
then reported readiness, sign-in, entitlement, files and logout all `ok` in
4,312 ms. `alertsEnabled` and `deliveryFailed` were both false. The new artifact
`15054784485` contained zero failures, no pending event and empty sent/attempted
arrays. This closes the previously outstanding schedule-delivery criterion for
#56 without authorizing or sending additional mail.

Run receipt: https://github.com/AllureCurtain/sextant/actions/runs/45684567794

This GitHub schedule is independent of the PostgreSQL Worker's Cron Trigger.
The latter remains paused so ReleaseKit retains the account's available slot.

## Hosted recovery and workload

Passed on 2026-11-25, source revision
`bde47e9` (run `1795597052609-a3990a32a7`). Both source and restored deployments
used newly created D1/R2/KV/Worker resources. Code and authentication secrets were
uploaded in one Worker version, then liveness and authenticated readiness passed.

- Two fixture users each uploaded 512 random bytes. Eight credit writes ran at
  concurrency four, with repeated idempotency keys and cross-user/anonymous checks.
- The 14-request business sample had zero unexpected failures and four expected
  authorization denials. p50 was 448 ms; p95/max was 1,705 ms. This small smoke
  sample does not establish production throughput or capacity.
- The 24,825-byte AES-256-GCM archive contained schema, data, post-data indexes/
  triggers and two owned object copies with SHA-256 checksums. The encryption key
  was stored separately. Plaintext scratch files were removed.
- Restore into a second new resource set preserved database counts and foreign
  keys. HTTP sign-in, owned file bytes, cross-user denial, saved idempotency and
  fresh trigger-backed debits passed. Final totals: 14 credits, zero debt, eight
  ledger rows and six usage rows.
- Provisioning the restore resources through final HTTP acceptance took 71,057 ms.
  This is a measured fixture recovery time, not a production RTO or RPO.
- Both Workers, databases, buckets and KV namespaces were deleted successfully.
  Private artifacts remain only under ignored `.sextant.local/hosted-recovery/`.

Earlier attempts failed at deployment health, an import command, upload or session
checks; their newly created resources were cleaned up. Replaying the same archive
into another new D1 database passed all three import phases. The failures did not
prove archive corruption. The final drill adds bounded health/readiness waits,
safe phase/status diagnostics and atomic code/secret deployment. No production
resources were restored or overwritten.
PostgreSQL currently has local restore evidence and hosted database acceptance,
not equivalent hosted recovery evidence.
