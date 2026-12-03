# Optional Ghost public content

Sextant can fetch public Ghost posts at build time into the same validated guide
inventory as local content. Ghost remains a separately operated CMS. No Ghost
application, membership, payment, newsletter or Admin SDK is bundled.

## Configure

Set build-only values in `apps/content/.env.local` or the build environment:

| Variable                | Meaning                                                               |
| ----------------------- | --------------------------------------------------------------------- |
| `CONTENT_SOURCE`        | `local` (default, no Ghost requests), `ghost`, or `both`              |
| `GHOST_URL`             | HTTPS origin of the Ghost installation, without path or credentials   |
| `GHOST_CONTENT_API_KEY` | Content API key from a custom integration; not an Admin key           |
| `GHOST_ALLOW_EMPTY`     | Default `false`; set `true` only for an intentional empty publication |
| `PUBLIC_SITE_URL`       | Sole canonical public content origin                                  |
| `PUBLIC_SAAS_SITE_URL`  | Product entry origin                                                  |
| `PUBLIC_NO_INDEX`       | Set `true` for public test builds; does not provide authentication    |

Copy the non-public Ghost variables without adding a `PUBLIC_` prefix. The Content
API key only grants public content access, but should still stay out of generated
client files and logs. It belongs to the build environment, not the SaaS Worker.

Posts map to `/guides/<slug>`, immutable `ghost-<id>` identity, primary author,
published/updated dates, excerpt, feature image, feature-image alt text and sanitized HTML.
The shared content hub renders the cover, outline, social metadata and RSS entry. Ghost tags do
not create new routes or determine publication types. Add reviewed type, reference
sources, related IDs, CTA and rename aliases in `src/data/ghost-overrides.ts`, keyed
by the immutable Ghost post ID. The default reference is the original Ghost URL,
labelled as publication provenance; it does not establish factual accuracy.

Only published public posts enter the Content API snapshot. Paid/member posts
are excluded, and an unexpected private entry fails validation. Local and remote
slugs, IDs and aliases share collision checks. A different nonempty Ghost canonical
is rejected: clear it or set the final Sextant URL before rebuilding. Slug changes
need an explicit alias to retain the old URL; withdrawal removes both page and
aliases (404). API failure is never interpreted as withdrawal.

HTML permits ordinary text, lists, tables, links and HTTPS images, with no scripts,
iframes, forms, SVG or arbitrary attributes. Heading IDs are prefixed; known Ghost
post links are rewritten to local guide URLs. Unsupported embeds must be rewritten
as ordinary content. Build validation rejects broken local links. Images remain
on their original HTTPS host; keep Ghost/image hosting alive and avoid deleting
referenced images. There is no image migration, cache or availability guarantee.

## Build and preview

`pnpm build:content` fetches all pages (100 posts per page, up to 10,000 total),
checks the final count, sanitizes, validates metadata and local links, then builds
Pagefind and the discovery files. Each page has two attempts, a 10-second request
budget and a 4 MB response cap; the full fetch has a 30-second budget. Remote edits
can occur between requests: this is a bounded complete-count snapshot, not a
transactional Ghost database snapshot. Retry a failed or concurrently edited build.

The public Content API does not provide draft preview. Preview drafts in Ghost's
Admin UI under its own access controls. A Sextant preview contains already public
posts; use an authenticated preview host when needed. Do not expose Admin keys or
add a public draft endpoint. Disable/index-block or make private the default Ghost
frontend as appropriate, while verifying Content API access. Do not apply blanket
redirects that could break Admin preview or unsubscribe links. Sextant supplies its
own metadata; Ghost theme SEO is not inherited.

## Automatic rebuilding (optional, separately deployed)

`packages/content-trigger` is an independent Cloudflare Worker with one Durable
Object. It is disabled until deployed and configured. Endpoints:

| Method/path     | Authorization                                                 | Result                                             |
| --------------- | ------------------------------------------------------------- | -------------------------------------------------- |
| `POST /webhook` | `X-Ghost-Signature` HMAC, raw body plus millisecond timestamp | 202 queued; duplicates 200; unsupported events 200 |
| `GET /status`   | Bearer `GHOST_WEBHOOK_SECRET`                                 | Pending/attempt/last dispatch/failure only         |

Configure `GITHUB_REPOSITORY=owner/repo`, `GITHUB_REF=main` and secrets
`GHOST_WEBHOOK_SECRET` (at least 32 random characters), `GITHUB_ACTIONS_TOKEN`
(a fine-grained token limited to Actions write on that repository). Use Wrangler
secret storage from the trigger package; never place these secrets in public build
variables. Run `pnpm deploy:content-trigger` only for the intended environment.
`project:create` generates a unique `<project>-trigger` Worker name and
clears source account/repository values. For a manual clone, choose a unique
Worker name in its Wrangler config before deployment.

Register Ghost events `site.changed`, `post.published`, `post.published.edited`,
`post.unpublished` and `post.deleted` at the trigger's `/webhook`. Ghost must be
configured with the matching webhook secret, using a secret-capable integration
or the Admin API; an unsigned webhook is rejected. This implementation verified
Ghost source revision `e7cf628c0f860d302140385cc8f93a55d1050ed9`:
`sha256=HMAC(secret, rawBody + timestamp), t=timestamp`. It does not assume that
all Ghost Admin interfaces expose secret configuration. Verify your version using
a signed test delivery before enabling production automation.

The trigger accepts timestamps within five minutes and bodies up to 1 MB. Ghost's
payload has no universal delivery ID, so SHA-256 of the signed body is the dedup key.
The Durable Object retains the latest 200 hashes for ten minutes. New events within
a 30-second window coalesce to a rebuild; a continuous stream still dispatches.
GitHub dispatch receives only a hash, not article content. Five bounded attempts
with exponential delay follow provider failures. After exhaustion, inspect status,
fix configuration and manually run the workflow, or send a new event. Duplicate
body retention can suppress immediate redelivery; wait ten minutes if necessary.
A crash after GitHub acceptance can dispatch twice; workflow serialization and full
rebuilds make duplicates safe. Dispatch success does not mean build/deploy success.

Set GitHub repository variable `GHOST_CONTENT_ENABLED=true` and `CONTENT_SOURCE`
to `ghost` or `both`, the other build variables above, and secret
`GHOST_CONTENT_API_KEY`. Configure the `content-production` environment and the
existing Cloudflare secrets. `pnpm content:check-config` rejects inconsistent
source/enable switches. Both the regular main content job and
`content-rebuild.yml` use the same environment, Ghost settings and deployment concurrency group;
the SaaS deployment runs independently so a pending content rebuild cannot replace
a pending SaaS deployment in GitHub's concurrency queue;
`pnpm content:check-head` refuses an older queued revision if main has advanced.
The rebuild workflow checks out current main, runs format/lint/type/unit checks,
builds content, retains validated public
artifacts for 14 days and deploys only on success. Manual `workflow_dispatch` is the
fallback when webhooks are unavailable. No webhook changes repository content.

On API/validation/build failure the running deployment stays active. Local `dist`
may be cleared by a failed build; it is not a deployment backup. Recover by fixing
the source and rerunning, or by selecting a prior Cloudflare Worker version with
its matching assets. Record the workflow run and Worker version; the retained build
artifact is additional evidence, not a guaranteed one-click rollback mechanism.

## Verification and limits

`pnpm test:ghost` uses a loopback HTTP Content API fixture and six isolated Astro
builds for publish, outage, incomplete/empty rejection, edit/rename and intentional
withdrawal. Successful builds include the shared publication validator and
Pagefind. Failed builds cannot be promoted by the workflow's success-only steps.
`SEXTANT_CONTENT_TEST=true` and `GHOST_TEST_BASE_URL` are test-only loopback controls.
Unit tests additionally cover pagination, hostile HTML, canonical conflicts,
signatures, expiry, body bounds, duplicate/coalesced triggers, persistence across
controller reconstruction and bounded dispatch failure. The trigger also runs in actual local workerd through
`pnpm test:content-trigger`, including process restart, durable storage and alarm
delivery. Its dispatch credentials are absent, so no remote workflow runs.

Before production use, repeat publish/edit/rename/withdraw against the target Ghost
instance, verify actual signed webhooks and GitHub build/deployment evidence, test
image access and the authenticated draft-preview boundary, then record the final
public canonical and absence of accidental duplicate indexed copies. Those live
checks have not been performed by the controlled fixtures.

Sources: Ghost Content API, webhooks and Jamstack documentation at
`https://docs.ghost.org/content-api/`, `https://docs.ghost.org/webhooks/`,
`https://docs.ghost.org/jamstack/`; signature implementation in the fixed upstream
`ghost/core/server/services/webhooks/webhook-trigger.js` source above.

GitHub's default concurrency behavior retains one pending job, replacing an older
pending job with a newer one. The separate content job deliberately coalesces
publication work without cancelling SaaS deployment. See
`https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency`.

Real local Ghost 6.79.0 Content API lifecycle and signed publish webhook acceptance
are recorded in [provider acceptance](archive/GROWTH-PROVIDER-ACCEPTANCE.md). Hosted
GitHub dispatch, content promotion and the intended production instance remain
separate acceptance.
