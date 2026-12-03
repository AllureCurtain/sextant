# Growth provider acceptance

Issue #167; recorded 2026-11-27. The original five stages are implemented. This
follow-up distinguishes executable contracts, real local services and hosted
acceptance. Passing tests is evidence for the exercised versions and scenarios,
not a guarantee for every configuration or future vendor release.

## Initial evidence matrix (#167)

| Area                 | Executed evidence                                                                                                                                                                                  | Boundary                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| G1 comparison        | Fixed Open SaaS source review and Sextant export/onboarding checks                                                                                                                                 | Upstream full signup/payment journey not run                                                           |
| G2 content           | Five actual Astro lifecycle builds; emitted metadata, aliases, sitemap, Pagefind and llms validation; public deployment read checks                                                                | Search indexing, rankings and AI citations not established                                             |
| G3 server conversion | Two dedicated integration cases on each of D1 and PostgreSQL, including consent, paid-event deduplication, zero-credit subscription, invalid origins and receiver failure                          | Local receiving service; no actual PostHog project storage                                             |
| G3 browser           | Seven cases: opt-in/revoke on both sites, account and cross-tab reset, blocked capture, complete content CTA → separate product consent → signup linkage, product refusal, failed handoff fallback | Reserved HTTPS origins forwarded to real local apps; public DNS/TLS and provider receipt separate      |
| G4 importer          | Six controlled lifecycle/failure builds plus real Ghost 6.79.0 publish, edit/rename and withdrawal builds                                                                                          | SQLite development service through a local proxy; not production Ghost/MySQL availability              |
| G4 trigger           | Actual workerd signature rejection, deduplication, process restart, persisted alarm and missing-config terminal state; genuine Ghost signed publish webhook accepted                               | No GitHub Actions dispatch or hosted content deployment was triggered                                  |
| G5 chat              | Six controlled browser cases plus real Chatwoot 4.20.1 SDK, backend message receipt, authenticated operator API reply, 390px layout, account changes and two tabs                                  | Dedicated local service; hosted certificates/CSP/cookies and legacy Crisp live receipt remain separate |

The final pre-audit main CI (`45985001757`, commit `85e8ed7`) passed 367 unit tests
across the **whole repository**. That number is not the number of new growth tests.
Its specialized growth and chat steps executed successfully; the same files are
intentionally skipped in the generic provider-disabled suites. D1/PostgreSQL each
had 98 passing general integration cases and 50 passing generic browser cases,
with provider-specific suites executed separately. Do not add repeated executions
into a misleading count of distinct tests.

## Defect found by runtime testing

The content trigger declared compatibility date `2026-11-27`, while the locked
workerd binary supported dates through `2026-11-20`. A Wrangler dry-run packaged
the Worker but did not start it. The new actual runtime check reproduced startup
failure. The template and project exporter now use the supported date, and the
runtime check runs in CI. The main SaaS and content applications were unaffected;
the optional trigger had not been enabled in the public deployment.

## Real local Ghost procedure

Use a disposable `ghost:6.79.0-alpine` container, a random owner password, a custom
integration and only synthetic posts. For this acceptance, Ghost used SQLite in
development mode and generated `https://cms.example.test` provenance URLs. A
loopback HTTP proxy supplied the forwarded HTTPS header; Sextant used its existing
`SEXTANT_CONTENT_TEST=true` and loopback `GHOST_TEST_BASE_URL` override. The real
Ghost Content API response was not replaced or rewritten.

Publish an article with HTML and an excerpt, then run an isolated actual Astro
build using its Content API key. Confirm the rendered body, sitemap and discovery
files. Update the body and slug through the Admin API, add an explicit alias by
immutable post ID, rebuild and verify the 301. Unpublish to draft, intentionally
allow the empty inventory and rebuild; verify both the page and alias disappear.
Keys remain in the build environment and must not appear in generated HTML.

For webhook acceptance, enable Ghost's internal-address webhook option **only in
the disposable local container**, register a `post.published` webhook with a
random secret and publish a draft. The local actual Worker accepted Ghost's
signature and reported pending work. No GitHub credentials were configured, so
there was no remote rebuild/deploy. The independent runtime regression then
covers storage across restart and actual alarm delivery.

Run `pnpm test:content-trigger` for the reproducible local runtime regression.
The controlled importer suite remains `pnpm test:ghost` and runs without Docker.

## Real local Chatwoot procedure

Run a dedicated Chatwoot `v4.20.1` Rails/Sidekiq service with PostgreSQL/pgvector
and Redis, using a separate Docker Compose project. Bind its HTTP port to
loopback and place a local TLS reverse proxy at `https://localhost:3343`, including
WebSocket upgrade forwarding. Set Chatwoot `FRONTEND_URL` to that HTTPS origin.
Do not use this local certificate or test service for production.

Create an isolated account, confirmed operator and Website inbox, disable
outbound mail, and record the operator API token and public Website token in a
private file outside version control:

```json
{
  "account_id": 1,
  "website_token": "DEDICATED_LOCAL_WEBSITE_TOKEN",
  "access_token": "DEDICATED_LOCAL_OPERATOR_API_TOKEN",
  "version": "4.20.1"
}
```

Use `.sextant.local/provider-acceptance/chat-private.json` or export
`SEXTANT_CHATWOOT_ACCEPTANCE_FILE` to its absolute path. Run `pnpm test:chat:local`.
The test uses actual `/api/config` provider selection and downloads the vendor
SDK from the local service. It sends a unique visitor message, finds it in the
operator API, posts a real outgoing reply and observes it in the iframe. It also
checks reload, signup, logout, another account, two tabs, distinct backend contacts,
route hiding, one SDK per document and a mobile screenshot. Operator credentials
are used only by the test runner, never sent to the application browser.

The test deliberately accepts the local self-signed certificate in its isolated
browser context. Generic CI does not have this private inbox and skips this test;
the deterministic `pnpm test:chat` suite continues to run on every PR.

## Remaining after #167

- PostHog: a dedicated project must show actual ingested events, the anonymous to
  account association and the conversion funnel. A successful controlled HTTP
  response does not prove PostHog storage, person merging or dashboards.
- Ghost: verify the intended hosted version, signed webhook endpoint, scoped GitHub
  token, Actions dispatch, successful content promotion and failure recovery.
- Chatwoot/Crisp: verify the chosen hosted inbox, real domain TLS/CSP and applicable
  browser cookie restrictions. This local run establishes Chatwoot SDK/backend
  compatibility, not a live Crisp inbox or a human operator UI workflow.
- SEO/GEO: observe indexing and actual citations on the intended public domain.

The public optional providers remain disabled. Sanitized run evidence and exact
local directories are indexed in the owner's Obsidian project acceptance notes.

## Public-provider follow-up (#169)

On 2026-11-27, Ghost 6.79.0 with MySQL 8.4 in production mode passed actual
publish, rename/301 and withdrawal builds. Its public HTTPS Content API then fed
an isolated GitHub Actions deployment to `sextant-growth-accept-content`. The
trigger ran as an actual Cloudflare Durable Object, using an ephemeral Actions
job token restricted to this repository and `actions: write`. Synthetic Ghost
webhooks reached the hosted signature verifier.

### Dispatch defect and regression

The hosted alarm failed with `TypeError: Illegal invocation` because native fetch
was stored as an instance method and called with the controller as its receiver.
A closure now invokes the platform function without that receiver. A new unit
regression fails on the original implementation. The actual workerd test also
executes its alarm with native fetch and a loopback receiver, asserting one real
HTTP POST and successful durable state. It never contacts GitHub. All 368
repository unit tests passed after the fix; this is the whole repository count.

The fixed cloud alarm dispatched the real workflow. A network-unavailable Ghost
snapshot failed without replacing the existing page. A separate canonical-conflict
run (`46009972559`) reached the real Content API, rejected the conflicting article,
and preserved the baseline page SHA-256. Recovery run `46011274278` then promoted version two through the complete genuine
Ghost webhook → fixed cloud alarm → Actions → Cloudflare path; the final page
content and changed SHA-256 were verified at 21:57 Asia/Shanghai. The initial
independent publication was
run `46006368813`, Worker version `23bda94d-ec93-4744-baa2-b4ba87991568`.

### Public Chatwoot and operator dashboard

Real Chatwoot 4.20.1 ran in an ephemeral GitHub runner with PostgreSQL and Redis,
behind a trusted HTTPS tunnel. The full browser scenario passed in 2.3 minutes:
real SDK loading, visitor delivery, synthetic operator dashboard login and reply,
reply shown in the visitor iframe, 390px layout, signup/logout, second account,
two tabs, distinct backend contacts, reload isolation, excluded route and one SDK.
Normal certificate validation was enabled. Chromium third-party cookie restrictions
were enabled on the primary visitor tab, with metadata/heuristic exceptions off.
Screenshots of the operator dashboard and mobile reply were inspected.

The website under test was the isolated local Sextant app; the provider was public.
This proves that tested cross-site provider path, not a production website's CSP
or every browser policy. The site did not impose a restrictive CSP for this run.
The companion tab exercised isolation with its default cookie controls. A future
custom-domain deployment still needs its actual response headers checked.

The harness now accepts optional `origin` and `operator_password` fields in its
private Chatwoot fixture. Without an operator password, it retains the operator
API route. It no longer sends a synthetic Cloudflare client-IP header to a public
provider. Public requests allow bounded extra time and search newest conversations
first; no product reset or privacy check was weakened to make the test pass.

### Infrastructure boundaries

The providers used synthetic data and temporary public ingress, not a purchased
long-lived service. Initial Cloudflare tunnel startup attempts failed from local
network routing and a remote provisioning HTTP 429. A rotating SSH tunnel later
made some Ghost snapshots unavailable; failed builds correctly preserved the live
version. A dedicated container host mapping to the public Worker IP corrected the
local proxy's fake-IP DNS without disabling Ghost's private-address protection.
Neither the production content app nor production SaaS provider settings changed.

Real PostHog Cloud ingestion/person/funnel acceptance subsequently passed as
recorded below. Real Crisp receipt remains untested. Public search queries found no matching site pages in this observation;
this is neither proof of non-indexing nor evidence of rankings or AI citations.

Temporary provider containers and public ingress were stopped; the isolated content
and trigger Workers, encrypted access artifact and acceptance environment were
removed after evidence capture. The production applications keep providers disabled.

### Real PostHog Cloud and ordered funnel

The owner completed login to a dedicated free US project on 2026-11-27. The real
local content/application journey sent directly to Cloud with normal TLS/CORS;
AI and Stripe remained controlled business fixtures. Saved insight `KzSvQzZl`
in project `772106` is explicitly labeled synthetic acceptance.

Final run `1795789149985-d1-e2e-e86eb3` passed the browser journey. Authenticated
provider queries verified all seven browser captures and five server claims
(the identify UUID overlaps): 11 unique events, one merged person, campaign
`two-app-content-ownership`, one paid event with 1900 USD cents, and no events
after revocation despite a subsequent synthetic renewal. Repeated signed payment
notifications and checkout retries did not duplicate paid conversion. The ordered
five-step funnel returned `[1, 1, 1, 1, 1]`; the rendered insight was saved and
visually inspected. This represents one synthetic user, not commercial conversion.

Cloud testing found another defect: `user.signed_up` previously took its timestamp
after awaiting identity HTTP delivery. Under real latency, activation occurred
first and the ordered funnel returned `[1, 1, 0, 0, 0]`. Signup now preserves its
business occurrence timestamp. The delay regression failed before the fix and
passed after it; the complete Cloud journey was repeated on the fixed code.

Browser cancellation observations and provider storage are recorded separately.
Some navigations reported `ERR_ABORTED` while all corresponding UUIDs were stored.
Earlier exploratory runs contained raw duplicate UUIDs; the final accepted query
contained none. Best-effort analytics is not an exactly-once financial ledger.

Sanitized evidence is retained in the primary checkout's ignored
`.sextant.local/growth-evidence/2026-11-27-posthog-acceptance.json`, with browser,
query, funnel and screenshot companion files. The repeatable opt-in procedure is
in [POSTHOG.md](../POSTHOG.md). The free test project and saved insight remain for the
owner; no personal API key was created and no production application was enabled.

The first PR CI also exposed a short polling window in the existing queue storage
failure test: its default poll can expire before the one-second batch wait plus
runner overhead. It now waits up to ten seconds for the same failure evidence,
retaining the queued-state, one-inference and one-charge assertions.

## December 1 production handoff follow-up (#220)

A real two-origin consented journey reached PostHog on December 1, 2026, but
content entry and product setup events had separate anonymous identities. Provider
receipt alone did not establish linked production acceptance. The content click
previously started token creation only at click time, within its 1500 ms budget.

Content now prepares encrypted handoffs only after consent, for authored
product-entry campaigns targeting the configured product origin. Preparations
remain in page memory, use a 3000 ms request bound, and are reused for less than
four minutes (the server lifetime is five minutes). Revocation, storage changes
and identity changes discard pending results. Expiry requires a fresh token.
Navigation retains its 1500 ms budget; failed preparation still opens the product.
Product consent and server token validation are unchanged.

Controlled verification: a 2000 ms creation response is prepared before clicking
and then redeemed with the same content identity; all 11 growth browser cases
passed. Five unit cases cover pending clicks, reuse, expiry, identity changes,
revocation and failures. Production provider acceptance is recorded separately
following deployment; synthetic identities remain excluded from adoption counts.
