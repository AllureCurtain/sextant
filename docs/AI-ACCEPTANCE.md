# AI task acceptance

Issue #55 replaces synchronous inference with saved tasks and transactional credit
reservations. This report separates controlled tests from real provider evidence.

## Controlled acceptance

On 2026-11-25, D1 and PostgreSQL Worker integration suites each passed 32 tests
with one provider-specific skip. They cover owner isolation, duplicate keys and
conflicts, final-credit concurrency, failure/refund idempotency, terminal-state
immutability, queued-work recovery, expired leases and late completion fencing,
three pending tasks per user, bounded requests and retired synchronous routes.

Both D1 and PostgreSQL browser suites passed all 16 tests, including saved results after refresh,
duplicate submission charging once, and visible failed-task credit recovery.
The unit suite passed 120 tests, including queue publication failure, invalid
provider output, unavailable leases, lost successful settlement acknowledgement,
and sanitized errors. Format, lint, typecheck and the SaaS build passed.

## Hosted acceptance

Real text/image inference acceptance is pending. The opt-in `pnpm test:ai:hosted`
command checks a committed revision on dedicated, no-index staging with test
email and at most one text inference; `--image` adds one image inference. It
checks persisted results, ownership, duplicate submission and credit settlement.
Only sanitized aggregate results are written to ignored local evidence.

## Limits and sources

Each task reserves one internal credit. Success commits the reservation; failure
or expiry releases it once. An application credit does not represent a provider
invoice. Provider timeouts cannot guarantee cancellation of external compute.
One model attempt, bounded input/output, three pending tasks per user and 100
accepted tasks per rolling day are guardrails, not a production capacity claim.
See `development.md` for migration, failure recovery and staging commands.

Official provider contracts were checked on 2026-11-25:

- [Text model](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/): non-streaming object with a string `response`.
- [Image model](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/): base64 JPEG in `image`, with four diffusion steps.

Image editing, speech, captioning and search are not implemented. Real provider
availability and any hosted service charge are distinct from deterministic
fixture coverage. Hosted operational recovery remains #56.
