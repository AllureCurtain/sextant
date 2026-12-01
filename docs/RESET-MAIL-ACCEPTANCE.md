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
