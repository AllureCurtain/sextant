# Newsletter synchronization

## Supported configuration

`NEWSLETTER_PROVIDER=local` is the default and stores preferences without sending
mail. `resend` synchronizes Contacts with `NEWSLETTER_RESEND_API_KEY`; use a
separate newsletter account because Resend's `unsubscribed` field applies to all
Broadcasts for that contact. `beehiiv` requires `BEEHIIV_API_KEY` and
`BEEHIIV_PUBLICATION_ID`. Missing credentials, unknown providers and the retired
`mailcheap` stub fail closed. No owner notification, hardcoded sender/recipient,
newsletter broadcast or dynamic HTML is generated.

Beehiiv reactivation is requested only for an explicit subscription intent; welcome
mail is disabled. Publication double-opt-in and automation settings still belong
to the owner. A `pending`/`validating` response is not confirmed inbox receipt or
an active subscriber. Configure the provider's consent requirements before use.

## Durable intent and recovery

Subscription preference and synchronization state share the same database row.
The API returns 202/pending after durable acceptance, or 200/saved for local mode.
Both subscribe and unsubscribe are idempotent. Repeated identical requests do not
reset retry counts. Changing a preference after failure stores the new intent but
does not bypass operator reconciliation. A lease serializes provider calls; a newer intent is queued
behind the current attempt rather than sending conflicting requests concurrently.
Only the completed version is marked synchronized. Queue messages contain UUIDs,
not email addresses. Each Cron pass stops at most 20 expired leases and publishes
at most 20 due rows, recovering queue publication failures. Responses with transient failures back off for at most six attempts.

An interrupted lease/network call has an unknown remote outcome and is stopped
for explicit reconciliation. This does not claim a transaction spanning the
provider and database. Review the actual provider state before retrying an
interrupted job. Do not run migrations or retries that may overlap an unresolved
external request. Each row is pinned to the original provider/publication/key
fingerprint; changing providers or rotating keys requires explicit migration and
reconciliation, never automatic retargeting of an old unsubscribe. Migration marks
legacy rows as local with version zero; there is no bulk replay of historical
contacts. A later explicit preference can adopt the configured destination for a
legacy row. Reconcile any historical external audience separately.

Authenticated administrators can inspect at most 50 failed records through
`GET /api/admin/newsletter` and explicitly retry one through
`POST /api/admin/newsletter/:id/retry` with `{"confirmation":"RETRY"}`. Retry
requires the configured Origin and matching destination, and cannot take over
an active lease. No public endpoint lists subscribers. Local tables record only
preferences submitted through Sextant; provider-side unsubscribe webhooks and
provider dashboards remain separate authority. Repeated identical subscriptions
do not undo later remote unsubscribes. A future explicit local unsubscribe/subscribe
pair represents renewed intent; verify deployment consent requirements.

The independent content form uses `PUBLIC_SAAS_SITE_URL`. CORS is scoped to the two
public, cookie-free newsletter endpoints. The UI distinguishes saved preferences
from pending synchronization and does not promise that mail was delivered.

## Validation

Validated on 2026-11-25 against the implementation integrated with administrator
management (base revision `6b20149`, with the final test/schema/doc corrections).

- Formatting, lint, typecheck, both application builds and 130 unit tests passed.
- Both databases passed all six provider fault tests: normalized/repeated intent,
  unsubscribe during a held call, bounded failures and retries, destination drift,
  network interruption, expired leases and scheduled recovery of unpublished work.
  D1 run: `1795600075942-d1-integration-a8ed97`; PostgreSQL run:
  `1795599954240-postgres-integration-1f1e26`.
- Both full integration suites passed 42 tests, with six intentional skips:
  five remote-newsletter tests run separately above and one opt-in provider suite.
  D1 run: `1795600280183-d1-integration-a980d9`; PostgreSQL run:
  `1795600436216-postgres-integration-1f2bcc`.
- Each browser suite passed 20 tests, including the actual cross-origin content
  form, account isolation, deletion, administrator workflow and existing billing/AI.
  D1 run: `1795600468808-d1-e2e-2bf555`; PostgreSQL run:
  `1795600874677-postgres-e2e-6c18c8`.
  Two earlier PostgreSQL attempts each passed 19 tests and timed out waiting for
  the content homepage's `load` event before business interaction. The shared
  signup fixture now blocks optional external font delivery and waits for DOM
  readiness; assertions still exercise the actual application.

`pnpm test:newsletter` and `pnpm test:postgres:newsletter` run in CI and use a fixed
loopback provider double with disposable D1/PostgreSQL Workers. They never
contact Resend or Beehiiv. Unit contracts also cover Beehiiv confirmation states,
configuration loss and rotated credentials. The test-only
`NEWSLETTER_TEST_BASE_URL` is rejected outside the loopback test environment.
No live subscriber contacts, broadcasts or additional emails were authorized or
created during this change. Real provider acceptance remains opt-in on explicitly
designated test resources and must be recorded separately from these contract tests.

## Official contracts checked on 2026-11-25

- Resend: https://resend.com/docs/api-reference/contacts/create-contact
- Resend: https://resend.com/docs/api-reference/contacts/update-contact
- Beehiiv: https://developers.beehiiv.com/api-reference/subscriptions/create
- Beehiiv: https://developers.beehiiv.com/api-reference/subscriptions/get-by-email
- Beehiiv: https://developers.beehiiv.com/api-reference/subscriptions/put

Resend uses PATCH by URL-encoded email, creating a missing contact only for a
subscription. Missing contacts already satisfy unsubscribe. Beehiiv uses POST
for explicit subscription/reactivation, lookup by encoded email, and PUT with
`unsubscribe: true` for cancellation. Success payloads are validated; provider
error bodies and credentials are excluded from application logs.

## Queue timing regression follow-up (#69)

Main CI run `45593712061` stopped deployment because the D1 lease test required
observing a transient `pending` state even when the queued unsubscribe had already
reached `synced/unsubscribed`. The other five newsletter fault tests and the
PostgreSQL job passed. The follow-up asserts that the newer preference retains
the held lease/version, then accepts pending or already-synchronized progress and
still requires the final remote unsubscribe. It does not extend timeouts or ignore
failures. Both corrected fault suites passed all six tests: D1 run
`1795602405065-d1-integration-c71408` and PostgreSQL run
`1795602530482-postgres-integration-905d30`. Formatting, lint, typecheck and 130
unit tests passed. The focused PR must pass complete CI before merge.
