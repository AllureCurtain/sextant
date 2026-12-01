# Signup and browser visitor isolation

Issue #225 records two different intermittent symptoms. This repair establishes
and fixes the second-account session cause and the signup route readiness race.
Historical CI traces were not retained, so the controlled navigation reproduction
does not establish the precise network timing of those historical runs.

## Reproduced session failure

On 2026-12-01, the unchanged four signup/checkout journeys passed 12 repetitions
with three workers. A controlled experiment then registered the second account,
exhausted the default visitor's auth bucket with a separate untagged browser
context, and navigated that second account to the first visitor's order URL.
`/api/auth/get-session` returned 429 and the dashboard redirected to login,
reproducing the recorded symptom. The other three journeys passed.

The test's `beforeEach` tags only Playwright's provided context. A context created
with `browser.newContext()` does not inherit that header and shares the default
local visitor bucket with other untagged requests. The repair gives the second
context its own test visitor header, checks that its session response is 200 and
belongs to the second account, then retains the cross-account order rejection.
The focused mode deliberately exhausts the default bucket before this check.
Both contexts close in `finally` blocks. Production rate limits, application auth
and session code are unchanged.

## Navigation evidence

The signup helper now waits for the exact signup URL and records navigation/auth
response paths and statuses on failure. It excludes query strings, request and
response bodies, cookies, headers and identity values. No retry, timeout or
security assertion was relaxed. Neither the historical CI artifact nor the
available logs establish why the signup button was absent. These diagnostics
make a future recurrence actionable; they are not a claimed causal fix.

## Validation

- D1 focused fault-injection run: 12 passed, one worker, three repetitions.
- PostgreSQL focused fault-injection run: 12 passed, one worker, three repetitions.
- Full D1 browser suite: 55 passed, 27 configuration-dependent skips.
- Full PostgreSQL browser suite: 55 passed, 27 configuration-dependent skips.
- Formatting, lint, boundaries, type checks and 484 unit tests passed. Lint retains
  two pre-existing warnings in `generations.test.ts` and `server-cache.ts`.

Private evidence remains under `.sextant.local/test-runs/`:

| Run                                 | Evidence                                           |
| ----------------------------------- | -------------------------------------------------- |
| `1796123419152-d1-e2e-30d58b`       | Unchanged baseline, 12 passing journeys            |
| `1796123679409-d1-e2e-3786de`       | Default-bucket collision reproduces login redirect |
| `1796123789796-d1-e2e-000c94`       | Fixed D1 focused run, 12 passed                    |
| `1796124055649-d1-e2e-ec079a`       | Full D1 run, 55 passed / 27 skipped                |
| `1796124308585-postgres-e2e-ea1f66` | Fixed PostgreSQL focused run, 12 passed            |

Full PostgreSQL run: `1796124434118-postgres-e2e-77ee45`.

Use `pnpm test:e2e --business-auth` or
`pnpm test:postgres:e2e --business-auth` to repeat the bounded fault-injection
check. Keep runtime suites sequential because their fixture ports are shared.

## Delayed signup component acceptance (#225)

A controlled 6500 ms delay on the signup component chunk reproduced the missing
Create account button on December 1: the URL already said `/signup`, while the
route component had not mounted. The old enabled assertion exhausted its normal
5000 ms assertion budget. Delaying all signup imports before hydration instead
produced a disabled SSR button; that is a distinct symptom and is retained as a
separate experiment.

The shared fixture now waits for the named signup form field to mount within the
existing action/navigation budget before making its unchanged enabled assertion.
The focused test uses that same helper, delays only the component chunk, completes
registration and checks the initial ten credits. This separates route navigation
from form interaction without global timeout or retry changes. No production
application, auth, or rate-limit behavior changed.

Private controlled evidence: `1796134274917-d1-e2e-b94a22` reproduces the absent
button; `1796134387662-d1-e2e-d5b005` passes the repaired helper and full signup.
The earlier startup experiment is `1796134170061-d1-e2e-d71d37`. The existing
session-isolation and cross-account rejection coverage remains in the full suite.

The focused PostgreSQL journey also passed at
`1796134676855-postgres-e2e-73a63d`. The full D1 and PostgreSQL suites retain the
new delayed-component regression alongside the business journeys in CI.
