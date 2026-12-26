# SEO and GEO

Sextant provides crawlable public pages, truthful metadata and a publication
workflow. SEO concerns search discovery; GEO here means making useful, sourced
content easy for generative search systems to understand and cite. Neither is a
promise of indexing, ranking or AI citations.

## Two origins, two content responsibilities

| Surface            | Content                                                        | Configuration and implementation                                     |
| ------------------ | -------------------------------------------------------------- | -------------------------------------------------------------------- |
| Astro content site | Acquisition guides, use cases, comparisons and topic/Q&A pages | `apps/content/src/data/publications.ts`, `keywords.ts`, `lib/geo.ts` |
| SaaS public pages  | Product/pricing/tools/docs and its own Markdown blog           | `apps/saas/src/lib/public-seo.ts`, `src/content/blog/`               |
| SaaS private pages | Account, dashboard, billing operations and admin               | Authentication/authorization plus noindex; excluded from sitemap     |

Each app's `PUBLIC_SITE_URL` is **its own canonical origin**. The content build's
`PUBLIC_SAAS_SITE_URL` points to the product. These variables have the same names
in different environments; do not give both apps the same origin accidentally.
The content site and SaaS blog are independent. Choose one home for an article
and link to it; do not publish an identical article on both by default.

## What is generated today

| Capability          | Content site                                                                                  | SaaS site                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| HTML                | Static Astro pages with readable body text                                                    | TanStack Start SSR for public routes                                                             |
| Page identity       | Title, description, canonical, Open Graph and Twitter metadata                                | Curated page metadata plus blog-specific title/excerpt/image                                     |
| Structured data     | Article, FAQPage and guide breadcrumbs; guide author/date/source fields match visible content | Template SoftwareSourceCode / product SoftwareApplication with Organization                      |
| Discovery           | `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`, public manifest                 | `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`; enabled public routes/blog entries |
| Site search         | Pagefind generated after publication validation                                               | No shared Pagefind/content-pipeline import                                                       |
| Publication changes | Draft/published/withdrawn states, stable IDs/slugs, aliases generating 301 redirects          | Independent validated Markdown blog and configurable visibility                                  |
| Product attribution | Authored guide campaign and product entry URL                                                 | Optional consent-controlled PostHog conversion events                                            |

Shared generators live in [`packages/seo`](../packages/seo/src/index.ts).
Content uses [`lib/geo.ts`](../apps/content/src/lib/geo.ts) and
[`Base.astro`](../apps/content/src/layouts/Base.astro). SaaS metadata and public
route selection live in [`public-seo.ts`](../apps/saas/src/lib/public-seo.ts).
Adding a new public SaaS route requires adding its metadata entry and checking
capability visibility; private routes must stay outside that list.

`llms.txt` is a convenience export for consumers that choose to read it. It is
not a required search integration or proof that an AI system crawls the site.
Retrieval clients fetch llms files out of page context, so both apps emit
absolute URLs in llms links and rewrite root-relative markdown links inside
inlined bodies to the canonical origin using the shared `absoluteMarkdownLinks`
helper. SaaS blog HTML and authored Markdown remain unchanged; disabled blogs and
noindex deployments still omit their bodies from these exports.
FAQ markup describes visible Q&A content; do not market it as guaranteed special
search presentation. Google explains that its AI search features rely on the
usual search fundamentals and require no special AI markup or machine-readable
AI file in its [AI features guidance](https://developers.google.com/search/docs/appearance/ai-features).

The [Harbor Notes case](archive/LOCAL-ADOPTION-CASE.md) supplies a reproducible maintainer-run local setup example with exact revision, warm-cache timing and explicit cloud/adoption limits.

## Publish useful material

For the reference template's adoption path, see the
[selection review](archive/TEMPLATE-SELECTION-REVIEW.md). It maps natural selection
questions to implementation evidence and uses external diagnostic tools without
adding template dependencies. Lexical/structural checks are manual-review inputs,
not recommendation scores. Keep product adoption, demo registrations and AI
answer observations separate.

The [acquisition review](archive/ACQUISITION-REVIEW.md) adds dated search-intent samples,
primary-source alternative comparisons, a canonical page map and ten prioritized
actions. Missing query, backlink or indexing data remain explicit; a completed
technical audit does not complete the acquisition strategy or its outcomes.

1. Choose a concrete reader problem and one durable URL. Prefer an original
   tutorial, comparison with explicit criteria, or a verified product workflow.
2. Add a `draft` in `apps/content/src/data/publications.ts`: permanent ID, stable
   slug, type, author, real publication/update dates, description, sources and body.
3. Answer the main question early. Add evidence, examples, limitations and source
   links; make the author and substantive update date visible. Human review is
   required for factual accuracy and image permissions.
4. Link related published guides. Add a product action only when it helps the
   reader; permitted targets are `/`, `/signup`, `/pricing` and `/tools`.
5. Set `published` after review. The build rejects duplicate IDs/paths, invalid or
   future publication dates and references to unpublished content. Rename slugs
   with `aliases`; withdrawal removes the page and its aliases and returns 404,
   not a retained archive or permanent 410.
6. Review the generated page, its search result and its product destination on
   desktop and mobile. See [content publishing](CONTENT-PUBLISHING.md).

The reference contains ten topics; its 80 former standalone answers now redirect
to existing topic Q&A anchors after per-page review (#193).
Its page count demonstrates route generation, not editorial quality. Replace
these examples for your product; keep a new short answer on the topic Q&A page
unless it has enough independent value to opt into `standalone: true`. A source
URL/date passing validation does not make a claim true.

Optional [Ghost](GHOST.md) imports public posts into the same validation/search
pipeline at build time. It is an editorial source, not an automatic SEO booster.
PostHog measures consented product conversion, not search-engine indexing.
Chatwoot is support chat and has no role in generating SEO pages.

## Template adoption measurement

[Adoption measurement](archive/ADOPTION-MEASUREMENT.md) defines consented source/setup events and local project evidence. Search exposure, article reading, template entry intent, project creation, deployment and demo conversion are separate observations. Browser identities are not linked to CLI reports.

## Indexing controls

- Content builds with placeholder/local origins or `PUBLIC_NO_INDEX=true` emit
  noindex pages and empty sitemap/llms discovery lists. Draft bodies are never
  emitted. Pagefind remains usable for published local previews.
- SaaS `NO_INDEX=true` makes the sitemap empty and applies noindex metadata/headers.
  Invalid canonical origins suppress canonical indexing; sitemap returns 503.
  Do not assume the content app's placeholder rules automatically apply to SaaS.
- Robots/noindex are crawler directives, not privacy controls. Authentication
  must protect private data; do not deploy confidential drafts as public previews.
- Product exports still require an explicit launch review. Verify the built and
  deployed output after changing origins or indexing flags.

See [public SaaS discovery](PUBLIC-SEO.md) and
[launch configuration](LAUNCH-CONFIGURATION.md) for deployment details.

## Validate the implementation

Run these from an isolated checkout, sequentially because the fixture runners
modify temporary configuration and use local test servers:

```bash
pnpm build:content
pnpm test:content
pnpm test:seo
pnpm test:growth:browser
```

The content build checks canonical links, headings, descriptions, JSON-LD syntax,
internal links/anchors and sitemap parity before Pagefind runs. The content
lifecycle suite exercises draft, publish, edit/rename, noindex and withdrawal.
The SaaS SEO suite checks indexing and blog visibility. Growth browser acceptance
covers search/product entry and optional analytics handoff. These are technical
checks; they do not ask search engines to index or validate factual content.

## Launch and measure outcomes

For each real product:

- Configure final HTTPS domains, canonical origins, social images and public
  indexing flags. Verify redirects, sitemap URLs, renderable content and mobile
  behavior on the deployed host. Content directory pages use trailing slashes consistently in links, canonicals,
  structured data, sitemap and llms links. Old unsuffixed URLs redirect with 307;
  renamed guide aliases use 301 directly to the final URL. Run
  `pnpm test:content:urls` and verify the same behavior on the deployed host.
- Verify each domain in your search webmaster tools and submit its sitemap. Inspect
  representative URLs, then record dated indexing, impressions and clicks. These
  external account actions belong to the deployed site owner; see the dated
  project rollout record below.
- Follow the [sample-content review inventory](archive/CONTENT-REVIEW.md) before adoption.
  Review crawl errors, duplicates and thin pages. Fix the content and links before
  increasing page count. Measure performance on real pages; the framework choice
  alone does not establish Core Web Vitals results.
- Use a small, documented set of relevant questions to observe generative search
  mentions/citations. Record date, product/system, query, cited URL and evidence;
  repeated observations are more useful than a single favorable answer.
- If using PostHog, relate consented article-to-product visits to signup and useful
  product actions. Keep search exposure and on-site conversion as separate metrics.

The current acceptance evidence establishes build/lifecycle behavior, public
HTTP outputs and selected provider flows. Search rankings and customer acquisition remain unestablished. Dated AI answer
samples, when collected, belong to the observation ledger and are not population-wide visibility measures. See [growth acceptance](archive/GROWTH-PROVIDER-ACCEPTANCE.md)
and the [verification index](README.md#verification-and-evidence).

## November 28 discovery additions

The [content hub](CONTENT-HUB.md) adds article-specific Open Graph/Twitter covers,
a default share image, a head-linked RSS summary feed, visible heading outlines
and responsive navigation. Metadata and feed links are validated against the
public inventory. These changes help readers navigate and share the site; they
are not evidence of a ranking improvement.

After the final domains resolve over HTTPS, record the following separately:

1. Verify the intended property in Google Search Console using Google's exact
   supplied verification value. A domain property uses DNS; URL-prefix methods
   apply to their specific URL scope. Submit each app's sitemap.
2. Inspect the homepage and a small set of useful articles. Record both the live
   test and the indexed result, including Google's selected canonical and any
   exclusions. A live test passing is not proof of indexing.
3. Establish dated impressions/clicks and relevant conversion baselines. Google
   AI search appearances are included in Search Console's Web search reporting;
   do not invent an independent AI-citation count from that aggregate report.
4. Record any directly observed AI citation with platform, date, query and exact
   destination URL. Treat such observations as samples, not an exhaustive census.

Google's [AI search guidance](https://developers.google.com/search/docs/appearance/ai-features)
requires no special AI text file or additional structured-data type for inclusion.
Keep the optional llms exports, while prioritizing useful visible answers,
accessible pages and sources that support the claims. Search registration does
not purchase or guarantee organic ranking; advertising and provider hosting are
separate costs. The rollout's technical checks do not establish search inclusion.

## November 30 site-side acquisition fixes

The reference template homepage now links to the sourced selection guide on the
separate content origin with the descriptive anchor “Cloudflare SaaS starter
guides”. The guidebook homepage uses a specific browser title, “Cloudflare SaaS
Starter Guides | Sextant”, and a visible heading that explains its choose-and-
deploy purpose. Template-mode pricing metadata identifies the hosted demo and
states that the MIT template is free; product-mode pricing metadata remains
configurable.

Template-mode homepage JSON-LD describes the repository as `SoftwareSourceCode`
with the verified GitHub repository, MIT license, TypeScript and Cloudflare
Workers facts, plus the Organization identity. Product-mode homepages retain the
`SoftwareApplication` representation. Project creation clears the reference
content origin so a generated project does not inherit the demo's cross-site
link. These changes improve intent matching and navigation; they do not prove
Google indexing, ranking, conversions or AI citations. The unresolved Google
sitemap reports remain tracked in issue #194.

## Domain migration — December 26, 2026

The public demo origins migrated from `https://sextant.785777.xyz` and
`https://guides.sextant.785777.xyz` to `https://sextant.ofyao.com` and
`https://guides.sextant.ofyao.com` (with 301 redirects from the legacy hosts).

## Project rollout record — November 28, 2026

At initial rollout on November 28, 2026, the Sextant demo used `https://sextant.785777.xyz` and
`https://guides.sextant.785777.xyz` (before migrating to `https://sextant.ofyao.com` and
`https://guides.sextant.ofyao.com` on December 26, 2026). Cloudflare Custom Domains provided HTTPS,
and the deployed canonical URLs and sitemap origins matched those hosts. The domain
property `sextant.785777.xyz` was verified in Google Search Console using a dedicated
subdomain TXT record. Both sitemap submissions were accepted, though the initial
report showed "Couldn't fetch" and the content homepage was not yet indexed. A separate
Google live inspection of the content homepage at 11:00 CST successfully fetched
the page and reported it eligible for indexing. A successful live test or sitemap
submission is not proof of indexing. The deployment progress note tracked later
observations; no search traffic or AI citation outcome was established at rollout.
Template adopters must configure their own properties.

## Deployed checks and optional operator tools

The November 29 [OpenSEO, SEOnaut and GEOInflow operator record](archive/SEO-TOOL-OPERATIONS.md)
contains real two-origin audits, saved page-planning context, canonical inventories
and a bounded check of actual crawler security events. It documents accepted fixes,
heuristic warnings and missing log/provider inputs separately from search outcomes.

Run `pnpm audit:discovery` with explicit public page URLs after deployment.
See [discovery operations](DISCOVERY-OPERATIONS.md) for bounds, crawler-purpose
interpretation, Cloudflare diagnosis, the optional standalone BeatGEO workbench
and a fixed ten-question observation set. Synthetic UA probes never establish
verified crawler access, indexing or citations.

## Explicit public AI retrieval policy

`packages/site-config/src/site.ts` sets `seo.allowAiRetrieval: true` for the
reference site. The shared robots generator emits a named group for ChatGPT-User,
Claude-User and Perplexity-User only on indexable deployments. Each named group
allows public paths and repeats the SaaS private/account path exclusions, since
named user agents do not inherit the wildcard group's rules. Set this option to
`false` or omit it when adopting a site that should retain provider-managed
retrieval restrictions. No environment variable or zone-wide change is required.

This deliberately overrides an equal `Disallow: /` in a provider's prepended
same-agent group: RFC 9309 section 2.2 requires matching groups to be combined and
recommends Allow for an equal-length match. Longer private-path exclusions still
win. Other named agents and sibling hosts retain their existing policy. This
changes robots preferences only; it cannot bypass WAF enforcement or establish
actual provider retrieval, indexing or citations. See
[the acceptance record](archive/DISCOVERY-ACCEPTANCE.md#public-ai-retrieval-policy-243).
