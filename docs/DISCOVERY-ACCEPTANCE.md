# Discovery operations acceptance — November 28, 2026

This record separates implementation acceptance from external search outcomes.
The deployed audit and operator workflow are tracked in #185 / PR #186.

## Implementation

- Manual `pnpm audit:discovery` accepts bounded public HTTPS samples and writes
  sanitized JSON. It does not mutate Cloudflare or submit indexing requests.
- Network boundary, redirects, timeouts, body limits, robots group/path matching,
  Unicode/wildcard handling, HTML directives, challenge responses, sitemap XML,
  partial failures and report redaction have deterministic regression coverage.
- Local formatting, lint, import boundaries, type checks, both app builds and
  462 unit tests passed. The existing discovery guide now includes the workflow;
  content lifecycle and 107 canonical-page Worker URL checks passed afterward.
- Final remote CI, merge and deployed guide verification must be checked for the
  merged revision; local acceptance alone does not establish them.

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

Cloudflare's sampled 24-hour Perplexity security-event filter showed workstation
test requests hitting the managed training-preference rule. No verified provider
request was established from that sample. The real Perplexity direct-URL test
stopped at the provider's login gate. No broad firewall bypass was applied.

## BeatGEO local evaluation

Pinned commit: `026f2c9dde781dc9ca4c8c98e6b27d38e9504bea`. Installation,
bundled PostgreSQL initialization/migration and the loopback UI succeeded. The
Sextant brand includes the content hostname as an additional domain. Its own
website check reported **9 passed / 9 checked / 0 unknown** on the SaaS homepage.
That check does not test every crawler identity or establish AI visibility.

Ten fixed questions were saved. Upstream enables newly added questions and
queues collection by default; before a browser extension was connected, ten
attempts ended as `needs_attention` and produced no successful observations.
All ten questions are now disabled, verified in local storage. These failures
are excluded from mention/citation denominators. The documented setup now calls
out this scheduling behavior explicitly.

BeatBrowser extension connection and signed-in provider collection require the
owner's browser setup. They are not accepted yet. No paid research key or
external Google OAuth connection was added. The optional tool remains outside
the template runtime and dependency graph.

## Initial manual answer sample

Six completed English queries (q01–q06 from the
[fixed set](DISCOVERY-OPERATIONS.md#fixed-initial-observation-set)) were run in
separate ChatGPT signed-out web conversations, asking it to search and cite
sources. Model identity was not displayed. Full answer text and visible source
links are retained privately. The collection method was manual browser use,
not BeatGEO's disconnected runner.

| Metric                         | Observation     |
| ------------------------------ | --------------- |
| Completed answers              | 6               |
| Sextant brand mentions         | 0 / 6           |
| Product/content host citations | 0 / 6           |
| Sextant repository citations   | 0 / 6           |
| Remaining fixed questions      | q07–q10 pending |

Only q01's search-in-progress UI was explicitly captured; the remaining samples
contain linked sources but their transient search indicators were not recorded.
Search was requested in all six. Do not infer that every link was verified or
that all six used an identical retrieval mode. This small sample is not an
estimate of market-wide visibility or proof that Sextant is never cited.

## Search Console and follow-up

The verified domain property remains available. On recheck, both submitted
sitemaps still showed "Couldn't fetch" with zero discovered pages, and the
overview said data was processing. Earlier real live URL inspections passed;
neither result establishes indexing. Preserve the distinction while Google's
new-property reports settle and investigate any subsequently reported cause.

Remaining operator steps: complete the browser extension/provider connection;
finish q07–q10 and the Perplexity direct-URL diagnostic; correlate real provider
traffic before applying a narrowly scoped firewall exception; recheck indexing
and search queries after reporting data becomes available. No outcome is marked
successful merely because a tool is installed or a sitemap was submitted.
