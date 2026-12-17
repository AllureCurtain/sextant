# Reset-mail acceptance investigation (#251)

The original PostgreSQL CI failure (run 46642546538) timed out on the private reset
mailbox in the enumeration/expiry case. Its summary artifact did not retain
outbox state or Worker logs, so it cannot establish a request, enqueue or delivery
cause. It remains distinct from the reproduced callback isolation defect below.

## Callback isolation

An eight-fold repetition on December 1 produced 18 auth 429 responses and eight
reset callback failures. Verification/reset GETs did not use the isolated visitor
header already used by POST helpers, and therefore shared one local rate bucket.
Those GETs now use isolated headers as well. Login and reset callback statuses
are checked before interpreting their results. No rate control is disabled.

The same 32 API cases and two browser cases then passed on PostgreSQL and D1.
Private evidence under `.sextant.local/test-runs/`:

- `1796133016137-postgres-auth-email-047b12`: callback collision, eight failures.
- `1796133499782-postgres-auth-email-cca30f`: isolated callbacks, 32 API / two browser passes.
- `1796134487279-d1-auth-email-711c01`: isolated callbacks, 32 API / two browser passes.

Use `pnpm test:auth:email --repeat-email` or
`pnpm test:postgres:email --repeat-email` for the bounded eight-fold check.
Run runtime suites sequentially; they share fixture ports.

## Delivery evidence

The enumeration test now requires a 200 response before comparing existing and
absent accounts. A rejected pair can no longer pass solely because both responses
are identical. On mailbox timeout, diagnostics retain matching private outbox
status, attempt count and age, without recipient, token, URL or message content.
Non-success POST diagnostics include only the authored endpoint and status.
The existing CI summary artifact now retains fixed mail event counts and numeric
auth status counts from the private Worker log; raw logs are not uploaded.
The normal mailbox polling duration is unchanged. Expiry, replay, old password,
session revocation, callback origin and generic enumeration assertions remain.

Later green runs are not a substitute for the missing original delivery evidence.

## December 13 current baseline

On December 13, `pnpm test:postgres:email --repeat-email` and
`pnpm test:auth:email --repeat-email` each passed with 32 API cases and two browser
cases. Their sanitized summaries each recorded 84 `job_delivered` events. The
PostgreSQL result is retained at
`.sextant.local/test-runs/1797170385222-postgres-auth-email-76f6ac/result.json`.
The final PostgreSQL rerun is at
`.sextant.local/test-runs/1797176511726-postgres-auth-email-9cdc17/result.json`,
and the D1 run is at
`.sextant.local/test-runs/1797176654931-d1-auth-email-bb01d5/result.json`.

Mailbox timeout evidence is now included in the per-run summary. It is limited to
mail kind, request status, and matching outbox status, attempts and age. A focused
unit test simulates a matched job becoming payload-free after delivery and checks
that unrelated jobs, private mailbox values and malformed trailing records do not
enter the summary. These local fixture runs do not test Resend or external inbox
delivery. The original failure did not retain delivery evidence, so its cause
remains unproven.
