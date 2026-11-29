# Template acquisition evidence and action register

Reviewed on November 29, 2026 for #210. The reference product is the open-source
Sextant template. Its intended reader is a developer selecting and operating a
Cloudflare SaaS starter. A useful conversion is proceeding to source/setup and
creating a suitable project; a demo signup or test payment is a different event.

## Search method and limits

Eight English queries were submitted to Anysearch general search, returning at
most six results each. The sample had no configured country or device. Result
order is provider output, not a verified Google ranking. It is useful for finding
candidate pages and intent, not for estimating demand, search difficulty or
market share. No result was treated as evidence of an alternative's features
until its own documentation or repository was read.

| Query                                                  | Observed result types and examples                                                                                    | Editorial implication                                                                           |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| open source Cloudflare SaaS starter                    | Source repositories, starter homepages; Cloudflare SaaS Stack and Saasflare                                           | Make free-source adoption and actual architecture easy to compare                               |
| TanStack Start SaaS boilerplate Cloudflare             | TanStarter documentation, repositories and framework documentation                                                    | Connect the selection answer to concrete setup evidence                                         |
| Astro TanStack Start separate content SaaS deployments | Hosting docs and implementation articles; no exact-match product in this bounded sample                               | Explain the release boundary with the existing tested walkthrough; demand remains unknown       |
| Cloudflare SaaS starter D1 PostgreSQL                  | Makerkit, database docs and starter repositories                                                                      | Explain implemented adapters separately from a possible database substitution                   |
| TanStarter alternative open source                     | Mixed directories and competing product comparisons; some results confuse frameworks or hosting with starter products | Verify primary sources and avoid repeating directory classifications                            |
| Astro marketing site separate SaaS app                 | Marketing themes and architecture articles                                                                            | Distinguish a public-site theme from an account application plus independent content publishing |
| Cloudflare SaaS boilerplate comparison                 | Directories and comparison pages                                                                                      | Add criteria and sources to the existing selection page instead of another near-duplicate URL   |
| Ghost Astro headless CMS static blog                   | Astro's official integration guide and CMS articles                                                                   | Keep our guide focused on Sextant's import/build/withdrawal workflow                            |

The saved operator search results contain 48 returned entries, including duplicate
domains and irrelevant results. This is not a list of 48 distinct competitors.
There are no measured keyword volumes or organic difficulty scores in this record.

## Primary-source comparison

Read on the review date:

- [TanStarter introduction](https://docs.tanstarter.dev/): TanStack Start/Workers,
  D1, Better Auth, billing integrations and Content Collections. The introduction
  does not establish a separate Astro editorial deployment.
- [Saasflare Starter](https://saasflare.dev/starter): MIT starter, TanStack web and
  Hono API Workers, oRPC, D1 and Alchemy environments. Its frontend/API separation
  answers a different architectural question from editorial/app separation.
- [Makerkit Cloudflare](https://makerkit.dev/cloudflare): Void Pages/React,
  PostgreSQL through Hyperdrive, organizations and a paid source kit. Price and
  operating-cost statements should be read on the vendor page, not frozen as a
  promise in our guide.
- [Cloudflare SaaS Stack](https://github.com/supermemoryai/cloudflare-saas-stack):
  README describes Next.js, NextAuth, D1, Pages and next-on-pages. Check current
  adapter support before adoption; its historical cost claim is not our estimate.

The existing `/guides/choose-sextant/` now includes those alternatives, method,
review date, maintainer interest, direct non-affiliate links and untested-scope
limits. We did not deploy the competitors. Missing evidence is not a claim that
a competitor lacks a feature. No universal winner or ranking score is assigned.

## Query-to-page map

Origins: product = `https://sextant.785777.xyz`; guides =
`https://guides.sextant.785777.xyz`. These are target intents, not achieved rankings.

| Intent and example query                                        | Canonical destination                                 | Supporting route and useful action                                                           |
| --------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Find an open-source Cloudflare SaaS starter                     | Product `/`                                           | Link to source and project creation; retain demo labels                                      |
| Compare Cloudflare starters / evaluate a TanStarter alternative | Guides `/guides/choose-sextant/`                      | Read criteria, then source/setup; link from guidebook and related deployment/database guides |
| Deploy Astro content and TanStack SaaS independently            | Guides `/guides/deploy-astro-and-saas-independently/` | Follow the tested creation/build sequence; link to selection and database guides             |
| Choose a Cloudflare starter with D1 or PostgreSQL               | Guides `/guides/choose-d1-or-postgresql/`             | Select one backend and exercise its isolated acceptance; no automatic migration claim        |
| Add optional Ghost publishing to Astro                          | Guides `/guides/optional-ghost-publishing/`           | Complete a first import and verify edit/withdrawal behavior                                  |
| Keep a product blog and content site distinct                   | Guides `/guides/content-site-and-product-blog/`       | Assign one canonical home to each article; link to independent deployment                    |

The query map deliberately reuses existing pages. Avoid creating separate thin
pages for “best”, “review”, “price” and “alternative” when they answer the same
selection decision. Exact keyword repetition and an arbitrary inbound-link count
are not acceptance criteria.

## Provider observations

All times use Asia/Shanghai on November 29 unless noted.

- At 09:48, both Google sitemap summary rows still reported fetch failure and
  zero discovered pages. The content detail retained November 28 as last read.
- At 09:52, a real Google live inspection of the content sitemap URL reported
  eligibility. This establishes the live inspection outcome for that URL, not
  successful sitemap parsing by the sitemap pipeline or article indexing. A
  sitemap itself does not need to become an organic search result.
- Search Console Performance and Links both reported data processing and asked
  for another visit in about a day. No query-level click/impression or backlink
  export was available. “No data” is not a measured zero.
- A 26-request public audit at 09:50 found both sitemaps valid (26 product and 30
  content URLs), all four explicit pages readable/indexable, and correct
  canonicals. Its two warnings were synthetic PerplexityBot homepage probes;
  these do not identify verified provider traffic.
- At 09:50, Perplexity Search again failed to retrieve the checklist body. At
  09:51, a separate positive-control conversation successfully retrieved the
  Google recrawl documentation, including its real headings and source. This
  narrows the problem but does not identify a blocking layer. The external
  Anysearch extractor independently retrieved our article body.
- Cloudflare's subsequent 24-hour Perplexity-UA event view showed the new local
  synthetic probes and older records, with no newly correlated verified
  provider block explaining the article failure. Sampled events are incomplete.
  The existing narrow exception was retained.
- The earlier Ahrefs coverage baseline reported zero referring domains, organic
  keywords and estimated organic traffic. These remain dated provider estimates,
  not proof of universal absence. Competitor backlink inventories were not
  available from that free owned-site view.

The SandBase catalog exposes DataForSEO keyword-volume and bulk-backlink tools.
Inspection showed provider-reported billing formulas and no free-quota field for
these two endpoints. No billed request or subscription was started. A future
quantified study must define the target market, record the data period and actual
cost, and keep Google Ads advertiser competition separate from organic difficulty.

## Ten prioritized actions

Priority is a judgment based on adoption relevance and observed evidence, not a
predicted traffic gain. “Scope” counts selected investigation targets, not all
pages allegedly affected by an unproven defect.

| Priority | Evidence / reason                                       | Exact action and example                                                                                                                              | Scope                                   | Acceptance / state                                                          |
| -------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------- |
| 1        | Sitemap reports still fail                              | Compare live fetch, XML validity and provider report for each host's `/sitemap.xml`; repair only an evidenced cause                                   | 2 sitemaps                              | Live evidence collected; successful provider processing remains #194        |
| 2        | Perplexity cannot retrieve the article                  | Compare `/guides/search-discovery-checklist/` with a known-readable control and correlate security events                                             | 1 article + 1 control                   | Control passed; target failed; cause and real retrieval remain #194         |
| 3        | Selection intent lacks a sourced alternative comparison | Extend `/guides/choose-sextant/` with architecture, database and adoption criteria plus primary sources                                               | 1 guide                                 | Implemented in #210; requires content checks and release                    |
| 4        | Candidate queries need one destination each             | Maintain the six-row query map above; consolidate overlapping selection questions into existing URLs                                                  | 6 destinations                          | Map complete; reassess with query data when available                       |
| 5        | Homepage small labels have an observed contrast failure | Replace the insufficient text color on the four auth/database badges and billing helper, then verify both themes                                      | 1 product homepage                      | Separate focused correction; lab score is not ranking evidence              |
| 6        | No real-user performance baseline                       | Capture mobile PageSpeed per relevant template; inspect named resources before choosing optimizations                                                 | Homepage, guide, guide index            | Dated lab results recorded below; no field-performance claim                |
| 7        | Search Console has no usable performance rows yet       | Export non-brand queries/pages when processing completes; prioritize relevant high-impression/low-click pages only from actual data                   | 1 domain property                       | Provider data pending; no invented quick wins                               |
| 8        | Backlink coverage is not a competitor gap study         | Keep owned-site baseline; compare target URLs using a defined dataset before proposing link acquisition                                               | 2 owned hosts, selected competing pages | Quantified competitor data pending; no bought links or unsolicited outreach |
| 9        | Credibility needs attributable claims                   | Retain organization authorship, dated implementation sources, comparison method and explicit limits on `/guides/choose-sextant/`                      | 1 revised guide                         | Sources and disclosure added; no invented biography or customer evidence    |
| 10       | Technical checks do not measure recommendation          | Repeat the same ten natural-discovery questions after a meaningful access/content change; record completions, mentions and exact citations separately | Fixed 10-question cohort                | November 28 baseline retained; direct-URL diagnostics excluded              |

## Performance and validation

Mobile PageSpeed at 09:58 for the product homepage: Performance 99,
Accessibility 96, Best Practices 100, SEO 100; LCP 1.8 s, FCP 0.9 s, TBT 10 ms,
CLS 0, Speed Index 2.0 s. The report had no field data. It identified low contrast
on four auth/database badges and the billing helper, approximately 99 KiB of
unused JavaScript and a 140 ms render-blocking opportunity. These are a bounded
lab sample and diagnostic opportunities, not measured user experience or SEO lift.

At 10:00, the existing selection guide scored 98/100/100/100 for performance,
accessibility, best practices and SEO: FCP 1.5 s, LCP 1.6 s, TBT 0 ms, CLS 0,
Speed Index 3.8 s. At 10:02, the guide index scored 99/100/100/100: FCP/LCP
1.5 s, TBT 0 ms, CLS 0, Speed Index 2.6 s. Neither had field data. These reports
precede the comparison content release. The guide's image opportunity was 11 KiB;
the index's was 39 KiB. These modest estimates do not justify an unmeasured
framework rewrite or a claim that the site is slow.

Formatting, lint, import boundaries, workspace type checks, all 476 unit tests
and the content build passed. Lint retained two existing SaaS warnings. The build
validated 30 public pages and 81 redirects. A 390 px browser review exposed narrow
comparison-table columns; the final comparison uses readable per-alternative
subsections instead. Desktop and mobile review passed, with document width equal
to the 390 px viewport. The existing guide URL and publication ID are unchanged.
Current-head PR CI and live release verification remain required before acceptance.
Private raw results are retained under `.sextant.local/geo-operations/discovery-tools/`.
