# Owned product: ReleaseKit working brief

Status: provisional product direction, ready for implementation planning.
Date: 2026-11-23. Owner: Sextant project owner. The working name is not a cleared
brand or a registered domain. No demand, revenue or market share is claimed.

## Decision and alternatives

Build a small English-language release communication tool for solo developers:
turn a reviewed changelog or pasted update notes into an editable release note,
a customer email draft and two social post drafts. Use Sextant's own next release
as the first real input, and publish the reviewed output through our existing
channels manually. The product succeeds when someone uses the result, not when
an API returns 200.

| Concept                   | Useful outcome                                | Delivery effort                                         | Operating exposure                         | Template coverage                                                    |
| ------------------------- | --------------------------------------------- | ------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------- |
| Release communication kit | Ready-to-edit launch material from one update | Small text pipeline, structured editing, saved versions | Bounded text generation and storage        | Content acquisition, auth, files, jobs, credits, checkout, recovery  |
| CSV cleanup workspace     | Clean CSV plus a reproducible change report   | Moderate parser/encoding and formula-export handling    | Low compute; potentially sensitive uploads | Strong files/jobs coverage; less representative AI billing           |
| Podcast show-note tool    | Notes and chapters from an audio recording    | Larger uploads, transcription and media processing      | Higher cost and longer jobs                | Broad coverage, but adds infrastructure before foundation acceptance |

Select the release kit because we already produce its source material and can
judge factual correctness directly. These are engineering estimates, not a
market survey. The strongest risk is that users find a chat tool sufficient.
Saved product context, source-linked claims and reusable edits must justify a
separate workflow.

Official sources checked on 2026-11-23:

- Released describes release notes derived from Jira work. This establishes an
  existing category, not demand for our version: https://www.released.so/
- Headway offers public changelogs, an in-product widget and a Markdown editor:
  https://www.headwayapp.co/
- Keep a Changelog separates user-facing notable changes from raw commit logs:
  https://keepachangelog.com/en/1.1.0/

Our first scope is a portable content pack for a developer who already keeps
notes. Do not build a competing Jira integration, notification widget or public
roadmap in this milestone. Price and conversion assumptions need direct testing.

## First user and promise

A solo developer has shipped three improvements and two fixes but has not told
users. They have a Markdown file and five minutes. They want accurate English
copy for their changelog, customer update and launch posts without connecting
a repository or granting publishing access.

Promise: "Turn your product update into a clear release kit you can review and
export." English UI and English output first. Source notes can be pasted or
uploaded as UTF-8 `.md`/`.txt`, capped at 100 KiB and 20,000 characters. Raw HTML
is never executed. Treat source text as untrusted data, including instructions
embedded in it. No automatic emails or social publishing.

## MVP behavior

1. A focused Astro landing page shows one complete source-to-output example and
   three useful guides: writing release notes, announcing bug fixes, and a
   customer product-update email template. Use hand-edited material first.
2. Better Auth registration, verification and recovery lead to an empty workspace
   with an explicit first action. A sample source is available before signup.
3. Create a project with product name, audience, voice and public product URL.
   Paste/upload source and choose which release section to use. Do not fetch
   arbitrary URLs or require GitHub access in the MVP.
4. Show source selection, exact credit cost and an explicit Generate button. A
   durable task shows queued/running/complete/failed, survives refresh and never
   creates a second charge from a repeated click or network retry.
5. Present editable release notes, email subject/body and two social drafts. Map
   generated claims to source item IDs. Mark unsupported claims for review; no
   invented metrics, testimonials, customer names or delivery dates.
6. Save versions and export Markdown/text. Return later to edit or download the
   same result. User B cannot enumerate or access user A's projects or objects.
7. Start with three successful free generations. Use a sandbox-only trial pack
   of 20 generation credits for USD 5 (500 cents) while validating economics.
   This is a test hypothesis, not a launch price or a change to template pricing.
8. Failed or abandoned generation releases its reserved credit exactly once.
   Editing/exporting an existing result is free. Deleting a project removes its
   visible data and schedules recoverable object cleanup.

Do not add teams, subscriptions, an agent framework, multiple models, a public
API, scheduled publishing, rich media or more payment providers in the first
product. Add these only for an observed user need.

## Implementation boundary

Sextant stays a reusable two-app template. Create a separate product repository
from an identified green Sextant revision. Product brand, pricing, guides and
release-domain code belong there. Fix generic infrastructure defects in Sextant
first, then port the reviewed change. Give the product independent Worker,
Supabase/Hyperdrive or D1, R2, KV, queues, auth secrets and Stripe test resources.
Existing dedicated staging remains a template acceptance environment.

Use the existing typed store boundary and keep D1/PostgreSQL parity. The email
queue is purpose-built for mail; it is not a generation workflow engine. Extend
generic job contracts in a separate issue or add a product-owned generation
queue with explicit leases, expiry, retry and compensation. Do not pass arbitrary
provider payloads through the email job type.

Proposed records: `project`, `release_source`, `generation_job`, `release_version`,
`generation_reservation`. Every row has an owner, and mutations are scoped on
the server. Job identity is a unique `(owner_id, idempotency_key)`; duplicate keys
with different source/config hashes return 409. Record model/prompt versions and
measured usage, excluding raw private source from logs.

Existing immediate credit debit is insufficient for asynchronous paid work:
add atomic reserve/commit/release with unique ledger keys, reconcile jobs whose
provider succeeded but persistence failed, and set a maximum execution cost.
Exactly-once delivery to an external model is not assumed. Prefer provider
idempotency where supported; bound retries and reconcile ambiguous attempts.

Draft API contract (Zod schemas and route table must precede handlers):

| Method/path                        | Input/result                             | Authorization/invariant                         |
| ---------------------------------- | ---------------------------------------- | ----------------------------------------------- |
| POST /api/projects                 | Validated name/audience/voice; project   | Owner session                                   |
| GET /api/projects                  | Cursor page                              | Owner-scoped only                               |
| POST /api/projects/:id/sources     | Bounded text or owned file ID; source    | Verify project and file ownership               |
| POST /api/projects/:id/generations | Source ID, formats, idempotency key; job | Atomic credit reservation                       |
| GET /api/generations/:id           | State, version ID or safe failure        | Owner session; no private provider errors       |
| PATCH /api/releases/:id            | Edited fields and expected version       | Optimistic concurrency                          |
| GET /api/releases/:id/export       | Markdown or text                         | Owner session; attachment headers               |
| DELETE /api/projects/:id           | Accepted cleanup state                   | Reject/settle active generation before deletion |

## Realistic user acceptance

Use a new browser user journey with a real inbox after provider setup. Record
observations and timings without exposing tokens or mailbox content. Keep API
fault injection separate from ordinary visible user behavior.

| Journey          | Required observation                                                                | Failure means                         |
| ---------------- | ----------------------------------------------------------------------------------- | ------------------------------------- |
| Discover         | Guide CTA reaches the right product and sample explains the outcome                 | Acquisition experience is unfinished  |
| Register         | Real verification email arrives, account verifies, login persists after refresh     | Provider/auth acceptance missing      |
| First value      | Our real release notes produce one edited pack in under five minutes                | Product workflow needs simplification |
| Quality          | Each claim is supported by a source item; owner can correct and save                | Generation is not ready for users     |
| Persistence      | Logout/login on another session retains exact saved edits and export                | Storage/versioning defect             |
| Isolation        | A second account receives 404 for guessed project/file/job IDs                      | Release-blocking authorization defect |
| Retry            | Double click and interrupted network create one logical job/charge                  | Release-blocking billing defect       |
| Failure          | Provider error surfaces a helpful retry and releases credits exactly once           | Compensation defect                   |
| Exhaustion       | No remaining credits explains purchase; existing exports still work                 | Entitlement UX defect                 |
| Payment          | Real Stripe sandbox checkout grants credits once despite event replay               | Payment lifecycle defect              |
| Recovery         | Real reset email changes password and invalidates old credentials                   | Recovery incomplete                   |
| Refund/support   | Test refund updates credit/debt policy consistently; safe request ID helps support  | Operations incomplete                 |
| Deletion/restore | Deleted project disappears; isolated restore recovers retained fixtures and objects | Data lifecycle incomplete             |

First acceptance must use our own actual next Sextant release. Compare the saved
pack against the reviewed PR changes, edit it, export it and retain a sanitized
before/after example. Do not label automation against template sample data as
completed product acceptance.

## Build phases and release gates

| Phase                | Deliverable                                                              | Exit evidence                                                                         |
| -------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| A: foundation        | Finish backend hardening and template staging checks                     | Green D1/PG CI, real queue/cron/storage/readiness evidence, documented external gates |
| B: product skeleton  | Independent repo/resources; focused content pages and owned project CRUD | Browser onboarding, source upload and two-user isolation                              |
| C: useful generation | One provider, typed output, durable jobs and credit reservation          | Real source produces reviewed/exported pack; retries/failures do not overcharge       |
| D: owner acceptance  | Owner acts as customer through the full matrix above                     | Every required journey has observed evidence                                          |
| E: invited pilot     | Five consenting developers test their own updates                        | At least three export a usable pack; record editing/time/cost and whether they return |

Provisional pilot success criteria: at least four of five can finish unassisted,
three export a result they judge usable, and two return for a second release.
These are decisions to test, not promised conversion rates. If source accuracy
or repeated usage fails, improve or change the concept before adding features.

Measure signup-to-first-export, completion/abandonment, correction rate, time to
first value, provider cost per successful pack and support failures. Before live
billing, demonstrate the chosen price covers model cost, storage, payment fees
and refunds with measured usage and agreed margin. Do not infer this from free
tier quotas.

Template email delivery/recovery passed on 2026-11-23; see
[authentication acceptance](AUTH-ACCEPTANCE.md). The product must repeat it with
its own deployment and sender.

Remaining launch gates: product email delivery/recovery, owner Google
consent if offered, selected model credentials and cost ceiling, external alert
receipt, hosted database plus R2 recovery, actual business-load test, final brand
and domain, product-specific privacy/retention/support policy and explicit live
payment activation. A functioning template does not automatically pass these.
