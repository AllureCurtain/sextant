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
remain disabled. The independent scheduled workflow's hosted run is pending;
local execution and inbox receipt do not establish that schedule's acceptance.

## Hosted recovery and workload

Pending execution. Do not infer completion from the new script or local tests.
The planned drill uses new D1/R2 resources, encrypted export/copy, isolated restore,
post-restore HTTP login/checksum/credits, cleanup and a bounded concurrent workload.
PostgreSQL currently has local restore evidence and hosted database acceptance,
not equivalent hosted recovery evidence.
