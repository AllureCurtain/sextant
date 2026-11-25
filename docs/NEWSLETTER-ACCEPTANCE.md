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
reset retry counts. A lease serializes provider calls; a newer intent is queued
behind the current attempt rather than sending conflicting requests concurrently.
Only the completed version is marked synchronized. Queue messages contain UUIDs,
not email addresses. Cron scans at most 20 due rows and recovers queue publication
failures. Responses with transient failures back off for at most six attempts.

An interrupted lease/network call has an unknown remote outcome and is stopped
for explicit reconciliation. This does not claim a transaction spanning the
provider and database. Review the actual provider state before retrying an
interrupted job. Do not run migrations or retries that may overlap an unresolved
external request. Each row is pinned to the original provider/publication/key
fingerprint; changing providers or rotating keys requires explicit migration and
reconciliation, never automatic retargeting of an old unsubscribe.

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

Pending final acceptance. `pnpm test:newsletter` and
`pnpm test:postgres:newsletter` use a fixed loopback provider double with disposable
D1/PostgreSQL Workers. They never contact Resend or Beehiiv. The test-only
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
