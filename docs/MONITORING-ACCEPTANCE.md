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
