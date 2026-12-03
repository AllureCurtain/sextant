# Discovery tool acceptance — 2026-11-28–29

This is an operator record for #203. Search indexing and AI recommendation
outcomes remain open under #194. Tools run outside template dependencies; no
subscription, scheduled task or automatic notification loop was created.

## Bing

Both `sextant.785777.xyz` and `guides.sextant.785777.xyz` were added and verified
using separate DNS-only CNAME records supplied by Bing. Both actual `/sitemap.xml`
URLs received the explicit successful-submission message. The content sitemap
initially showed Processing. On the follow-up both reports showed Success:
26 discovered URLs on the SaaS host and 30 on the content host, with zero sitemap
errors or warnings. Both last-crawl dates were November 28. The main submission
first hung; after a recheck showed no sitemap, a bounded second attempt returned
success. No unchanged sitemap was submitted again during the follow-up.
Successful processing and URL discovery do not establish indexing.

AI Performance for both sites displayed zero total citations and zero average
cited pages for August 28 through November 27, 2026, scoped to Microsoft Copilots
and Partners. The sites had just been verified; this is an initial report, not a
universal citation measurement or a fresh fixed-question AI test.

## IndexNow release

PR #204 merged as `bfec265c6e4e438ef06c04716bbdd5660c0aed23`. Local format,
lint, typechecks, 476 unit tests, import-boundary/license checks and both builds
passed. Exact proofs, absence from JavaScript and disabled cleanup were checked
on both built outputs. Separate GitHub secrets were configured.

The merge command used `--auto` expecting the remaining check to gate the merge;
the repository merged immediately instead. The PR checks job was canceled and
its PostgreSQL job passed. Do not treat this as full PR CI acceptance. Main run
46156856187 then failed at checkout with Repository not found before any build
or deployment. GitHub CLI subsequently reported an invalid stored token; public
repository and account API reads also returned 404. The cause is not established.

Initial production proof probes from Python HTTP returned 403 on both hosts.
A separate Node fetch with an operator user agent confirmed both homepages
return 200 and both proof paths return 404 at 15:00 UTC. The existing sites are
available, but the new proofs are not published. No IndexNow batch was submitted.
Resume only after account access, complete CI and deployment,
then verify HTTP 200 and exact proof bytes on each host before notifying.

Repository access subsequently recovered: authenticated reads, fetch and push
work, and the owner can open the repository in Chrome. Main and the semantics
branch were synchronized; PR #206 now points to
`4e76cffa41a788cb66378f199243236f76ad33ee`. Format, lint, boundaries, workspace
typechecks, all 476 unit tests, licenses and the SaaS build passed locally.

Actions execution did not recover with repository access. Rerun requests for
46156856187 and 46156769760 were accepted, but both remain queued with zero jobs
in the API. The new PR head and one close/reopen cycle have not produced a new
Actions run. The authenticated web summary displays a queued second attempt;
its job links still show the original checkout failure. The attempt-2 API returns
404, while a cancellation request says the run is completed. Record this
inconsistent provider state without assigning an unverified cause.

Repository Actions permissions are enabled, CI is active, and there are no
pending deployment approvals. The authenticated Actions and account pages show
no explicit Actions suspension or payment-error banner. Billing shows zero
billable Actions usage after discounts. Account settings disable username
change and account deletion with a contact-support message, without explaining
the cause. No billing, security or workflow settings were changed. Exact-head
remote CI and deployment remain required; no PR was merged around this gate.
At 16:36 UTC on November 28 (00:36 CST on November 29), the SaaS health endpoint
still reported the last successful production revision `dfdca51` with HTTP 200,
and both ownership proofs still returned 404. The final probe used the configured
proxy after one local direct-DNS lookup failed; that local error is not evidence
of a production outage.

A private operator script prepares a bounded notification for three SaaS URLs
(`/`, `/about`, `/pricing`) and two content URLs (`/`, `/guides/choose-sextant/`)
changed by PR #202. It requires successful main CI/deployment, the matching
production revision, exact proof bytes and page eligibility; it records intent
before sending and refuses duplicate receipts. It has not sent a request.

## SiteOne

Pinned external release v2.5.1, commit
`12b49168679dd67934d3743895a2fabb50088c02`, macOS arm64 archive SHA-256
`6b893a15ce695a002bbe6c3d2467954fee64059216d471fae55c781936d96e2f`.
The binary, MIT license and provenance live outside the repository in the
operator tool directory.

The crawl used the actual sitemap, HTML-only requests, one worker, one request
per second, at most 80 URLs and finite timeouts. Content: 31 HTTP 200 requests
including the sitemap and 30 HTML pages. SaaS: 27 HTTP 200 responses and one 307
redirect, including 26 HTML pages; `/blog` redirects to `/blog?page=1`. No missing
titles, descriptions, canonical links or h1 headings and no duplicate titles or
descriptions were found. An initial content run used the wrong
`/sitemap-index.xml`; that 404 is operator input error, excluded from acceptance.

Two unlabeled email inputs (`/` and `/tools/video-intro`) and pricing heading
skips were confirmed in source and fixed separately in #205 / PR #206. Its
local format/lint/typechecks, 466 unit tests, SaaS build and seven public SEO
browser tests passed. PR merge, complete CI and deployed acceptance are pending.

Missing image-format warnings are outside the HTML-only scope. IPv6 results used
a local proxy DNS address and do not establish global DNS behavior. TLS/Brotli
and security-header findings need independent, provider-compatible review; raw
header warning totals are not counts of distinct broken pages. A sitemap audit
does not establish full internal-link/asset coverage, rankings or citations.

## Cloudflare

Inspected AI Crawl Control and security events, with an exact content-host
filter. AI report requests intermittently timed out; placeholder zeros are not
a reliable traffic baseline. A sampled content-host block at 13:43:15 UTC used
`ClaudeBot/1.0` and the training-crawler managed rule. It matches the operator
audit window and local egress; it does not establish a real Anthropic request.
No provider-verified search crawler block was confirmed, so protection was not
weakened. The existing narrow Perplexity exception remains unchanged.

## Ahrefs

After owner login, both exact-host Domain projects were created and verified
using separate DNS TXT proofs: SaaS project 10783058 and Guides project 10783193.
The content proof was initially pending, then the project explicitly reported
Ownership verified. No analytics script or Google account data connection was
added. Scheduled crawling and the default backlink, keyword and audit email
alerts are off for both projects. No paid plan or Always-on audit was enabled.

Each project ran one manual crawl, capped at 80 internal pages, 30 URLs per
minute and one hour. JavaScript execution, asset requests, external-link checks,
following noncanonical/nofollow pages, ignoring robots, automatic IndexNow and
AI-content detection were off. Account, authentication and administrative paths
were excluded. These settings intentionally limit audit coverage.

The SaaS crawl completed in 2m 30s. Its overview reports 32 internal URLs,
31 successful responses and one redirect, with five error instances: three
orphan pages, one canonical pointing to a redirect and one redirect in a sitemap.
Health Score 84 and AI Discoverability Score 75 are tool diagnostics, not search
outcomes. The three orphan entries were `/blog/why-two-apps`, `/cookies` and
`/terms`. The two legal pages need navigation-context review; the article is on
blog page 2, which the crawl did not follow as canonical content.

Direct production requests confirmed `/blog` returns 307 to `/blog?page=1`, whose
canonical points back to `/blog`; page 2 also canonicalizes to page 1. Issue #207 /
PR #208 fixes the clean first-page URL and effective-page canonical metadata.
All 476 unit tests and required static checks passed. The SEO suite rebuilt three
Worker configurations and passed 20 browser tests, with one expected disabled-blog
skip, including raw HTTP/SSR, client navigation, reload and query-input handling.
It is not accepted as deployed while CI is unavailable.

The content crawl completed in 2m 18s, reporting 39 URLs, 35 internal pages and
zero error URLs; Health Score was 100 and AI Discoverability Score was 75.
Its sitemap notices list `/terms/`, `/privacy/` and `/search/`, which have incoming
links but are outside the editorial sitemap. Short title/description, word-count,
duplicate HTTP/HTTPS sitemap and AI-bot-policy notices require contextual review;
they do not justify mechanical copy changes or weaker crawler protection.

The dashboard baseline for both hosts reports DR 0, zero referring domains,
organic keywords, estimated organic traffic and observed AI prompts/pages.
Estimated total visitors is No data. This is provider coverage at the observation
time, not proof of universal absence or a fresh fixed-question answer sample.

## Remaining outcome and release gates

Google Search Console still reports Couldn't fetch for both submitted sitemaps,
with unknown type, zero discovered pages and no last-read time. Earlier #194
core-page indexing and actual AI article-retrieval failures remain unresolved.
The new Bing processing success does not supersede those provider observations.

Restore Actions execution, complete exact-head PR checks, merge the focused
fixes, and follow both main deployments. Then verify the deployed semantics and
blog URLs and submit one reviewed IndexNow batch per host. Keep #203 in progress
and #194 open until their respective gates have actual evidence. No recurring
polling, crawling or notification task was created.

Private reports and sanitized snapshots are in the operator evidence directory.
Ownership values and credentials are excluded from this document.

## November 29 continuation

At 22:55 UTC on November 28 (06:55 Asia/Shanghai on November 29), authenticated
repository access remained available, but anonymous GitHub API requests for both
the account and this public repository returned 404. A public control repository
returned 200 from the same network. Authenticated metadata still reported a
public, enabled repository with owner administration permission. These observations
establish a visibility discrepancy; the provider-side cause remains unconfirmed.
Private account-recovery evidence is retained outside Git. A support request was
submitted on November 29. The initial response requires account-ownership details
before review; those details and the ticket receipt remain in private operator
records.

Main CI run 46156856187 still reports queued with run attempt 1. Listing all
attempts returns only the original failed checks/postgres jobs and skipped deploy
jobs. A single force-cancel request returned HTTP 409, saying the rerun had not
yet queued. PRs #206, #208 and #209 still have no current-head checks. The signed-in
support portal reports all systems operational; that aggregate banner does not
resolve this account's inconsistent state. No workflow/security configuration
change, check bypass or production deployment was used to work around it.

A bounded production probe at 22:56 UTC confirmed both homepages, robots and
sitemaps return 200. The two sitemaps contain 26 and 30 URLs. Both IndexNow proofs
remain 404, the SaaS health revision remains `dfdca51`, `/blog` still redirects to
`/blog?page=1`, and page 2 still canonicalizes to `/blog`. The fixes and notification
remain release-gated.

Search Console still reports both sitemaps could not be fetched with zero
discovered pages. The content sitemap's detail view displays November 28 as its
last-read date, although the summary table leaves that field blank. The search
checklist remains unknown/unindexed in Google's stored result. A fresh real live
inspection completed at 07:03 Asia/Shanghai on November 29 and reported the URL
eligible for indexing with one valid breadcrumb item. This is fresh Google fetch
and eligibility evidence, not an indexing success. No duplicate sitemap or indexing
request was submitted. Both #203 and #194 retain their outstanding gates.

A single signed-in Perplexity Search diagnostic at 07:12 Asia/Shanghai asked for
the exact checklist title and three headings from the retrieved body. It completed
with an explicit fetch failure and no page content. The sample is excluded from
natural-discovery counts. A subsequent Cloudflare Security Events view filtered
for a Perplexity User-Agent over the preceding 24 hours showed no newer correlated
provider event; sampled-log absence does not establish absence of requests or
explain the failure. The existing source-restricted exception was retained.

At 23:26 UTC on November 28 (07:26 Asia/Shanghai on November 29), a fresh anonymous
API request returned 200 for the account profile, while this repository still
returned 404 and the control repository returned 200. This is partial visibility
recovery, not evidence that repository access or Actions execution has recovered.
The main rerun still reports queued, all three PR heads have no checks, and the
production revision remains `dfdca51`. Release and IndexNow gates remain open.

## GitHub execution recovery

At 23:34 UTC on November 28 (07:34 Asia/Shanghai on November 29), anonymous
repository API access returned 200 and new CI execution was observed. The owner
supplied the requested historical account recollections through the existing
support ticket, preserving uncertainty; the ticket now reports Open. Private
identity details remain outside Git.

PR #206 passed checks and PostgreSQL acceptance in run 46202401084 and merged as
`ed5f666` at 00:04 UTC on November 29. The original PR #208 head also passed run
46202408503; its updated head `3b1c459` includes the preceding semantic fix and
resolved task-index conflict and is undergoing run 46204216829. This acceptance
branch also integrates those changes for final combined validation. Passing an
older head is not used as a substitute for the updated-head checks.

The old main and PR rerun records still reject cancellation with HTTP 409 and
report that their reruns have not queued. A single cancellation attempt after
recovery preserved this response; further unchanged retries were not made.
Current successful runs, final production revision and live verification govern
release acceptance. The support case remains open for any residual inconsistency.

## Restored deployment and completion gates

Main run 46204600881 completed checks, PostgreSQL acceptance and both deployments
successfully for `ed5f666`. Production health then reported that exact revision.
Live HTML confirmed the two associated email labels and the Subscription plans
h2. Both hosts' IndexNow proof files returned 200 with exact configured bytes.
These observations establish the first restored deployment, including PR #206;
they do not establish that the subsequent blog fix has already deployed.

PR #208's updated head `3b1c459` passed its complete CI and merged as `ac4c06a` at
00:24 UTC on November 29. Its main deployment is a separate required gate. The
acceptance PR is held until a full successful main run containing both focused
fixes has deployed both apps, live HTML confirms the clean `/blog` response and
page-2 canonical/Open Graph URLs, and the final ownership proofs still match.

The reviewed notification scope is five changed SaaS URLs (`/`, `/about`,
`/pricing`, `/tools/video-intro`, `/blog`) and two changed content URLs (`/`,
`/guides/choose-sextant/`). Each URL must return 200, have the expected canonical,
remain indexable and appear in its host's sitemap. One batch per host is sent
only after these gates; persistent intent/receipts prevent duplicate attempts.
A 200 or 202 response records notification acceptance, not crawling or indexing.

The final main run, live checks and redacted per-host receipt summary are recorded
in issue #203 before this acceptance PR merges. The TODO completion status takes
effect only after that gated merge. Issue #194 remains open for the unsuccessful
Google stored-index/sitemap results and actual AI retrieval/citation outcomes.
Earlier dated pending observations in this ledger remain historical evidence.
The support case remains open for the older inconsistent rerun records even when
new CI and deployments are confirmed functional.
