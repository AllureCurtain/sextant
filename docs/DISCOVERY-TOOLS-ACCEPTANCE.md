# Discovery tool acceptance — 2026-11-28

This is an operator record for #203. Search indexing and AI recommendation
outcomes remain open under #194. Tools run outside template dependencies; no
subscription, scheduled task or automatic notification loop was created.

## Bing

Both `sextant.785777.xyz` and `guides.sextant.785777.xyz` were added and verified
using separate DNS-only CNAME records supplied by Bing. Both actual `/sitemap.xml`
URLs received the explicit successful-submission message. The content sitemap
report showed one known sitemap, Processing, zero discovered URLs and no errors
or warnings. The main submission first hung; after a recheck showed no sitemap,
a bounded second attempt returned success. Processing is not indexing.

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

## Remaining account gate

Ahrefs still showed the free signup page. The browser was handed to the owner
for login. No site, audit schedule, subscription or paid plan was configured.
After login, verify the exact project hosts, disable scheduled crawling, run a
manual audit and record the backlink/keyword baseline with its timestamp.

Private reports and sanitized snapshots are in the operator evidence directory.
Ownership values and credentials are excluded from this document.
