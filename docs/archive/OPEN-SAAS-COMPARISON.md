# Open SaaS comparison

Reviewed 2026-11-27 for #156. Scope is adoption and growth capabilities, not an
unsupported claim that two templates have equal maturity.

## Reproducible references

- Sextant baseline: `b790cd246fc3682afb1b1eabcdbd81cd987445d9`.
- Open SaaS: `284ee1a963df08855b5da1ca5debe1d11e0d3eb1` (2026-11-25).
- Upstream: https://github.com/wasp-lang/open-saas/tree/284ee1a963df08855b5da1ca5debe1d11e0d3eb1
- Official SEO guide: https://docs.opensaas.sh/guides/seo-performance/
- Official analytics guide: https://docs.opensaas.sh/guides/analytics/
- Astro content: https://docs.astro.build/en/guides/content-collections/
- Google AI search: https://developers.google.com/search/docs/appearance/ai-features

The fixed upstream source was cloned and checked out in an ignored reference
directory. No upstream application code was copied into Sextant.

## One comparison journey

Use a small release-notes product: create an independent project, configure its
brand and subscription, publish a sourced guide, start locally, prepare an
isolated deployment, register, produce one useful result, pay in a sandbox and
inspect the result. Count only observed commands as runtime evidence.

| Step             | Open SaaS evidence                                                                                              | Sextant evidence / action                                                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Create           | README: `wasp new -t saas`; app, Astro/Starlight blog and e2e directories                                       | `packages/deploy-cli/src/create.ts`; independent presets already supported                                                                       |
| Brand/plans      | `template/app/src/payment/paymentProcessorPlans.ts`, landing content and Wasp config                            | `packages/site-config`, `config/commerce.ts`; shared public config already exists                                                                |
| Content          | `template/blog/src/content.config.ts`: Starlight/blog schema; frontmatter content                               | Existing keyword table lacks lifecycle and source metadata; G2 adds a maintained content model                                                   |
| SEO              | `SchemaMarkup.tsx` contains editable SoftwareApplication/WebSite placeholders including a zero-price offer      | Shared SEO plus public SaaS metadata exists; derive truthful product metadata and consistent publication outputs in G2                           |
| Local run        | README: `wasp start db`, `wasp start`, migrations                                                               | pnpm scripts, local D1/Workers and separate PostgreSQL acceptance                                                                                |
| Deployment       | Official docs describe Wasp deployment; not executed here                                                       | Guided profiles and prior isolated acceptance in `archive/TEMPLATE-ADOPTION-ACCEPTANCE.md` and `archive/PORTABILITY-ACCEPTANCE.md` where present |
| Updates          | Official README links template update guidance; no runtime update executed                                      | `packages/deploy-cli/src/update.ts`, reviewed independent-history workflow                                                                       |
| Register/use/pay | Wasp auth, AI/file examples and Stripe/Paddle/Lemon Squeezy/Polar implementations in source                     | Better Auth, atomic credits, durable AI tasks and verified Stripe settlement already implemented; do not replace these                           |
| Analytics        | GA/Plausible, server daily-stat jobs and admin charts; opt-in cookie category in `cookie-consent/Config.ts`     | Existing browser pageviews do not form a conversion journey; G3 adds explicit PostHog events and preferences                                     |
| CMS/support      | External applications require integration; do not infer Ghost/Chatwoot from the social post as bundled features | G4 adds optional headless public content; G5 adds Chatwoot alongside Crisp                                                                       |

## Local execution and limits

Reference checkout succeeded. Toolchain: Node 24.22.1, pnpm 12.16.1.
`command -v wasp` found no installed CLI. `docker info` failed because the local
Docker socket was absent. Upstream database, registration, inference and sandbox
payment were therefore not run; this is not an upstream product failure.

The first Sextant CLI invocation in the new worktree failed with missing
`jsonc-parser` before dependencies were installed. Recovery: `pnpm install
--frozen-lockfile`; then rerun CLI help. Existing deployment and provider
acceptance documents remain historical evidence, not a new same-environment run.
No cloud resources, billing changes or external accounts were created for G1.

## Priorities

1. G2: reliable publication, stable URLs, useful sourced content, product metadata
   and one public-content inventory. Preserve existing URLs and the separate SaaS blog.
2. G3: optional conversion analytics with consent, identity reset, bounded fields
   and payment events from authoritative server outcomes, including zero-credit plans.
3. G4: public Ghost import with safe HTML, bounded pagination and fail-closed builds.
4. G5: one optional chat provider, configured visibility and account isolation.

Framework/runtime/database/payment breadth are deliberate differences. Adding
providers solely to match a feature count is outside this work. Search/AI
visibility requires crawlable, useful content and external observation; neither
JSON-LD nor llms files guarantees indexing, ranking or citation.

After installation, both project-create and project-update help commands passed.
A fresh `subscription-saas` project was actually exported with brand
`Release Notes Lab` and tagline `Turn releases into useful updates.` using
`--skip-install --yes` at the baseline revision. Export completed in under one
second (observational, not a benchmark). No provider or deployment flags were
used. The exported project has not yet been installed, started or paid through.

## Repository presentation review — November 27, 2026 (#171)

The upstream default branch still resolved to
`284ee1a963df08855b5da1ca5debe1d11e0d3eb1`. Its README puts the product/demo,
documentation, included tools, short creation command, support and contributing
entry points ahead of development details. Its About panel includes a homepage
and relevant topics. Source and rendered GitHub page were reviewed; this is not a
new runtime acceptance of the upstream product.

Sextant adopts that information hierarchy with its own copy: two real demo
screenshots, a verified creator path, a feature/provider matrix, documentation
index, architecture/SEO guides and contribution/reporting templates. Existing
provider evidence stays in dated reports. No upstream application code, awards,
community statistics or deployment claims are copied.

The recommended product entry remains `pnpm project:create`, which resets public
bindings and creates fresh local configuration. A generic GitHub template copy
would retain the source deployment configuration; enabling a template button is
not a substitute for the creator's isolation workflow.
