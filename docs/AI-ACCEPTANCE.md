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

On 2026-11-25 at 07:34 UTC, dedicated PostgreSQL staging passed real Workers AI
text and image acceptance at source revision
`c9bfd1ee57b039f1108ffe2aeb71ff288f941a16`. The final PR rebases the same runtime
changes onto the roadmap documentation merge; subsequent changes here record
this evidence. No paid-plan upgrade was made.

| Check                                   | Text           | Image                     |
| --------------------------------------- | -------------- | ------------------------- |
| Real inference and persisted output     | Passed         | Passed (owned JPEG in R2) |
| Repeated requests / actual reservations | 3 / 1          | 3 / 1                     |
| Committed internal credits              | 1              | 1                         |
| Cross-user task access rejected         | Passed         | Passed                    |
| Cross-user result-file access rejected  | Not applicable | Passed                    |
| Observed poll/result-check elapsed time | 8.721 s        | 29.115 s                  |

These elapsed times include polling and verification, not an inference benchmark.
The run created two fixture accounts and two successful model tasks. An encrypted
public/drizzle schema export was taken before applying the staging migration;
decryption and the archive index were verified. Both local database recovery
drills also passed. A hosted restore and R2 backup remain separate work in #56.

The opt-in `pnpm test:ai:hosted` command checks a committed revision on dedicated,
no-index staging with test email and at most one text inference; `--image` adds
one image inference. Only sanitized aggregate results are written to ignored
local evidence. Fixture accounts/results remain in the dedicated environment.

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
