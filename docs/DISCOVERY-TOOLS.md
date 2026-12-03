# Optional discovery tools

External auditing and reporting tools belong to the operator environment. Sextant
ships no BeatGEO, Ahrefs or SiteOne runtime dependency. None of these tools proves
indexing or AI recommendations by itself. Outcome acceptance remains separate in
[the discovery ledger](archive/DISCOVERY-ACCEPTANCE.md).

## Bing Webmaster Tools

Add each intended HTTPS origin, verify ownership using the exact DNS or file
value Bing supplies, then submit its actual sitemap URL from robots.txt. Check
sitemap processing and URL inspection separately. AI Performance covers supported
Microsoft and partner experiences; it is not a universal ChatGPT citation log.
Keep timestamps and report scope when recording citations or zero-data results.

## Optional IndexNow ownership files

The post-build command prepares an ownership proof without making network calls:

```bash
pnpm build:content
pnpm indexnow:prepare content
pnpm deploy:content
```

Export `INDEXNOW_KEY` in the tooling environment before the preparation command.
Use a separately generated 32-character lowercase hexadecimal key per app. Do not
put it in public site configuration, source control, a command-line argument or a
Worker binding. The proof must necessarily be publicly retrievable by IndexNow;
GitHub secrets protect the source/configuration, not the published proof file.
The command only writes `dist/client/indexnow-<key>.txt`, containing exactly the
key. It does not embed the key in JavaScript, the sitemap or the navigation.

For the SaaS app, use `pnpm build:saas`, `pnpm indexnow:prepare saas`, then
`pnpm deploy:saas`. Preparation must follow every fresh build. Local dev servers
do not publish the proof automatically. An empty/unset key disables the feature
and removes only matching generated proofs whose contents match their filenames;
invalid configuration fails before modifying output. Key rotation removes the
old proof on the next deployment. Unrelated assets and symlinks are preserved.

Main-branch deployments read `SAAS_INDEXNOW_KEY` and `CONTENT_INDEXNOW_KEY` from
GitHub secrets. The Ghost rebuild also reads `CONTENT_INDEXNOW_KEY`, so a content
publish retains ownership. The preparation step runs after the content artifact
is retained; any deployment using an older artifact must prepare its proof again.
PR builds have no keys and remain opt-out. There is no scheduled submission job.

After deployment, verify the exact host's proof URL returns 200 without redirects
and an exact matching body. Submit one bounded JSON batch per host to the official
IndexNow endpoint with `host`, `key`, `keyLocation` and `urlList`. `keyLocation`
must be that host's root-level `indexnow-<key>.txt` URL. The host and each changed
URL must agree; review canonical, robots and indexing eligibility first. Never
include account/admin paths, previews, URL fragments or another deployment.

Only send genuinely created, updated or removed URLs. Retain the reviewed URL
list, time and response privately, without publishing the key. Do not resubmit an
unchanged list in a loop. HTTP 200 acknowledges receipt; 202 means ownership
validation is still pending. Neither means the pages were crawled, indexed or
cited. Recheck the provider's reports before taking further action.

The protocol allows other key formats and locations; the template deliberately
uses one narrow, predictable file format. IndexNow cannot force indexing or
recommendations, and Google Search Console remains a separate workflow.

## Cloudflare crawler diagnostics

Use AI Crawl Control and security events to inspect actual operator/host/path and
status data. Some referral metrics require a paid plan. Keep synthetic probes
labeled separately. A successful HTTP response does not establish useful article
retrieval, and a sampled event view cannot establish absence of traffic.

Preserve the existing narrow provider exception until new correlated evidence
justifies a change. Do not disable protection for the entire shared DNS zone.
Crawler Hints is an optional site-wide cache-signal feature; it is not required
for the exact-host manual IndexNow workflow.

## Ahrefs Free

Verify only the intended project sites, using DNS or a supported ownership method.
Use Site Explorer for known backlinks and keywords and Site Audit for actionable
technical findings. Keep scheduled crawling disabled for a manual-only workflow.
An empty external-link report does not prove no link exists. No analytics script
or paid subscription is required for this use.

## Local SiteOne audit

Install the pinned upstream release outside this repository and keep its LICENSE,
revision and release checksum. Start with a sitemap from the live robots.txt,
HTML-only crawling, one worker, a one-request-per-second cap, a finite URL limit
and a timeout. Keep reports private; do not enable report uploads, email,
background servers, browser rendering or optional paid model analysis by default.

Record tool version, command, crawl scope, failures and the actual visited count.
A sitemap-only crawl cannot establish that all internal links or assets work.
Missing image-format findings are not actionable when assets were excluded.
Review suggested CSP and cross-origin headers against OAuth, payment and optional
provider behavior before changing them. Quality scores are diagnostic heuristics,
not rankings, Core Web Vitals or AI citation measurements.

## Primary references

- [Bing AI Performance](https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/)
- [IndexNow protocol](https://www.indexnow.org/documentation) and [FAQ](https://www.indexnow.org/faq)
- [Cloudflare AI traffic analysis](https://developers.cloudflare.com/ai-crawl-control/features/analyze-ai-traffic/)
- [Cloudflare Crawler Hints](https://developers.cloudflare.com/cache/advanced-configuration/crawler-hints/)
- [Ahrefs Free](https://ahrefs.com/webmaster-tools)
- [SiteOne Crawler](https://github.com/janreges/siteone-crawler)
