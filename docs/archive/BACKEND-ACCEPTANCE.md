# Backend acceptance ledger

Date: November 26, 2026. This ledger describes the reusable Sextant backend and
its first product, ReleaseKit. It separates executable regression coverage from
hosted provider observations. Feature completeness is not a production capacity
or commercial launch claim.

The owner's existing-defaults audit is recorded in
[default integration acceptance](DEFAULT-INTEGRATION-ACCEPTANCE.md). It prioritizes
usable configuration and complete business flows over additional providers.

## Executable contracts

| Area                                 | Covered behavior                                                                                                                                                                       | Evidence                                                                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Authentication and account lifecycle | Session/API-key ownership, ban/deletion guards, verification/recovery, stale session rejection and owner-scoped administration                                                         | Integration, controlled email/Google and browser suites on D1 and PostgreSQL; [hosted email evidence](AUTH-ACCEPTANCE.md)     |
| Payments and integer accounting      | Server-owned prices, signed/deduplicated events, concurrent debits, renewal/cancellation, refunds/debt and rollback/retry                                                              | `tests/integration/payments.test.ts`, both database CI jobs                                                                   |
| Recurring checkout                   | Distinct keys share one unresolved order; aliases retain replay identity; failed creation resumes; expired sessions reconcile; completed/unpaid/paused subscriptions block replacement | #130 / PR #133, provider unit tests and migration fixtures; independent product port AllureCurtain/releasekit#14              |
| Durable AI                           | One reservation/claim/settlement, rejected output refunds, owner isolation, input erasure, lease expiry and scheduled recovery                                                         | `tests/integration/generations.test.ts`, `apps/saas/src/server/generations.test.ts`                                           |
| Queued account permissions           | Missing/deleting/banned owners cannot start inference; expired bans remain usable; account-read failure fails safely                                                                   | #129 / PR #131 and ReleaseKit PR #12                                                                                          |
| Private files                        | Owner-only access, atomic quota checks, cleanup/recovery, pagination and configured upload policy                                                                                      | Integration and dedicated storage-policy CI suites                                                                            |
| Background operations                | Durable email/newsletter jobs, retry/lease handling, readiness, payment alert configuration and settlement coupling                                                                    | Integration and dedicated newsletter/payment-alert configuration suites; [hosted operations](HOSTED-OPERATIONS-ACCEPTANCE.md) |
| Database lifecycle                   | Legacy balance preservation, safe migration replay, checkout alias backfill/deleted-owner retention, PostgreSQL RLS and disposable backup/restore                                      | Both migration suites and both CI recovery drills; [database acceptance](DATABASE-ACCEPTANCE.md)                              |

The owner-check change passed full public CI at Sextant `a352cab` (run
`45734692424`) and ReleaseKit `71b148f` (run `45734693504`) before merging.
These jobs include integration, browser, controlled provider and recovery checks.
Optional fixtures skipped by the base integration suite run in their dedicated
CI steps; their base-suite skips are not external provider acceptance.

## Transient generation storage failure

A prior ReleaseKit browser run logged `generation_storage_unavailable` and timed
out; an unchanged rerun passed. The original root cause remains unconfirmed.
Issue #132 adds deterministic fault injection to verify the intended recovery:

1. Insert a reserved, unpublished task and reject its transition to running with
   a test-only database trigger. Invoke the real Worker's scheduled handler.
2. Observe the consumer's storage-failure event. Confirm zero provider calls,
   zero attempts, one reservation, no commit/refund/usage and unchanged balance.
3. Remove the fault and invoke maintenance again. The same task succeeds with
   exactly one provider call, one committed credit, one usage row and erased input.
4. Invoke maintenance once more and confirm the terminal state remains unchanged.

Unit coverage checks that the failed claim requests a 60-second queue retry
without acknowledging the message. If settlement and its follow-up read both
fail, redelivery cannot obtain a second running lease or call the provider again.
Existing tests cover lost acknowledgement of a successful commit and expired
leases. These cases prove bounded recovery behavior, not the cause of the
original incident or cancellation of an already-running provider call.

Run the standard fast gates, `pnpm test:integration` and `pnpm test:postgres` to
repeat the controlled coverage. Faults and provider doubles exist only in test
processes; no deployed database trigger or external AI/payment call is needed.

## Hosted evidence and remaining gates

- Template verification/password recovery reached an actual inbox under #22.
  ReleaseKit still uses its private test mailbox; its real sender/recovery
  acceptance remains a product launch gate.
- Two explicitly authorized monitor messages reached the inbox under #56.
  Ongoing email alerts remain disabled. No additional mail is authorized by this ledger.
- Real Workers AI and Stripe sandbox product journeys are recorded in
  [ReleaseKit adoption](RELEASEKIT-ADOPTION.md) and its independent acceptance
  report. They do not establish model factuality, recurring usage or revenue.
- Real owner Google consent, verified sessions, logout protection and repeat
  login passed on dedicated D1 staging under #23 on 2026-11-26; see
  [Google evidence](GOOGLE-ACCEPTANCE.md). ReleaseKit and new product deployments
  still need their own client/callback acceptance if offering Google sign-in.
- Hosted D1/R2 restore and a small business workload passed. PostgreSQL has
  local restore evidence plus hosted database acceptance, not an equivalent
  hosted restore drill. No production load, RTO or RPO promise is established.
- The PostgreSQL staging Worker recovery Cron remains paused by the owner's
  decision so ReleaseKit can use the schedule slot. The independent GitHub
  monitor is separate and has observed scheduled execution.
- Live billing, production secrets/domain, support/retention arrangements and
  invited-user validation require a product-specific launch decision. Current
  checkout tests make no real payment and exercise no new external email.

Before declaring a deployment current, check its revision and authenticated
readiness separately from repository merge/CI status. Checkout migrations do
not merge or cancel historical duplicate provider sessions; reconcile those
accounts explicitly if any exist.

## Independent product backend acceptance — 2026-11-26

Issues #140–#145 add shared plan entitlements, explicit live/test payment mode,
validated configurable catalogs and monthly/yearly terms, isolated deployment
profiles, enforced capabilities and business navigation. Three independent
products passed clean install/migration/builds, 333 unit contracts, both database
adapters and configured browser/authentication journeys. Real update/resume and
offline profile plans preserved product choices and paused Cron. See
[portability acceptance](PORTABILITY-ACCEPTANCE.md) for exact revisions, original
failures, successful receipts and the distinction from hosted provider acceptance.

The public TanStarter homepage was checked again on 2026-11-26. Functional
benchmark scope remains the common SaaS/adoption capabilities; existing provider
and architecture differences are intentional and are not described as full
external-provider parity.
