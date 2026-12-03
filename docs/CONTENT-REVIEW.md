# Product content review

Review date: 2026-11-28. This is an editorial inventory of the template, not an
indexing report. The template retains 10 topic overviews, 10 topic Q&A indexes and
80 former standalone answers now consolidated into their existing Q&A anchors. A passing build does not make these
examples ready for a different product's acquisition strategy.

## Inventory decisions

| Existing group                        | Decision before a product launch                                             | Required evidence or revision                                                                                     |
| ------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `cloudflare-workers`                  | Expand only tasks relevant to the product; consolidate short definitions     | A reproducible deployment example; current limits and pricing from official docs; avoid unmeasured latency claims |
| `astro-framework`                     | Retain the topic if content publishing is a reader task                      | Show the actual publishing workflow; distinguish this repo's typed data from Astro collections                    |
| `tanstack-start`                      | Expand concrete application tasks; consolidate generic framework questions   | A tested route/server example, current deployment support and version context                                     |
| `d1-database`                         | Expand relevant data tasks; consolidate definitions                          | Reproducible migration/query steps, limits and D1/PostgreSQL tradeoffs from current docs                          |
| `better-auth`                         | Expand a verified account journey                                            | Enabled providers, session behavior and an example; never imply every provider has been accepted                  |
| `stripe-billing`                      | Expand the product's actual billing flow                                     | Currency/minor units, signed webhooks, sandbox results and explicit production requirements                       |
| `r2-storage`                          | Expand a real upload/retrieval task                                          | Private ownership checks, quotas, example inputs and current provider terms                                       |
| `pagefind-search`                     | Retain as a task guide if site search matters to readers                     | Build/search steps, browser evidence and search limitations                                                       |
| `geo-optimization`                    | Revise unsupported outcome claims; consolidate overlapping definitions       | Useful reader questions, visible sources and separate dated search/AI observations                                |
| `llms-txt`                            | Retain as a bounded technical explanation; consolidate overlapping questions | Inspect the actual exports; describe a proposal, never universal consumer support or a ranking benefit            |
| `publish-useful-content` guide        | Retain as a template workflow example                                        | Check commands, stable ID, dates, visible sources and the adopted product's CTA                                   |
| `content-site-and-product-blog` guide | Retain as a template ownership example                                       | One primary URL, cross-host migration plan when needed and correct product destination                            |

The GEO and llms examples now remove claims that more pages outperform fewer
pages, that markup guarantees attribution, or that llms.txt is universally used.
The per-question review and explicit redirect registry for #193 are recorded in
[the legacy review](archive/LEGACY-CONTENT-REVIEW.md). All answers remain available in their
topic context. A word-count threshold cannot replace editorial review.

The `deploy-astro-and-saas-independently` guide, added for #188, serves adopters
who need a concrete two-app deployment path. It uses repository implementation
and operating documents as primary sources, explains local noindex output and
optional providers, and preserves all existing URLs. Its creation, separate build and boundary commands passed a
fresh generated-project check; hosted provisioning and external search outcomes
remain separate acceptance.

## First-party core-page review (#190)

Review date: 2026-11-28. Owner: Sextant maintainers. The paths below belong to the
first-party template demonstration, not every product created from it.

| Page                                                      | Reader task                                                | Decision and evidence                                                                                                                                                                                                                               | Remaining boundary                                                                                                                                                                                                                                   |
| --------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product homepage (`https://sextant.785777.xyz/`)          | Decide whether the Cloudflare template fits a product      | Retain the existing introduction, architecture and repository/docs entry points. Check claims against the implementation and acceptance records.                                                                                                    | The inherited dependency-license exception and corresponding blanket FAQ claim need reconciliation in #187. The 100+ sample-page statistic is an inventory count, not an acquisition or indexing result. This is not an unqualified launch approval. |
| Guidebook homepage (`https://guides.sextant.785777.xyz/`) | Find a relevant implementation guide                       | Retain the featured guide, current guide list, topic navigation, search and product link. Its headings/cards lead to the existing stable article URLs.                                                                                              | Legacy topic answers remain subject to the inventory decisions above; no mass approval or withdrawal.                                                                                                                                                |
| `/guides/deploy-astro-and-saas-independently/`            | Create and release the two applications independently      | Retain the tested creation/build commands, origin mapping, launch preview and optional-service boundaries from #188.                                                                                                                                | Fresh-project local acceptance is not a new provider deployment, indexing or citation result.                                                                                                                                                        |
| `/guides/optional-ghost-publishing/`                      | Configure the first public CMS import and maintain its URL | Expand with a build-only environment example, first-post/build/read checks, explicit noindex handling, raw-ID alias example and edit/withdraw/outage expectations. Verify against `docs/GHOST.md`, the source adapter and existing lifecycle suite. | Ghost is optional and separately operated. Repeat real-provider checks on the adopter's own instance; this editorial change does not activate a CMS.                                                                                                 |
| `/guides/search-discovery-checklist/`                     | Submit and diagnose a new site's search discovery          | Expand with organic-versus-paid scope, a numbered Search Console workflow, status-specific next actions and a bounded follow-up record. Review Google Search, URL Inspection, Sitemaps and recrawl documentation on the review date.                | Live inspection, sitemap parsing, stored indexing and actual traffic are distinct. No guaranteed processing time or ranking; AI citations require separate observed answers.                                                                         |

The two expanded guides preserve their IDs, slugs, publication dates and cover
assets. Their substantive updates share the original publication date because
both occurred on November 28. Related links connect setup and search follow-up;
the README exposes both walkthroughs. No page-count target or new dependency is
introduced. See the [acceptance record](archive/DISCOVERY-ACCEPTANCE.md) for validation.

## Per-page publication checklist

Record the URL, owner, review date and decision in the product's content issue.

- Define the reader and the task or decision this page serves. Explain why it
  deserves its own URL instead of a section in the topic Q&A.
- Verify claims against primary sources. Check volatile limits, pricing, framework
  support and performance claims on the review date. Include a reproducible
  example, its inputs and limitations when the answer describes a procedure.
- Provide useful visible text before the CTA. Remove filler, duplicate answers,
  invented testimonials/results and keyword variants with no distinct purpose.
- Match title, description, author, substantive update date, visible sources and
  structured data. Keep the stable ID and slug for ordinary edits.
- Check final canonical URL, internal links/anchors, related content, mobile
  readability, search result and product destination. Run the lifecycle and URL
  suites after a route or publication-state change.
- Decide **retain**, **expand**, **consolidate** or **withdraw** and state the
  evidence. Expansion requires the actual product context; do not generate
  generic paragraphs merely to reach a page or word target.

## Consolidation and withdrawal require a URL plan

For guides, a renamed entry keeps all prior slugs in `aliases`; both slash forms
redirect directly to the final canonical directory URL. Retain aliases as long
as external links need them. Withdrawal removes the page and its aliases and
returns 404; remove related references and inspect discovery/search afterward.

Legacy question URLs are explicitly retained in `src/data/legacy-questions.ts`.
Both slash forms redirect to the canonical Q&A URL with the stable question
anchor. The registry fails on missing answers or a conflicting standalone page;
publication validation checks the actual destination HTML anchor. Keep this
registry when editing topic text. Internal links, sitemap, llms and Pagefind point
to current pages; old standalone pages no longer appear in discovery output.

## Outcomes to measure separately

On the real product domain, record Search Console verification and indexing
observations, impressions/clicks and crawl issues. For AI citations, record the
system, date, exact question, cited URL and saved evidence. Consented PostHog
conversion is a separate measure of on-site behavior. Neither generated files nor
synthetic journeys establish rankings, customer acquisition or AI citation.

Reference: [Google's AI features guidance](https://developers.google.com/search/docs/appearance/ai-features)
uses ordinary search eligibility and helpful-content practices; it does not
require special AI files or special structured data. Review other consumers'
requirements independently.

## Implementation-aligned factual corrections (#192)

Reviewed on November 28, 2026 against `docs/ARCHITECTURE.md`,
`apps/saas/src/server/data/index.ts`, the auth configuration and admin guards,
the durable email outbox, and `docs/PAYMENT-MODES.md`. Corrected the D1 topic's
claim that both apps have business databases; documented both supported session
adapters and the absence of automatic datastore migration. Auth answers now
explain configured OAuth, queued provider email and guarded administration.
Billing answers distinguish explicit production readiness, webhook reconciliation,
integer money and credit reservations. Existing topic/question identifiers and
standalone URLs are unchanged. The README links the production payment procedure.

These are implementation corrections, not new hosted-provider acceptance or
approval of the remaining generic examples. The license review remains #187;
per-page consolidation and current external-source review remain #193.

Validation for #192: frozen install, formatting, lint (two existing SaaS warnings),
import boundaries, workspace type checks, all 462 unit tests and the content build
passed. The build retained the same public URL inventory. Full PR CI and the
post-merge deployment are required before treating the row as complete.

## Completed legacy consolidation and database guide (#193)

All 80 former standalone pages were individually reviewed and consolidated into
their 10 existing topic Q&A indexes. Their concise answers remain visible with
review dates and primary-source links. Removed unmeasured performance, framework
maturity and universal compatibility claims; retained stable topics and anchors.
The product homepage now states the two-app architecture instead of a page-count
metric. The database guide explains isolated local setup, tested adapters, hosted
connection requirements and the absence of automatic cross-engine migration.

The older core-page review above is a dated record; its legacy-count and license
limitations are superseded only by the separate #193 and #187 acceptance records.

## Template adoption and selection review (#201)

Replace the homepage's demo-first adoption path and placeholder testimonials with
creation/source actions and sourced selection facts. Clarify demo pricing, optional
services, platform dependence and operational responsibility across the homepage,
About, metadata and guidebook. Publish one fit/limitations guide with fixed-revision
sources; retain the existing database, deployment and Ghost guides and their URLs.
See [the selection review](TEMPLATE-SELECTION-REVIEW.md) for the claim map, external
tool limitations, prompt cohort and validation status. This supersedes the earlier
homepage presentation decision, not the separate search/AI outcome records.
