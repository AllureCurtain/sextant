# Optional PostHog product analytics

PostHog is disabled by default. Keep operational Cloudflare Analytics Engine
separate from consent-controlled conversion analytics. Select exactly one browser
provider per application. No SDK, autocapture, session replay, form text, prompt,
email, name or arbitrary query parameter is sent by this integration.

## Configure

Apply the new D1/PostgreSQL migrations before enabling the service. In content
build variables use `PUBLIC_BROWSER_ANALYTICS_PROVIDER=posthog`,
`PUBLIC_POSTHOG_PROJECT_TOKEN` and `PUBLIC_POSTHOG_HOST`. In SaaS build variables
use the equivalent `VITE_` names. The token is the public project ingestion token,
not a personal API key. The default host is `https://us.i.posthog.com`; choose
`https://eu.i.posthog.com` or your HTTPS self-hosted origin for the actual project.
Configure the same project and region across both apps and server events.

In Worker variables set `POSTHOG_ENABLED=true`, `POSTHOG_PROJECT_TOKEN` and
`POSTHOG_HOST`. Keep development disabled unless deliberately using a test project
and the existing `*_ANALYTICS_IN_DEVELOPMENT=true` opt-in. A controlled receiver
uses `POSTHOG_TEST_BASE_URL` only with `APP_ENV=test` and loopback HTTP.

The browser preference control appears on both applications when PostHog is
selected. Allowing analytics creates a random anonymous ID and a first-party
consent cookie; choosing off clears it. Preferences expire after 180 days.
Authenticated preferences are saved per account in the selected database and
checked before server delivery. Revocation pauses local capture immediately; if
saving the server preference fails the control reports failure and asks for a
retry. Previously delivered events are not erased by revocation. Account deletion
cascades local preferences/event claims; provider-side retention/deletion remains
the owner's responsibility.

## Identity and source

Only authored `utm_source=content`, `utm_medium=guide`, and a safe campaign ID are
recognized. Pageview properties contain a path without query/fragment, no page
body or title. UUID path segments are normalized. Events have a versioned field
allowlist. The client sends no browser/device fingerprint fields and requests
GeoIP processing to be disabled; network requests still reach the provider.

Anonymous IDs are origin-scoped. To link the explicit guide-to-product action,
set content `PUBLIC_POSTHOG_HANDOFF_ORIGIN` to the SaaS HTTPS origin and Worker
`POSTHOG_CONTENT_ORIGIN` to the exact content origin. A consenting guide click
requests an encrypted, audience-bound token valid for five minutes. It travels
in the destination fragment, which the application immediately removes. The
application decrypts it only after its own opt-in, and never uses it for login,
permissions or billing. A token may be redeemed within its lifetime; it is not
an authentication or single-use credential. Missing consent, expiry, blockers,
modified-click navigation or a failed handoff leaves identities separate.

Login links the current anonymous identity to `user:<internal-id>` through an
explicit `$identify` event with `$anon_distinct_id`. Logout and account changes
reset anonymous state, source and pending handoff. Cross-tab changes pause capture
and recheck account preferences. No email address is used as the distinct ID.

## Event contract (version 1)

| Event                    | Trigger                                               | Authoritative fields                                     |
| ------------------------ | ----------------------------------------------------- | -------------------------------------------------------- |
| `$pageview`              | Consented public or application navigation            | sanitized path, surface, optional campaign               |
| `template.source_opened` | Consented click on an authored template source link   | sanitized referring path, surface, site_origin, campaign |
| `template.setup_opened`  | Consented click on an authored project-creation link  | sanitized referring path, surface, site_origin, campaign |
| `product.entered`        | Consented authored content action                     | surface, campaign                                        |
| `user.signed_up`         | Successful account creation with valid opt-in cookie  | internal account identity, campaign                      |
| `product.activated`      | First committed useful AI result after account opt-in | safe operation kind, campaign                            |
| `checkout.started`       | Server successfully creates/resumes checkout          | product code, campaign                                   |
| `payment.succeeded`      | Verified, reconciled paid checkout/invoice            | integer cents, currency, product, campaign               |

Products with a different success action should call server
`recordProductSuccess(userId, operation)` only after committing a useful result.
Signup before consent is not replayed later. Subscription payments do not depend
on credit grants; zero-credit subscriptions are covered. A return page cannot
create a payment event. Refund analytics is outside this initial funnel; use the
billing ledger for net revenue, balances and entitlements.

Server events atomically claim a stable UUID in `analytics_event` before sending.
Duplicate webhooks, concurrent requests and checkout retries cannot start another
delivery for that key. One delivery makes at most two attempts of two seconds,
with identical payload/UUID, and rechecks revocation before retrying. Browser
capture is one best-effort attempt with no persistent queue. Provider failures
never roll back or reject business operations. A crash after the database claim
or exhausted attempts can lose an event: this is deliberately not a financial
outbox, automatic historical backfill or exactly-once delivery guarantee.

## API and checks

- `GET /api/analytics/preferences`: current authenticated preference, otherwise anonymous defaults.
- `POST /api/analytics/preferences`: same-origin JSON `{ granted, campaign? }`; persists the current account only.
- `POST /api/analytics/handoff`: bounded, rate-limited create/redeem union; exact configured content origin can create, SaaS origin can redeem. Returns no user credentials and grants no consent.

Run `pnpm test:growth` for actual isolated Worker/database/receiver acceptance and
`pnpm test:growth:browser` for consent, sanitized navigation and account isolation.
Run the integration command with `--postgres` for the other adapter. Unit tests
cover expiry/tampering, field filtering, event IDs and receiver failures. CI runs
both adapters against dedicated local services. The initially unavailable Docker daemon was started for isolated PostgreSQL acceptance.

Before enabling production, verify a dedicated PostHog project receives the
content → signup → successful result → paid journey; inspect person linkage,
campaign and duplicates there. Mock receiver receipt does not prove provider
configuration, real dashboards, consent/legal suitability or acquisition results.

Official references checked on 2026-11-27:
https://posthog.com/docs/api/capture and
https://posthog.com/docs/product-analytics/identify.
The browser SDK source's identify flow was also inspected for `$anon_distinct_id`:
https://github.com/PostHog/posthog-js/blob/main/packages/browser/src/posthog-core.ts.

## Acceptance on 2026-11-27

The actual D1 and PostgreSQL Worker journeys passed with a controlled receiver:
consented signup, first successful generation, checkout and signed paid invoice,
including a zero-credit subscription snapshot. Repeated signed notifications
produced one delivery at the receiver, without relying on receiver deduplication.
Unsigned/early returns did not create a paid event. Revocation and invalid-origin
checks passed; provider failure did not reject checkout. Both applications passed
browser opt-in, private query exclusion, revocation and account/cross-tab isolation.
Dedicated real Cloud acceptance was completed in #169; see below.

## Real Cloud acceptance (#169)

On 2026-11-27 a dedicated free US Cloud project received the actual local-app
journey. The final query returned 11 events, one merged person for the content
anonymous ID and registered account, and all browser UUIDs/server claims. The
ordered `product.entered` → `user.signed_up` → `product.activated` →
`checkout.started` → `payment.succeeded` funnel returned one person at each step.
Repeated signed payment notifications and a resumed checkout yielded one paid
event (1900 USD cents), including a zero-credit subscription. No new events
appeared after consent revocation and a subsequent synthetic renewal.

This exposed a timestamp defect: signup waited for identity delivery before
recording its time, allowing fast activation to precede signup. Signup now retains
business occurrence time across the preceding request and retries. A regression
advances time during identity delivery; it fails against the old implementation.

The browser journey uses real PostHog TLS/CORS and no capture interception. The
applications run locally behind reserved HTTPS test origins; AI and Stripe use
controlled fixtures. Browser `ERR_ABORTED` during navigation can coexist with
successful stored events, so match UUIDs in the provider instead of equating a
missing HTTP response with missing ingestion. Delivery remains best-effort.
Earlier exploratory raw queries also exposed duplicate UUID rows; the final
accepted query had 11 unique rows. This does not establish exactly-once delivery
for every network/retry condition or make analytics a billing ledger.

To reproduce, create a dedicated free Cloud project and save a private JSON file:

```json
{
  "project_id": 123456,
  "host": "https://us.i.posthog.com",
  "token": "phc_DEDICATED_TEST_PROJECT_TOKEN"
}
```

Export `SEXTANT_POSTHOG_ACCEPTANCE_FILE` to its absolute path, then run
`pnpm test:posthog:live` (or append `--postgres`). The explicit opt-in is mandatory;
ordinary CI never contacts Cloud. The command uses fresh local data and writes
`posthog-live-browser.json` under its reported test-run directory. It checks the
business/browser journey and records sanitized expected identifiers; **provider
acceptance remains pending until you inspect the actual project**. Do not commit
credentials or use a customer project. Keep the project token out of shared logs.

In the authenticated PostHog project, run a `HogQLQuery` against `/api/projects/<id>/query/`
for `event, distinct_id, person.id, uuid, timestamp, properties`, bounded to the
run's time range and its anonymous/account IDs. Match every saved browser UUID and
server claim; require one merged person and one paid event. Inspect campaign,
integer amount, private-field exclusion and the revocation cutoff. Then run an
ordered `FunnelsQuery` for the five events above, filtered to that person, and
save the rendered insight with a synthetic-data label. HTTP ingestion responses
alone are insufficient. Keep raw provider metadata private; the provider can add
network metadata such as source IP even though the client requests no GeoIP enrichment.

Browser events include the bare `site_origin` to separate deployed sites from local acceptance. Template events record click intent, not successful cloning, creation or deployment. See [adoption measurement](archive/ADOPTION-MEASUREMENT.md) for coverage, local reports and production filters.
