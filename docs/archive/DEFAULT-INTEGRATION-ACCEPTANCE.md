# Existing default integration acceptance

Reviewed on 2026-11-26. The owner prioritizes correctness and usability of existing
defaults. Additional payment/database/AI/storage providers are outside this audit.
TanStarter remains a functional reference, not a provider-count requirement.

## Evidence and scope

The baseline main revision `916f7ffcf7ee4ddb869261df7361f666a6ac2a82` passed public
CI run `45771626395`, including D1/PostgreSQL business, browser, authentication,
migration and recovery suites. These are controlled regressions; hosted receipts
below retain their original revisions and dates.

| Default area          | Existing evidence                                                                                                                          | Boundary                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| D1 / PostgreSQL       | Shared actual-Worker contracts; hosted Supabase/Hyperdrive in [database acceptance](DATABASE-ACCEPTANCE.md)                                | New database hosts and D1-to-PostgreSQL data transfer are not implied                    |
| Better Auth           | [Real email verification/recovery](AUTH-ACCEPTANCE.md), [owner Google consent](GOOGLE-ACCEPTANCE.md), controlled lifecycle/ownership tests | Each product registers its own OAuth callback and sender                                 |
| Stripe                | [Hosted sandbox lifecycle](PHASE-ONE-ACCEPTANCE.md), signed/deduplicated settlement/refund tests, configuration guards below               | No live charge or production merchant acceptance                                         |
| R2 and jobs           | [Hardening](HARDENING-ACCEPTANCE.md), ownership/quota tests, durable mail/queue failure recovery                                           | A binding/configuration check alone cannot prove remote delivery                         |
| Recovery and KV       | [Hosted recovery and alerts](HOSTED-OPERATIONS-ACCEPTANCE.md), [idle cursor fix](../OPERATIONS.md#kv-usage)                                | PostgreSQL hosted restore and production backup schedules remain deployment-specific     |
| Workers AI            | [Hosted inference receipts](AI-ACCEPTANCE.md), durable reservation/refund and owner checks                                                 | Funded web search and model output quality are separate from core inference availability |
| Optional integrations | Existing newsletter, analytics, payment-alert and chat contracts                                                                           | Controlled provider tests are not real delivery/dashboard/workspace acceptance           |

Read-only hosted health/config/product probes in this audit returned 200 for all
three existing SaaS deployments. The public preview reported revision `916f7ff`
and billing unavailable. D1 staging reported `2456858`, configured billing and
Google; PostgreSQL staging reported `465a45a`, configured billing without Google.
These probes did not exercise checkout, send mail, change secrets, alter OAuth or
resume paused Crons. Older staging revisions are not evidence for new code.

## Reproduced defects and fixes

- **#152:** copying `.dev.vars.example` selected unknown providers because optional
  empty strings were not treated as defaults. Regression tests reproduce that
  actual file, preserve explicit disabling/invalid-value rejection and ensure
  pending mail cannot silently change providers. The Worker harness now exercises
  empty payment/newsletter/analytics selectors. Both D1 and PostgreSQL passed
  98 integration tests (8 environment-specific skips each); 337 units and the
  format/lint/type/build gates passed. Two existing lint warnings remain.
- **#153:** an API key could advertise checkout without the webhook signing
  configuration needed for fulfillment. The same guard now controls public
  availability and direct checkout before order/customer/provider writes. Six
  dedicated Worker configurations (missing webhook, unknown provider, configured;
  each on D1/PostgreSQL) verify rejection without side effects and valid signed
  settlement/replay. API-key/mode, malformed secret and endpoint restrictions
  have unit coverage. An initial positive-fixture assertion incorrectly treated
  the double's receipt object as an array; correcting the assertion passed.
  Pricing also consumes the availability flag: unavailable integration or price
  configuration disables paid actions while preserving free signup. Dedicated
  browser cases cover unavailable integration, missing prices and configured buttons.

The combined fixes passed 344 unit tests, formatting, lint, typecheck and the SaaS
build. Final public CI checks on the PRs cover both database adapters and browser
journeys. The local configured/misconfigured checks use isolated provider doubles,
not live Stripe requests or external email.

Configuration readiness validates required local settings. It cannot prove that
an API key or signing secret belongs to the intended provider account/endpoint.
Use the existing sandbox acceptance for every new deployment, and separately
verify production domains, sender/callback setup, backups and authorized live
billing before accepting real customers. No extra provider integration is needed
to complete that path.
