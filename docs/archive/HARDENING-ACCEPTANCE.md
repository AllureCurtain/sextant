# Hosted hardening acceptance

Date: 2026-11-23. This report separates local regression, hosted infrastructure
observations and customer-facing provider acceptance.

## Tested deployment

Revision `84cedea28e2ffe2551f91c07a474c285bd3900ae` was deployed to the dedicated
PostgreSQL staging Workers:

- SaaS: `https://sextant-staging-postgres-saas.alluresocina.workers.dev`
- Content: `https://sextant-staging-postgres-content.alluresocina.workers.dev`

The deployment uses the existing isolated Supabase test project, Hyperdrive with
query caching disabled, private R2/KV and dedicated job/dead-letter queues.
Staging remains noindex. No production customer data was used. Hardening PRs
#46, #47, #48 and #49 are merged; their D1 and PostgreSQL CI gates passed.

## Observed results

| Check                     | Evidence                                                                                                    | Scope                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Static/unit gates         | Formatting, lint, typecheck, 104 unit tests and SaaS build passed                                           | Combined hardening source                                        |
| Real Worker integration   | 22 passed, one provider-specific skip for each database                                                     | Disposable D1 and PostgreSQL                                     |
| Full browser/auth CI      | Both provider jobs passed in PR #49                                                                         | Local Worker with isolated email/OAuth doubles                   |
| Database recovery         | Both export/restore drills passed, including credential hashes, balances, ledger triggers and file metadata | Disposable databases; PostgreSQL RLS and D1 foreign keys checked |
| Deployment                | Hosted file-state migration and Cloudflare deploy succeeded                                                 | Dedicated Supabase/Hyperdrive staging                            |
| Dependency readiness      | 20/20 HTTP 200, concurrency two; p50 472 ms, p95 2,503 ms, max 3,001 ms                                     | Client-observed database/R2/KV read probe; not capacity testing  |
| Browser registration      | Fresh fixture account reached dashboard with 10 signup credits                                              | Email verification disabled during private-mailbox phase         |
| Browser credit action     | One click reduced 10 to 9, one debit appeared in ledger and recent activity                                 | Visible hosted UI and persisted state                            |
| File upload/download      | 197-byte release-note fixture uploaded through UI and downloaded byte-identically                           | Actual browser, R2 and PostgreSQL path                           |
| Access control            | Non-admin cleanup returned 403; anonymous file download returned 401                                        | Hosted fixture user/object                                       |
| Idempotent credit retries | Twelve requests with the same key reduced balance only once                                                 | Actual hosted credit endpoint                                    |
| Queue delivery            | Filtered Worker tail observed `job_delivered` after a fixture password-reset request                        | Real Cloudflare Queue; private test-mailbox provider             |
| Scheduled maintenance     | Filtered tail observed `job_maintenance`, zero failed jobs in the observed run                              | Real hosted Cron invocation                                      |
| Missing AI provider       | Browser showed an unavailable-binding error; credits stayed unchanged                                       | AI binding absent on staging; generation not accepted            |

Only allowlisted event/status labels were retained from Worker tail. Private
credentials, outbox messages and reset URLs were not included in report artifacts.
The browser fixture files/screenshots and sanitized probe summaries remain in
ignored local acceptance storage.

## Limits and next acceptance

Cloudflare rate-limit counters are approximate and local to each location. The
12-request sequential retry and a 30-request authenticated burst did not observe
a rejection; the former proves credit idempotency, not a strict ten-request
global boundary. A separate 30-request invalid waitlist burst over 10 seconds
observed one 429 with Retry-After 60 and 29 validation failures, all through LAX.
This confirms a hosted rejection path, not a strict threshold; provider-aware
local tests separately cover limit/unavailable branches.

The private-mailbox queue observation does not prove external inbox receipt.
A subsequent run on revision `23b4ee8ea622352145a2064f06a1fd77a84acb5e` completed
real Resend delivery, actual Inbox receipt, verification and password recovery
under #22. It used a dedicated sending-only API key in the owner's existing
account and an exact recipient allowlist. Old passwords and sessions returned
401; reset-token replay returned 400. See [authentication evidence](AUTH-ACCEPTANCE.md).
The email-template escaping follow-up merged as PR #53 after 112 unit tests,
both database email suites and both full CI jobs passed. Google consent was
owner-deferred under #23 at the time of this report. It subsequently passed on
dedicated D1 staging on 2026-11-26; see [Google evidence](GOOGLE-ACCEPTANCE.md).

External alert delivery, hosted database plus object recovery, meaningful
business-load tests and successful AI generation remain unproven. There is no
claim that all backend capabilities or the owned product are complete.
The [owned-product brief](OWNED-PRODUCT.md) defines the next useful workload and
full customer journey; the [operations runbook](../OPERATIONS.md) defines launch
gates and recovery responsibilities.
