# Scheduled monitoring acceptance — December 1, 2026

The workflow is active and repository opt-in remains enabled. The November 29
actor-recovery repair (#217 / PR #219) has real `schedule` executions, including:

| Run         | Created at (UTC)    | Result  |
| ----------- | ------------------- | ------- |
| 46267673477 | 2026-11-29 13:28:57 | success |
| 46312181667 | 2026-11-29 21:26:43 | success |
| 46343783352 | 2026-11-30 02:55:02 | success |
| 46427623745 | 2026-11-30 13:21:46 | success |
| 46572484959 | 2026-12-01 03:59:26 | success |

The latest run executed the staging dependency/synthetic-account probe, rather
than skipping its job. This establishes resumed scheduling and successful probes
at those times. It does not establish uninterrupted monitoring or a 15-minute
interval: the last observed gap is 14 hours, 37 minutes, 40 seconds. Cron requests
four executions per hour, but the observed service does not deliver that cadence.

No application outage, notification delivery, or root cause for the schedule gaps
can be inferred from absent executions. Keep #217 open for cadence investigation
and distinguish this from the already accepted actor-recovery code. Existing
GitHub Support ticket 5073299 is the escalation record. A reliable outage-detection
SLA requires an independently monitored scheduler with an explicitly accepted
alert policy; this review does not provision one or enable outgoing email.

The investigation preserves existing cron, opt-in, credentials, serialized state,
notification budgets, and the two historical cancellation failures. It does not
repeat provider configuration changes without evidence.

## Dedicated Cloudflare monitor rollout — December 1 (#217)

The owner selected a separate Cloudflare monitoring Worker after reviewing the
shared failure domain. `packages/monitor` uses a single SQLite Durable Object
alarm, no Cron slot, the existing five read-only probes, a separate control
credential, and bounded safe history. Alert delivery stays disabled. This does
not provide independent coverage of a Cloudflare-wide outage.

The initial deployment's two alarm receipts failed immediately. The reused Node
probe requested `redirect: "error"`, which the deployed Worker compatibility
mode did not support. The probe now uses `manual` and explicitly rejects redirect
responses; sensitive credentials are never forwarded to a redirect destination.
A hosted manual check subsequently passed readiness, sign-in, entitlement, files
and logout. The failed receipts are retained and the manual success does not
count as cadence acceptance. Three scheduled receipts spanning two full intervals
are required for closure; the final sanitized receipts are recorded in issue
#217 before this change merges. The first healthy scheduled receipt arrived at
14:30:00 UTC on December 1 and completed all five checks in 4969 ms.

Local verification includes unauthorized controls, duplicate starts, duplicate
alarm delivery, restart, probe failure, bounded history, stop and manual checks
that cannot alter scheduled history. Async alert-budget persistence is awaited
before the provider request. All 496 unit tests and required checks passed.

The merged workflow retains manual dispatch and removes the unreliable GitHub
schedule. The Cloudflare Worker is the primary scheduler. Completion is gated on
actual healthy alarm receipts, not the manual probe or local timer tests.
