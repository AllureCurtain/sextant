# Growth provider acceptance

Issue #167; recorded 2026-11-27. The original five stages are implemented. This
follow-up distinguishes executable contracts, real local services and hosted
acceptance. Passing tests is evidence for the exercised versions and scenarios,
not a guarantee for every configuration or future vendor release.

## Evidence matrix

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

## Remaining hosted acceptance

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
