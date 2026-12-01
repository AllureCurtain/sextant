# Discovery operations acceptance — November 28, 2026

This record separates implementation acceptance from external search outcomes.
The deployed audit and operator workflow are tracked in #185 / PR #186.
The independent deployment guide and this follow-up are tracked in #188.

## Implementation

- Manual `pnpm audit:discovery` accepts bounded public HTTPS samples and writes
  sanitized JSON. It does not mutate Cloudflare or submit indexing requests.
- Network boundary, redirects, timeouts, body limits, robots group/path matching,
  Unicode/wildcard handling, HTML directives, challenge responses, sitemap XML,
  partial failures and report redaction have deterministic regression coverage.
- Local formatting, lint, import boundaries, type checks, both app builds and
  462 unit tests passed. The existing discovery guide now includes the workflow;
  content lifecycle and 107 canonical-page Worker URL checks passed afterward.
- PR #186 passed remote CI run `46111725382` and merged at
  `488edf26c22b1e192715265744f3e28791d86e36`. Main CI and both deployments passed
  in run `46113833603`. The live SaaS health endpoint reported that revision and
  healthy bindings; the public discovery guide contained the new audit command.
  Content HTML still reports `app-revision=development`, so it was not used as
  evidence of the production commit.

## Independent deployment guide

The new `deploy-astro-and-saas-independently` guide explains project creation,
separate builds/origins/releases, shared-package responsibilities, D1/PostgreSQL
boundaries and optional Ghost/PostHog/Chatwoot. Existing URLs are preserved and
the content ownership guide links to it.

On November 28, a fresh product exported from `488edf2` completed dependency
installation and local D1 migration through the documented creation path.
Its separate content and SaaS builds and import-boundary check passed. This
checks the actual generator and commands used by the article; it does not
provision a new hosted account, DNS record or payment provider.

The article change passed formatting, lint (two existing warnings), types,
462 unit tests, the content build/lifecycle and 108 canonical-page Worker URL
checks. The public sitemap, RSS and llms inventory include the fifth guide in
indexable test builds. PR/production acceptance must use the final revision;
the separate platform observations below do not establish its search visibility.

## Public deployment sample

The audit issued 27 logical requests across `sextant.785777.xyz` and
`guides.sextant.785777.xyz`: two homepages, SaaS pricing, the guide index and the
Ghost publishing guide, plus robots/sitemaps and synthetic homepage probes.
All five pages returned 200 with matching canonicals, readable HTML and sitemap
membership. No indexing exclusion was detected for those public samples.

Googlebot, OAI-SearchBot, Claude-SearchBot, ChatGPT-User, Claude-User and
Perplexity-User synthetic requests returned readable 200 responses. GPTBot and
ClaudeBot returned 403 consistently with the selected training restrictions.
PerplexityBot returned 403 on both origins despite being allowed by robots; the
report correctly retains two review warnings. None of these requests verifies
the identity or behavior of an actual provider crawler.

After the owner completed Perplexity login, a direct-URL article diagnostic
reported a fetch error. At 13:30:23 CST, Cloudflare recorded a `PerplexityBot/1.0`
GET to the content homepage from an address in Perplexity's official published
IP list. The request was blocked by the managed Bot Preference Sync
training-disallow rule. This is real provider-origin evidence, unlike the
workstation probes; the observed request was `/`, not the article body.

A deployment-only exception now matches the two exact Sextant hosts, reviewed
public paths, GET/HEAD, the official 21-address IPv4 list and PerplexityBot UA.
It skips only `http_request_sbfm`, preserving other WAF/rate-limit checks and the
zone's existing search/training settings. At 13:51:30 CST, two official-IP requests
to the product homepage matched the skip rule. A subsequent request to the
public `/og-image.png` was blocked outside the path list; that exact asset path
was then added. The rule match is accepted evidence; end-to-end article retrieval
is not yet accepted. The 14:20 CST article retry after the image-path update still
returned a provider fetch error. A subsequent refreshed sampled event list showed
no newer correlated provider event. Absence from sampled logs does not establish
absence of traffic. No caching explanation has been established.

Keep the exception's official IP list current and review its limited public-path
scope when publishing new routes/assets. Rollback deletes only the added custom
rule. Full private events, rule IDs and rollback details are retained in the
operator's local evidence. Workstation synthetic Perplexity requests can remain
403 because they deliberately do not match the official-source condition.

## Training-crawler exemption for the Sextant hosts (#237)

On 2026-12-01 the owner decided that the zone-wide AI training block protects
nothing for this MIT-licensed template — distribution is the goal — and approved
exempting only the two Sextant hosts while keeping sibling projects protected.
Cloudflare does not support per-hostname exemptions from the zone-wide managed
enforcement (skip rules demonstrably match and the block still applies), so the
implementation replaced that enforcement with an editable custom rule:

1. A custom WAF rule `Block AI training crawlers except sextant hosts` (block,
   position 2) matches training-crawler user agents (GPTBot, ClaudeBot, CCBot,
   Bytespider, Amazonbot, PerplexityBot, Diffbot, cohere-ai, anthropic-ai,
   Claude-Web) `and not` the two Sextant hostnames.
2. The zone-wide AI access policy for Training was then set to Allow; Search
   and Agents policies are unchanged. The robots.txt managed prelude followed
   automatically (`Content-Signal: search=yes,ai-train=yes`, no training-crawler
   Disallow list); origin-served per-app robots.txt content is unchanged.

Verified live immediately after the change: all ten training crawlers and all
citation/search fetchers (OAI-SearchBot, ChatGPT-User, Claude-User,
PerplexityBot, Googlebot, bingbot, GoogleOther) return 200 on both Sextant
hosts. The proxied sibling host `rag.785777.xyz` returns 403 to every tested
training UA, confirming the custom rule enforces sibling protection.
`mc.785777.xyz` is DNS-only (no Cloudflare proxy) and was never covered by WAF;
`notes.785777.xyz` sits behind Cloudflare Access (401 for all clients) — neither
is a regression. The earlier Perplexity official-IP skip rule described above
remains in place as a narrower additional exception; it is now redundant for
its original purpose but harmless. Rollback: delete the new custom rule and
restore the zone Training policy. Crawler mix effects on future GEO measurement
cycles are tracked under #194/#236.

## BeatGEO local evaluation

Pinned commit: `026f2c9dde781dc9ca4c8c98e6b27d38e9504bea`. Installation,
bundled PostgreSQL initialization/migration and the loopback UI succeeded. The
Sextant brand includes the content hostname as an additional domain. Its own
website check reported **9 passed / 9 checked / 0 unknown** on the SaaS homepage.
That check does not test every crawler identity or establish AI visibility.

Ten fixed questions were saved. Upstream enables newly added questions and
queues collection by default; before a browser extension was connected, ten
attempts ended as `needs_attention` and produced no successful observations.
These failures are excluded from mention/citation denominators. The documented
setup calls out this scheduling behavior explicitly.

BeatBrowser 1.4.1 was installed in the owner's Chrome. Its connection diagnostic
reported the extension online with matching versions, and BeatGEO displayed the
connected profile. A first connected q01 attempt stopped at ChatGPT's initial
temporary-chat dialog and remains a collection failure. After dismissing that
dialog, a one-shot q01 collection completed at 14:21:05 CST: the runner saved
5,617 characters and 12 visible citation links; BeatGEO's Observed answers view
confirmed one completed observation and zero brand mentions. The answer contains
no Sextant site or repository citation. This accepts the browser-to-worker-to-
observation path, not every supported platform or a recurring schedule.

The signed-in one-shot is separate from the signed-out manual baseline below.
Model version was not recorded; the collector requested a temporary conversation
and captured visible answer links without expanding collapsed source panels.
Its target uses the account's current search mode. The UI's "Search off" label
comes from target configuration and does not verify whether web retrieval
occurred. Do not use it as a measured search-mode condition.

Recurring monitoring is paused and all ten question toggles were saved disabled
after the acceptance run. No paid research key or external Google OAuth
connection was added. The optional tool remains outside the template runtime and
dependency graph. Ego Lite remains the general browser workflow; BeatBrowser
provides the Chrome connection expected by this pinned BeatGEO collector.

## Initial manual answer sample

All ten English queries (q01–q10 from the
[fixed set](DISCOVERY-OPERATIONS.md#fixed-initial-observation-set)) were attempted
in separate ChatGPT signed-out web conversations, asking it to search and cite
sources. Model identity was not displayed. Full answer text and visible source
links are retained privately. Collection used manual browser operation, not
BeatGEO's disconnected runner.

| Metric                         | Observation |
| ------------------------------ | ----------- |
| Completed responses            | 10          |
| Substantive answers with links | 9           |
| Clarification without sources  | 1 (q10)     |
| Sextant brand mentions         | 0 / 9       |
| Product/content host citations | 0 / 9       |
| Sextant repository citations   | 0 / 9       |
| Remaining fixed questions      | None        |

q10 asked which ecosystem the user meant and provided no sources. It is retained
as an observed clarification and excluded from the substantive-answer denominator;
the fixed question was not rewritten to force a favorable result. Search-in-progress
UI was captured for q01, q07 and q08. The other substantive answers contain linked
sources, but their transient search indicators were not recorded. Search was
requested in all ten; do not infer identical retrieval modes or verified link
contents. This small sample is not a market-wide visibility estimate or proof
that Sextant is never cited. Direct-URL Perplexity diagnostics are a separate
access test, not natural brand discovery.

## Search Console and follow-up

The verified domain property remains available. On recheck, both submitted
sitemaps still showed "Couldn't fetch" with zero discovered pages, and the
overview said data was processing. Earlier real live URL inspections passed;
neither result establishes indexing. Preserve the distinction while Google's
new-property reports settle and investigate any subsequently reported cause.

Remaining operator steps: verify article body retrieval after the narrowly
scoped firewall exception;
recheck indexing and search queries after reporting data becomes available.
Repeat the fixed natural-discovery set on a later date under recorded conditions. No outcome is marked
successful merely because a tool is installed or a sitemap was submitted.

## Core guide review (#190)

The November 28 editorial pass reviews five first-party priority pages and
expands the search-discovery and optional-Ghost guides without changing their
URLs. Search instructions were checked against Google's current Search, Sitemaps,
URL Inspection and recrawl documentation. Ghost instructions were checked against
its Content API documentation and Sextant's build adapter and lifecycle behavior.
The [editorial record](CONTENT-REVIEW.md#first-party-core-page-review-190) keeps
per-page decisions and unresolved limits, including the separate license issue.

Validation passed: formatting, lint (two existing SaaS warnings, no errors),
workspace typechecking, import boundaries, all 462 unit tests, the content build,
and the local-content and Ghost lifecycle suites. The public-origin build retains
108 discoverable URLs, with valid metadata, links, RSS and Pagefind output.

Browser reading checks used 1440px desktop and 390px mobile widths. The expanded
search diagnosis was changed from a cramped three-column table to readable
status paragraphs after the mobile check. Both guides retain working mobile
outlines, valid anchors and no page-wide horizontal overflow; long code lines
scroll inside their code blocks. Pagefind finds both expanded guides and their
new sections. The Ghost tests use controlled fixtures; this change does not
repeat hosted provider acceptance or claim that an adopter's instance is ready.

Follow-up is operator-run; no recurring scheduler is required by the template or
this editorial change. Actual Google indexing and AI citation remain external
observations, not outcomes of an editorial build.

## Manual follow-up after content review (#194, November 28, 2026)

The five priority URLs (product home, content home, search checklist, Ghost guide
and independent-deployment guide) still report "URL is not on Google" and
"URL is unknown to Google". No referring sitemap or last crawl is reported.
Both sitemap submissions still report "Couldn't fetch" and zero discovered
pages. These are observed platform outcomes; a readable public response or
earlier successful live URL test does not supersede them. No repeated sitemap
submission, indexing-success claim or unverified firewall change was made.

A new manual Perplexity sample completed all ten fixed questions in separate
signed-in conversations, using the Free plan and Search mode with English
questions and the documented search/citation prefix. The UI did not display a
model identity. All ten returned substantive answers and populated source panels.
The [sanitized observation ledger](DISCOVERY-SAMPLE-2026-11-28.json) records
timestamps and outcomes: 0/10 Sextant mentions, 0/10 product/content citations
and 0/10 repository citations. Full answers, inline links and source panels are
retained privately. A search-result/source-panel URL is not automatically a
body citation; neither surface contained the project in this sample.

A separate direct-URL diagnostic asked Perplexity to read the search checklist
and report the exact title and three headings. It explicitly reported a fetch
failure and declined to infer the body. Echoing the requested URL is not a
verified citation. This diagnostic is excluded from the natural-discovery
denominator. These observations cannot be compared causally with the earlier
signed-out ChatGPT sample or the single BeatGEO collection: provider, login and
collection conditions differ.

Implementation and editorial work (#187, #192, #193) address factual accuracy,
license declarations, stable legacy redirects and practical database adoption.
They do not establish search rankings or AI recommendations. Keep #194 open for
actual successful sitemap processing, core-page indexing and article-body
retrieval. Review again when the platform reports a changed state or during the
next manual maintenance session; no scheduler or persistent local monitor is
required. Preserve failed observations instead of repeatedly asking until a
favorable answer appears.

The final Cloudflare Security Events review filtered the preceding 24 hours by
Perplexity User-Agent. The sampled list had no newer correlated provider request
than the earlier observations (latest listed probes at 15:14 CST; official
provider rule matches at 13:51 CST). This cannot establish absence of traffic or
the cause of the later provider fetch failure. The narrow existing exception was
left unchanged; neither blanket bot-security disablement nor UA-only allowlisting
is justified by this evidence.

The local database guide walkthrough passed in a freshly generated D1 project:
frozen installation, migration, signup, logout protection and repeat login with
one persisted signup credit grant. The isolated PostgreSQL integration command
passed 98 tests with 11 existing configuration-dependent skips. The combined
content change has 29 canonical pages and 81 preserved aliases; counts describe
the publication inventory, not search indexing.

A direct Google `site:sextant.785777.xyz` query returned no matching results.
An exact repository-name query did not expose the project in the visible organic
results. These search samples supplement Search Console; they are not complete
index inventories and do not prove permanent absence from every search result.

## Product sitemap response-header correction (#228, November 30, 2026)

A fresh unauthenticated production check found both submitted sitemap URLs return
HTTP 200 with valid XML (26 product URLs and 31 guide URLs). The product sitemap
also returned `X-Robots-Tag: noindex`; the guide sitemap did not. The SaaS server
entry attached this header unconditionally to both `/sitemap.xml` and
`/robots.txt`, including when the public site was indexable. Google's Sitemaps
report documentation says a sitemap response header can be used to prevent
Google from visiting that sitemap. PR #229 (`6852f0f`) removed the header from
the public product sitemap while preserving it for `NO_INDEX=true` previews and
the existing robots.txt response. The change passed formatting, lint (two
existing warnings), boundaries, license checks, typecheck, builds, unit tests,
focused public SEO browser acceptance (7/7), full main CI and both deployments.

Post-deploy checks on November 30 confirm the product sitemap returns HTTP 200,
XML with 26 URLs and no `X-Robots-Tag`; the guide sitemap returns HTTP 200, XML
with 31 URLs and no such header. Google Search Console accepted one resubmission
of the corrected product sitemap on November 30, but the report still said
"Couldn't fetch" with zero discovered pages at the time of recheck. The guide
sitemap still has the same failure despite never returning the noindex header.
Therefore the removed header was a real defect and plausible product-side
contributor, not the established root cause of sitemap processing failures. No
repeated submission or security-policy relaxation was made. Continue #194 for a
later report change, successful processing, indexing and natural discovery
outcomes. Google documentation:
[Sitemaps report](https://support.google.com/webmasters/answer/7451001?hl=en).

## Public AI retrieval policy (#243)

On 2026-12-01, inspection of the signed-in Cloudflare dashboard confirmed Search
and Training Allow, Agents Block on pages with ads, each listed personal agent
Allow, and Bot Preference Sync enabled. The zone-wide managed prelude disallowed
ChatGPT-User, Claude-User and Perplexity-User on both Sextant origins despite HTTP
200 responses. The panel exposes behavior/individual-agent controls, not a host
filter. No Cloudflare setting or WAF rule was changed during this repair.

The application policy uses the explicit `seo.allowAiRetrieval` option documented
in [SEO-GEO.md](SEO-GEO.md#explicit-public-ai-retrieval-policy). Matching named
groups combine; their public Allow wins an equal root Disallow, while longer
private exclusions still win. The option affects only hosts serving these apps.
The existing #237 training-crawler rule and sibling policies remain in place.
Rollback is to set the option to false and deploy both applications; no zone
rollback is necessary. Cloudflare's managed prelude remains visible in the
response, so evaluate the complete merged policy rather than a Disallow line in
isolation. Crawlers with nonstandard parsers may interpret it differently.

Local validation passed formatting, lint (two existing warnings), boundaries,
types, 488 unit tests, both builds and three public SEO browser configurations
(20 passed, one disabled-blog skip). Tests cover a representative managed prefix,
all three agents, private routes, unrelated agents, absent/disabled configuration
and noindex mode.
Deployment and live results will be recorded after this PR's checks and rollout.

References checked on 2026-12-01:

- [Cloudflare AI Crawler and Agent access policies](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/)
- [Cloudflare managed robots and Bot Preference Sync](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/)
- [RFC 9309 section 2.2](https://www.rfc-editor.org/rfc/rfc9309.html#section-2.2)
