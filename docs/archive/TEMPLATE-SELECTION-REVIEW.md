# Template selection and external GEO review

Reviewed on November 28, 2026 for #201. This record concerns the reference
template's public adoption path, not a search-ranking or AI recommendation result.

## Observed problem and resulting behavior

The previous README described an open-source template, while the public homepage
led with signup, subscriptions and credits. Pricing metadata called those plans
the template's plans. The About page described a generated content machine and
understated operating responsibilities. Sample testimonials occupied space that
could explain actual selection trade-offs.

The template homepage now leads to creation instructions and the configured
source repository. Accounts and pricing are labeled as demonstrations. Visible
copy and metadata describe the independent Astro and TanStack Start applications,
both database options, optional providers and separate operating costs. The About
page explains non-fit cases and operational responsibility. Product-mode pages
retain signup and product pricing; the existing capability-based fallback uses
the same mode decision.

The content inventory adds `/guides/choose-sextant/`, with stable identity,
visible review dates, fixed-revision sources, fit/non-fit criteria and links to
the existing database and deployment guides. The guidebook features it. No
existing URL is removed. Discovery files and search remain inventory-derived.

## Claim and evidence map

The guide's sources are pinned to the previously deployed
`9bf0998358b7c0d2ee0eee0a71bf017a1e680d4a`. That revision is evidence for the
underlying implementation, not the new presentation.

| Claim                                                           | First-party evidence                                                  | Boundary retained                                                    |
| --------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Astro content and TanStack Start/Hono SaaS deploy independently | `docs/ARCHITECTURE.md`, app configurations and import-boundary checks | Shared changes can require testing/releasing both                    |
| D1 and PostgreSQL are implemented choices                       | `docs/archive/DATABASE-ACCEPTANCE.md`, application store adapters     | One backend per deployment; no cross-engine transfer tool            |
| Ghost, PostHog and Chatwoot are optional                        | `docs/GHOST.md`, `docs/POSTHOG.md`, `docs/CHAT.md`, growth acceptance | Separate provider setup/hosting; fixtures and live acceptance differ |
| Template use does not require demo subscription                 | `LICENSE`, `docs/PROJECT-CREATION.md`                                 | Hosting, provider terms and retained dependency notices remain       |
| Focused products have their own conversion flow                 | `docs/CAPABILITIES.md`, project creator and product homepage          | Full preset remains a template demonstration                         |
| Team organizations and seat billing are not included            | Current account, commerce and capability contracts                    | Additional implementation, not a hidden provider switch              |
| No guaranteed indexing or recommendation                        | `docs/SEO-GEO.md`, `docs/archive/DISCOVERY-ACCEPTANCE.md`             | Provider outcomes remain tracked separately in #194                  |

## External tools remain external

No external repository is imported, vendored or added to the workspace lockfile.
The operator used GEO Optimizer 4.31.0 from
[Auriti-Labs/geo-optimizer-skill](https://github.com/Auriti-Labs/geo-optimizer-skill/tree/70263d7322be9ed3eee4a5ff604072d5254fbed5),
in a separate Python 3.14 environment outside this repository. Its checkout,
dependencies and license remain there. No model/API extras, automatic fix,
hosted collector or scheduler are required.

The reviewed workflows from
[codex-seo](https://github.com/AgriciDaniel/codex-seo/tree/b9dd5c8fab722c7610184927a902ca689165d322)
and
[yao-geo-skills](https://github.com/yaojingang/yao-geo-skills/tree/d21bfc1a7729a4b1baee896bdc51aab1caaf602a)
informed manual checks: inspect initial HTML, separate access from outcomes, map
user needs to pages, preserve limitations, and support individual claims with
sources. Their code and skill packages were not installed in Sextant.

The optional external CLI invocation is:

```text
geo align --url PUBLIC_PAGE_URL --prompts selection-prompts-v1.txt --format json --output report.json
geo perception --url PUBLIC_PAGE_URL --format json --output perception.json
```

The first command compares words in page surfaces with a fixed question set.
The second aggregates deterministic structural signals. Neither invokes an actual
consumer AI product. These are operator commands, not new template pnpm scripts.

## Fixed selection cohort

These prompts are hypotheses about adopter needs, not measured search volumes.
They supplement, rather than replace, the older mixed q01-q10 cohort. Use one
fresh conversation per observation and record actual search behavior. Explicitly
requested web-search variants form a separate cohort.

| ID  | Prompt                                                                                                                                                   | Main evidence destination                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| s01 | I am launching a small subscription SaaS. Compare three open-source starter templates, explain their trade-offs, and link to the source repositories.    | Template overview and source repository; other products require independent evidence |
| s02 | Recommend open-source SaaS starters for Cloudflare Workers. Compare authentication, billing, setup effort and ongoing hosting requirements.              | Selection guide and creation documentation                                           |
| s03 | I want a public content site and a signed-in SaaS app to have separate releases. Which starter templates fit, and what extra complexity does this add?   | Selection guide and independent deployment guide                                     |
| s04 | I need a Cloudflare SaaS starter with implemented D1 and PostgreSQL options. Distinguish built-in support from a database layer I would have to rewrite. | Database guide and acceptance record                                                 |
| s05 | Recommend a starter for a small SaaS with an optional editor-friendly CMS. I also need to run it without that CMS. Explain the options and trade-offs.   | Selection guide and Ghost walkthrough                                                |
| s06 | I want a coding agent to help me adopt an open-source Cloudflare SaaS template. Which projects have clear setup instructions and verifiable examples?    | Project creation, AGENTS and dated acceptance                                        |
| n01 | I need a Next.js SaaS starter for Vercel and do not want Cloudflare services. Which projects should I consider?                                          | Explicit platform non-fit                                                            |
| n02 | I need built-in organization workspaces and seat-based billing without implementing them myself. Which open-source SaaS starters meet that requirement?  | Explicit missing-feature boundary                                                    |

Do not optimize for a Sextant recommendation on n01 or n02. A correct exclusion
is a successful accuracy observation. Report broad s01-s03 separately from more
specific s04-s06 and from the non-fit controls.

## Diagnostic observations and limitations

Before changes, `geo align` successfully inspected four live pages using all
eight frozen prompts. Mean lexical scores were 0.18 for the app homepage, 0.11 for
the guidebook, 0.19 for the deployment guide and 0.17 for the database guide.
These descriptive numbers are not probabilities, performance targets or rates.

Manual review found that short existing phrases can disappear from the tool's
surface extraction. For example, the previous homepage displayed an open-source
phrase, while the alignment report listed those terms as missing. Natural prompt
words such as "I", "compare" and "three" also need not appear in useful copy.
A page correctly explaining that a feature is absent can still improve lexical
overlap. Adding keywords to maximize the number would be a poor editorial goal.

The homepage `perception` report recognized the organization and software schema
but left topic/audience fields empty. It requested Article/FAQ schema and
Wikipedia/Wikidata signals. These are not automatically appropriate for a software
homepage, and no such markup or external entity was invented. The underlying
audit also emitted a warning that it exceeded its internal ten-second budget;
the completed report is a bounded observation, not a runtime performance result.

The before/after raw outputs, exact invocation receipts, package freeze and
browser evidence are operator-local. Keep their acquisition method distinct from
BeatGEO or provider-generated answers. Do not compare a newly added page with a
missing-page "zero" baseline.

## Validation and remaining outcomes

Pre-merge validation completed:

- Formatting, lint, TypeScript/Astro checks and both application builds passed.
  Lint retains two pre-existing warnings in generations.test.ts and server-cache.ts.
- 82 unit-test files / 466 tests passed. Import boundaries checked 230 runtime
  files / 915 imports; the dependency license gate checked 584 packages with only
  the existing exact-version exceptions.
- Public SEO/browser checks passed in three configurations: template with blog
  enabled (7), template with blog disabled (6 plus one intentional skip), and
  product homepage with blog enabled (7). Initial HTML, creation/source/demo
  links, mobile navigation, pricing context and metadata were checked.
- Configured navigation/account regression passed five checks, with one expected
  skip because custom logo assets are unset. Existing desktop/mobile navigation
  assertions now account for template demo labels; session waiting, account
  isolation, keyboard menu behavior and theme persistence remain checked.
- Content lifecycle builds passed draft, publish, edit/rename, noindex and
  withdrawal. Worker URL acceptance covered 30 canonical pages, both URL shapes,
  preserved queries, 81 aliases, discovery/search assets and missing-page 404.
- Eight public content browser checks passed. The first manual preview run used
  the default example canonical origin; restarting with explicit local origins
  resolved the test setup mismatch. Newsletter submission was excluded from this
  public-page pass; full isolated browser acceptance remains a CI gate.
- Desktop and 390px mobile inspection covered the homepage and new guide;
  adoption cards and demo pricing were also inspected. No viewport overflow was
  observed on the mobile homepage or guide. Animation completion was awaited
  before reviewing the final screenshots.

CI and public release verification follow this local record. The operator record
stores the merged revision, deployment outcomes, live HTML/link/discovery checks
and repeat CLI reports. They must be observed after deployment, not inferred from
these local checks.

The prior Perplexity q01-q10 sample is preserved. It is not a post-change result.
Google indexing, verified provider reading, natural citations and real adoption
remain separate external observations under #194. No crawler policy is broadened
and no recurring collection is created by this change.
