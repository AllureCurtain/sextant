# Open-source SEO and GEO operator tools

Reviewed November 29, 2026, Asia/Shanghai, for #221. These tools were run against
the real Sextant origins. They are optional local operator services, separate
from template dependencies, Workers, CI and recurring monitoring. Installation
and audit scores are not evidence of acquisition. Outcome issue #194 remains open.

The sanitized [run evidence](evidence/seo-tools-20261129.json) records source pins,
audit IDs, timestamps, findings and identity-verification limits. Raw reports,
private credentials and Docker volumes remain in the operator environment.

## Reviewed versions and roles

| Tool                                                 | Source revision                            | Use in this acceptance                                                               |
| ---------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| [SEOnaut](https://github.com/StJudeWasHere/seonaut)  | `a67387fe63a291be2ba49dd02399f20e453eb8b5` | Independent link, metadata and resource crawl of both origins                        |
| [OpenSEO](https://github.com/every-app/open-seo)     | `6f68494e92a695db17f4b22da25e84b9bf1e582c` | Two completed audits, separate projects and saved query-to-page context              |
| [GEOInflow](https://github.com/yaojingang/GEOInflow) | `7007a2f533e689031b1ebddfe88e80daa005e330` | Separate production inventories and upstream identity checks on real security events |

All three application repositories use MIT. Keep their upstream license/notices
and dependency inventories. GEOInflow also includes separately licensed geography
datasets, including DB-IP and GeoNames attribution. None of these repositories or
their dependencies is vendored into Sextant.

The tested SEOnaut image is
`ghcr.io/stjudewashere/seonaut@sha256:d18721b6c07f333694ebe241d06442827ad56e343d34103051a3e5028f1697d9`.
It required `linux/amd64` emulation on this ARM host; its image revision matched
the source pin. The OpenSEO standalone image is
`ghcr.io/every-app/open-seo-standalone@sha256:56a97ad042287d7a7aa252db55aaaea795b5357cef1f41c47fceb86de97a1a80`.
Its revision also matched. GEOInflow v1.2.0 was built with the official guarded
deployment script from the clean pinned checkout; local image ID is
`sha256:392bb18a12675493728c2f2c5c631d289f781c83ffc69677386ea6fea19aff52`.

## Actual audit results

| Tool                     | Product origin                                | Guidebook origin                              |
| ------------------------ | --------------------------------------------- | --------------------------------------------- |
| SEOnaut                  | 36 URLs, 0 critical, 39 alerts                | 44 URLs, 0 critical, 34 alerts                |
| OpenSEO                  | 27 pages, completed, no critical issue groups | 34 pages, completed, no critical issue groups |
| GEOInflow sitemap import | 26 canonical inventory URLs accepted          | 31 canonical inventory URLs accepted          |

Origins are `https://sextant.785777.xyz` and
`https://guides.sextant.785777.xyz`. Counts are not interchangeable: SEOnaut also
fetches referenced resources, OpenSEO follows additional links/pagination, and
sitemaps contain the authored canonical inventory. SEOnaut's product CSV had 38
rows while its dashboard reported 36 crawled URLs; use the labeled dashboard
metric rather than silently treating CSV rows as pages.

SEOnaut respected robots, skipped nofollow/noindex, used the sitemap, stayed off
subdomains and did not check external destinations or create WACZ archives. Its
built-in crawl ceiling is 20,000, with a random 0–1,500 ms delay and ten-second
HTTP timeout. The small known inventories exhausted naturally in 38/43 seconds;
there was no configured 80-page limit or fixed one-request-per-second rate in
SEOnaut. For a larger site, assess its scope before starting and stop an unexpected
expansion from the crawl screen.

OpenSEO was explicitly bounded at 80 pages per origin, same-origin and robots-aware,
with JavaScript rendering and Lighthouse disabled. Both audits completed without
a crawl-stop error. The product audit ran 07:18:30–07:19:03 UTC; the guidebook audit
ran 07:18:58–07:19:40 UTC. These are local audit requests, not verified search bots.

### Findings accepted and rejected

- Both crawlers found product `/terms` and `/cookies` as orphan pages. Live DOM
  inspection also found no homepage links to Privacy, Terms or Cookies. #222 /
  PR #223 adds all three to the existing shared footer configuration. This is a
  visitor-navigation and crawl-path repair, not a ranking claim.
- Both flagged the identical descriptions on `/blog` and `/blog?page=2`. The
  listing pages already have distinct titles and self-canonicals. The shared
  description accurately identifies the same paginated publication; no filler
  or description deletion was applied merely to clear the warning.
- Most other findings were description/title lengths and word-count heuristics.
  OpenSEO's sole thin-content guidebook result was the search interface. Product
  results included tools, contact, legal, example and listing pages. Their useful
  purpose must be reviewed individually; a word threshold is not a content verdict.
- SEOnaut's missing image-dimension warnings concern the two interactive tool
  previews. Their CSS already reserves square or 1200:630 space; no layout-shift
  defect was demonstrated. The reports did not justify arbitrary dimension changes.
- `rss.xml` returned `application/xml`; the Cloudflare beacon returned JavaScript.
  The MIME warnings did not establish invalid responses. Legitimate primary-source
  links were retained as ordinary followed links.
- HSTS/CSP/nosniff warnings are security-review inputs, not a reason to impose a
  sitewide policy from an SEO score. Local/proxied TTFB is not global field performance.

## OpenSEO workflow without paid data

The standalone stack runs only on loopback at `http://localhost:4311`, using its
supported `AUTH_MODE=local_noauth`. Never expose that configuration publicly.
Use upstream password mode if broader access is needed. Generated storage secrets
are private, and the storage/runtime services have no host-published ports.

The `/mcp` endpoint was exercised with `tools/list`, `list_projects`,
`create_project`, `run_site_audit`, `get_audit_status`, `get_audit_issues`,
`get_audit_pages`, `get_project_context` and `update_project_context`.
Discover schemas before calling them; retain the returned IDs and poll existing
audits rather than starting duplicates. The tested audit arguments are:

```json
{
  "projectId": "<existing-project-id>",
  "url": "https://sextant.785777.xyz/",
  "maxPages": 80,
  "renderJavaScript": false,
  "runLighthouse": false
}
```

Both projects use the configured public brand `Sextant` and retain business scope, current goals, writing constraints and
five existing destinations from [the acquisition map](ACQUISITION-REVIEW.md).
These are editorial target intents, not measured rankings. The US/English project
market (`2840`/`en`) is an explicit research default, not a claim about the owner's
location, and no paid market data was fetched.

Keyword volumes, backlinks and paid SERP/AI research remain unavailable without
their provider credentials. Search Console integration requires configured Google
OAuth credentials in this self-host; a browser login does not supply them. No
subscription, API-data purchase or model key was added. Continue to use the existing
Search Console account for its actual indexing/performance observations.
The UI still displays a DataForSEO setup banner; it does not negate the completed
local audit and context operations recorded above.

## GEOInflow inventory and crawler evidence

The official deployment runs on `http://127.0.0.1:3002`. Its initial administrator
password was replaced with a generated local password. The account uses
Asia/Shanghai. Two new Sextant websites contain the actual product/guidebook
sitemaps (26/31 accepted URLs); the bundled demonstration website is separate and
its traffic must never be included in Sextant evidence. No second browser tracker
was installed alongside the existing PostHog integration.

Three retained Cloudflare security events from November 28 were evaluated with
GEOInflow's unmodified `classifyBot`, `checkRangeSource` and
`verifyBotIpEvidence` source functions in the built image:

| UTC time | Host/path               | Recorded security action |
| -------- | ----------------------- | ------------------------ |
| 05:30:23 | Guidebook `/`           | block                    |
| 05:51:34 | Product `/og-image.png` | block                    |
| 05:51:30 | Product `/`             | skip                     |

The bundled October 15 IP snapshot was rejected as `stale_snapshot`. A fresh
official Perplexity feed captured November 29 at 07:29:09 UTC contains 21 prefixes;
its publication timestamp is November 18. Replaying that captured official JSON
through the upstream validator identified 17 additions and four removals against
the eight-prefix baseline, returning `candidate` / `prefix_churn`. The fresh
snapshot matched all three event IPs as `verified_range` in the isolated check.
It was not silently published as an approved in-app range set or a Cloudflare rule.
Fresh retrieval time and feed publication time are distinct measurements.

This validates an IP-range match for the recorded UA/time, not complete provider
authentication, historical range ownership, an HTTP success, indexing or citation.
The events have no response status/bytes. They were therefore not imported as HTTP
access logs: assigning 403 to `block` or 200 to `skip` would invent measurements.
The retained `sampleInterval=1` records do not establish full host/path log coverage.

The real-site GEOInflow page correctly displays missing-collection states rather
than a measured zero. Public diagnostic probes also require its separate DNS TXT
ownership verification; that workflow was not enabled. Full request analytics
requires genuine status-bearing logs, trusted source IPs, explicit coverage and
retention. Cloudflare automatic delivery additionally needs its supported OAuth,
public HTTPS receiver and actual account entitlement/cost review; no paid Logpush
or new public receiver was enabled. These are remaining data inputs, not a reason
to fabricate an attractive dashboard.

## Local lifecycle and repeatable use

Operator root: `.sextant.local/seo-tool-evaluation` (gitignored). The local checkout
pins are in `versions.json`; the full upstream LICENSE/NOTICE files are retained.
Credentials are in mode-0600 files. Start only the tool needed for a manual review:

```bash
# From the Sextant repository root.
docker compose --env-file .sextant.local/seo-tool-evaluation/seonaut.env -f .sextant.local/seo-tool-evaluation/seonaut.compose.json up -d
docker compose --env-file .sextant.local/seo-tool-evaluation/open-seo/deploy/standalone/.env -p sextant-openseo -f .sextant.local/seo-tool-evaluation/open-seo/deploy/standalone/compose.yaml up -d
docker compose --env-file .sextant.local/seo-tool-evaluation/GEOInflow/.env -p sextant-geoinflow -f .sextant.local/seo-tool-evaluation/GEOInflow/docker-compose.liekan.yml up -d
```

SEOnaut is at `http://localhost:4310`. Each command can be repeated with `stop`
instead of `up -d` when finished. Stop only these named projects, preserve volumes
for history and never run global Docker cleanup. The initial GEOInflow build used
its official five-GiB/one-CPU isolated builder with the resource guard intact;
normal restarts reuse the image. All three stacks are operator services, with no
new scheduled task. The private credential files and volumes are not portable
template configuration and must be backed up separately if the operator needs them.

For the next review, reuse projects, retain raw exports with timestamps, compare
accepted defects against source/live output, and open focused issues before code
changes. Refresh official crawler sources and review large range changes before
using their identity results. Compare complete, equal reporting windows for search
queries/clicks, fixed-prompt citations and actual adoption. Useful evidence can
close a defect; a higher tool score cannot close #194.
