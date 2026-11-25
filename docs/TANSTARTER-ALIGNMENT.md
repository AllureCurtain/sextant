# TanStarter alignment

Reviewed on 2026-11-25 against public TanStarter documentation and Sextant main
revision `e84ef77b7aac5cd65dc194503b44f9a6c7939953`. TanStarter is the owner's
functional benchmark. Its documentation describes capabilities; this review did
not exercise its private code or paid services. Sextant remains an independent
implementation with separately deployed Astro and TanStack Start applications.

## Capability comparison

"Implemented" means there is application code. Hosted acceptance is named
separately; an interface, stub, demo, or passing unit test is not external-service
acceptance.

| Area                              | Public benchmark                                                                   | Sextant evidence                                                                                          | Status and next action                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework and hosting             | TanStack Start on Cloudflare Workers                                               | `apps/saas/vite.config.ts`, `src/router.tsx`, `src/server-entry.ts`; main CI builds and deploys both apps | Implemented; Hono dispatch through the custom Start entry is an intentional integration. No framework rewrite is needed.                                                                                                                                                                                                                                                                                                            |
| Authentication                    | Credentials, optional Google login, verification and recovery                      | `src/server/auth.ts`, login/signup/recovery routes, `AUTH-ACCEPTANCE.md`                                  | Real email verification/recovery passed. Hosted Google remains owner-deferred (#23). Verification resend and guarded account deletion are covered by #59.                                                                                                                                                                                                                                                                           |
| User account and private data     | Account settings and dashboard                                                     | `src/routes/settings.tsx`, `src/lib/api.ts`, `src/components/billing-history.tsx`                         | Profile/password/files/keys, retryable deletion and owner-scoped client state are implemented (#59); both database/browser suites cover the lifecycle.                                                                                                                                                                                                                                                                              |
| Administration                    | Search, pagination, account status and ban/unban                                   | `src/routes/admin.tsx`, `/api/admin/users`                                                                | Bounded search/filter/pagination, safe account details and guarded role/ban/session operations are implemented under #60; D1/PostgreSQL acceptance is recorded in development documentation.                                                                                                                                                                                                                                        |
| Payments                          | Stripe, Creem and Waffo checkout, subscriptions and portals                        | `src/server/payments/`, `PHASE-ONE-ACCEPTANCE.md`                                                         | Stripe sandbox lifecycle, refunds and atomic credits passed. Creem/Waffo are not implemented; additional vendors require their own issue and sandbox acceptance.                                                                                                                                                                                                                                                                    |
| Database, files and cache         | D1, R2 and KV                                                                      | Typed D1/PostgreSQL stores, file quota/recovery code, `DATABASE-ACCEPTANCE.md`                            | Implemented; dedicated hosted Supabase/Hyperdrive acceptance passed. Provider choice does not migrate existing data.                                                                                                                                                                                                                                                                                                                |
| Transactional email               | Cloudflare Email and Resend                                                        | `src/server/jobs.ts`, `email-delivery.ts`, shared templates                                               | Durable Resend flow and real inbox receipt passed. Cloudflare provider selection exists but equivalent real delivery is unproven.                                                                                                                                                                                                                                                                                                   |
| Newsletter                        | Provider-backed subscriber management                                              | `src/server/newsletter/`                                                                                  | Durable subscribe/unsubscribe synchronization supports local, Resend Contacts and Beehiiv (#61). Missing configuration fails closed; live provider acceptance remains opt-in. See `NEWSLETTER-ACCEPTANCE.md`.                                                                                                                                                                                                                       |
| AI                                | Text, speech, image understanding/generation/editing, search and decision examples | `src/routes/playground.tsx`, `/api/ai/tasks`, `AI-ACCEPTANCE.md`                                          | Reliable persisted generation and reserve/commit/release passed hosted text/image acceptance (#55, PR #63). Structured taglines and Clef decisions are implemented in #88, with real hosted tagline/Clef acceptance. Speech (#90) has real private-MP3/credit acceptance; captions (#91), image editing (#92), search (#93) and expanded translation controls (#94) remain focused gaps. Do not advertise unavailable capabilities. |
| Content and acquisition           | Landing, pricing, blog, metadata and marketing pages                               | SaaS routes, Markdown blog, Astro keyword pipeline, SEO package, Pagefind                                 | Implemented template content. Astro independently generates 106 pages; sample content/testimonials remain explicitly labeled.                                                                                                                                                                                                                                                                                                       |
| Configuration and deployment      | Guided CLI provisioning and deployment                                             | `packages/deploy-cli`, `scripts/staging.mjs`, CI                                                          | Setup provisions resources and deploys both apps. Shared public identity, navigation and widget configuration are addressed by #76; see `CUSTOMIZATION.md`. Guided clean export, local install/migration, optional Git/GitHub and deployment are implemented in #78; see `PROJECT-CREATION.md`. Fresh local acceptance and simulated remote orchestration are recorded separately.                                                  |
| Themes, notifications and support | Themes, notifications, analytics and chat                                          | Theme tokens, notification bell, Crisp integration, Cloudflare analytics                                  | Core features exist. Account destinations and social links are implemented under #80; alternate labels/order, keyboard/mobile use and logout retry are covered. Optional browser providers are implemented under #82; isolated contracts and owner-dependent dashboard acceptance are documented in `BROWSER-ANALYTICS.md`. English-only UI is intentional.                                                                         |
| Operational acceptance            | Public template feature claims                                                     | `OPERATIONS.md`, `HARDENING-ACCEPTANCE.md`                                                                | Observed alert receipt, encrypted hosted D1/R2 restore and bounded business workload passed; independent scheduled execution remains #56. See `HOSTED-OPERATIONS-ACCEPTANCE.md`.                                                                                                                                                                                                                                                    |

Paths beginning `src/` above are relative to `apps/saas/`.

## Completed template follow-up

The 2026-11-25 follow-up merged comparison/roadmap PR #62, reliable AI PR #63,
account lifecycle PR #64, hosted operations implementation PR #65, administrator
management PR #66 and newsletter synchronization PR #67. Issues #55 and #58-#61
are closed. Each implementation passed its PR CI, with hosted evidence and local
contract coverage distinguished in the linked acceptance documents.

Issue #56 remains open solely for observed independent scheduled execution;
manual monitor runs and state continuity, both authorized inbox receipts, hosted
D1/R2 recovery and bounded workload checks have passed. Ongoing alert emails
remain disabled. #23 remains explicitly owner-deferred. The owner subsequently resumed #57 for
first-party ReleaseKit validation; see `RELEASEKIT-VALIDATION.md`. The remaining benchmark features below are follow-up work, not claims of complete
TanStarter parity.

## Current adoption work

The owner reaffirmed the complete TanStarter-style template experience as the
main goal. Shared public configuration #76 is merged (PR #77). Guided creation
#78 merged through PR #79 and adds immutable clean export, branding, local installation/migration, independent
Git history, optional GitHub publication/deployment, prerequisite checks and safe
continuation. The creator keeps CI deployment opt-in and does not copy preview
resources or secrets. See `PROJECT-CREATION.md` for the acceptance boundary.
Account/social navigation #80 and independent template updates #83 are merged.
Launch configuration #86 merged in PR #87. Structured AI examples #88 merged in PR #89. Saved speech #90 is active.
ReleaseKit remains an adoption example; its private CI billing is not a Sextant gate.

## Remaining work and closure evidence

| Follow-up                              | Closure requirement                                                                                                                                                                                                                                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guided project creation (#78)          | Merged in PR #79. Fresh-directory installation/migration, both builds and browser acceptance passed; failure/resume and isolation tests passed. Remote orchestration doubles are not a new hosted acceptance claim.                                                                                                   |
| Repository/deployment adoption         | Reviewed GitHub/custom-domain configuration is implemented in #86 (`LAUNCH-CONFIGURATION.md`); independent-history updates merged through PR #85 (#83; `TEMPLATE-UPDATES.md`). Both preserve product branding, bindings and secrets. Destructive cloud teardown and installing system tools are deliberate omissions. |
| Account navigation and public links    | Implemented under #80. Default and alternate menus/social links, delayed session loading, keyboard/mobile behavior, profile/billing destinations, logout retry and dark sidebar contrast passed local acceptance.                                                                                                     |
| Analytics choices                      | Implemented in #82 with independent app build variables, validated IDs, one loader, manual sanitized pageviews and disabled/development guards. Browser doubles verify contracts; live dashboards remain owner acceptance. See `BROWSER-ANALYTICS.md`.                                                                |
| AI examples                            | Taglines, speech, captions, image editing, source-linked search and typed decision output through focused contracts; preserve durable task/credit invariants. Verify supported models, credentials and costs per provider.                                                                                            |
| Product claims and setup documentation | Align visible features and onboarding instructions with actual behavior; distinguish examples, missing credentials and tested hosted outcomes.                                                                                                                                                                        |
| Independent monitoring (#56)           | Observe a scheduled run independent of manual dispatch, with continuity evidence. No additional email send is authorized by this item.                                                                                                                                                                                |

A feature is handled only when implemented and verified, an intentional difference
is documented, or its remaining external acceptance is explicitly owner-dependent.
Do not replace implementation gaps with a generic "optional" label. Additional
payment vendors are outside the agreed Stripe default; paid model/provider access
and real third-party delivery require separately available credentials and bounds.

**#23 stays open** until the owner performs actual Google consent. Existing
signed-provider CI coverage and safe diagnostics remain useful but do not close it.

**#57 resumed later on 2026-11-25.** After the template follow-up, the owner selected
ReleaseKit as an independent first-party product. Its code and resources live in
`AllureCurtain/releasekit`; reusable defects return through template PRs. Product
acceptance and commercial launch remain separate milestones.

At review start there were four open issues (#23, #55, #56 and #57), no open PRs,
and uncommitted AI work. #58 tracks this reconciliation; #59-#61 record newly
identified gaps. Keep TODO current as PRs merge; do not close issues on planning
or unverified local edits.

## Intentional differences

- English-only remains an owner-approved requirement, including code and UI.
- Astro owns the content/GEO pipeline; the SaaS app does not import it.
- Stripe remains the tested default; alternative payment vendors are optional.
- D1 and PostgreSQL share application contracts and acceptance suites.
- Feature benchmarking does not import TanStarter's private implementation,
  branding, assets or claimed customer outcomes.

## Public sources

Checked on 2026-11-25:

- [TanStarter overview](https://tanstarter.dev/)
- [Documentation index](https://docs.tanstarter.dev/llms.txt)
- [Guided CLI](https://docs.tanstarter.dev/cli)
- [Template updates](https://docs.tanstarter.dev/updates)
- [Avatar configuration](https://docs.tanstarter.dev/config/avatar)
- [Social configuration](https://docs.tanstarter.dev/config/social)
- [Authentication](https://docs.tanstarter.dev/auth)
- [User management](https://docs.tanstarter.dev/user-management)
- [Payments](https://docs.tanstarter.dev/payment)
- [AI capabilities](https://docs.tanstarter.dev/ai)
- [Email](https://docs.tanstarter.dev/email)
- [Analytics](https://docs.tanstarter.dev/analytics)
- [Official TanStack Start Cloudflare hosting](https://tanstack.com/start/latest/docs/framework/react/guide/hosting)

The public AI documentation is more detailed than the homepage. Treat specific
model availability and provider contracts as time-sensitive; verify official
provider documentation during implementation.

## Analytics follow-up (#82, merged PR #84)

Both apps now support opt-in Cloudflare Web Analytics, GA4, Umami, current
Plausible and Clarity loaders. Defaults remain disabled; server business events
are separate. Isolated provider browser acceptance checks initialization and
navigation without external telemetry. This does not claim real dashboard receipt
or complete control of third-party SDK collection. Account/social navigation
#80 is merged in PR #81 after both D1 and PostgreSQL CI passed.

## Independent project updates (#83)

`project:update` prepares source and protected-change review bundles from the
project manifest's baseline to a selected descendant template commit. Git
three-way application in a dedicated product worktree preserves independent
history and surfaces local conflicts. Protected configuration and migrations
require explicit review before the manifest advances. A real Northstar upgrade
passed 154 unit tests, both builds and 25 browser regressions while retaining its
identity and original private configuration. See `TEMPLATE-UPDATES.md`.
Repository CI configuration and custom-domain onboarding are implemented in #86 below.

## Repository and custom-domain adoption (#86)

`project:launch` adds preview-first origin/domain configuration and optional
GitHub deployment variables/credential synchronization with a separate enable
gate. CI passes each app's public analytics variables to its build. See
`LAUNCH-CONFIGURATION.md` for preserved bindings, Worker-secret separation,
callback changes and owner-dependent real-domain/deployment acceptance.

## Structured AI examples (#88)

The saved-task playground adds exactly five product taglines and typed Clef/Clef
Flash support-ticket decisions. Input/result validation, provider probabilities,
private persistence and failure refunds reuse the durable queue and integer-credit
contract. Real tagline/Clef inference, persisted results, owner isolation and
one-credit settlement passed on dedicated PostgreSQL staging; Clef Flash has
controlled contract coverage. See `AI-ACCEPTANCE.md` for revisions and bounds. Speech, captions, image editing and source-linked search
remain actionable gaps, as does the translation example's expanded language UI.

The remaining AI gaps are tracked in focused issues #90–#94. Issue #95 owns the
final public-claims/setup audit and closure reconciliation after those features
pass acceptance. Their presence in the index is planning, not completion.

## Saved speech (#90)

English text-to-speech with eight Aura 2 voices uses the durable task lifecycle
and private R2 files. Bounded stream validation, file quotas and failure refunds
precede saved playback/download. See `AI-ACCEPTANCE.md` for controlled checks and
separate real-provider evidence.

Speech acceptance passed on dedicated PostgreSQL staging at
`2026-11-25T17:05:34.924Z`, with owned MP3 output and exactly one credit across
three submissions. The browser suite also decoded/played the original fixture
after refresh. See `AI-ACCEPTANCE.md` for the exact revision and the distinction
between hosted byte/access checks and fixture playback. PR #96 merged after both database CI jobs passed.

## Image description follow-up (#91)

Private image uploads and three caption presets are implemented in the focused
caption PR. Owned file validation and complete-result validation reuse durable
task isolation, idempotency and refunds. Controlled and hosted acceptance evidence
belongs in `AI-ACCEPTANCE.md`; real caption inference, private persistence and one-credit settlement passed
at `2026-11-25T17:17:12.687Z`. PR #97 still requires final combined CI before merge. Image editing, search and expanded translation remain #92–#94.

## Image editing and model choice follow-up (#92)

The focused editing work adds private single-image edits, style presets, saved
preview/download and Flux 2 Klein 4B/9B model choices. Flux Schnell remains the
generation default. Workers AI supplies the editing capability; fal-specific
provider integration is an intentional difference, not implemented support.
Acceptance must distinguish contract probes, controlled browser/database tests
and the dedicated hosted queue/credit run in `AI-ACCEPTANCE.md`.

Both Klein editing models passed real private-result/idempotent-credit acceptance
on dedicated PostgreSQL staging. See the exact revisions and UTC receipts in
`AI-ACCEPTANCE.md`. Image editing still requires its focused PR CI before closure.

between hosted byte/access checks and fixture playback. PR #96 closes #90 after
both database CI jobs pass.

## Source search follow-up (#93)

Ceramic/Exa/Linkup search is implemented through Cloudflare's Web Search binding
with an explicit gateway, safe saved source links and durable credit/refund
semantics. Missing configuration is visible before submission. Controlled
contracts establish implementation behavior; actual gateway credits/provider
keys and hosted results need their own acceptance record in `AI-ACCEPTANCE.md`.

The bounded hosted Ceramic search attempt at `2026-11-25T18:03:25.293Z`, source and deployed revision `856c5afc110dc78e5f38d6e2ffd6702785b1ad72`, failed during inference and returned its reserved credit exactly once. A separate one-result provider request returned HTTP 402 with a credits-related error. This is not live search-result acceptance: the owner must supply AI Gateway credits or a provider key before rerunning `pnpm test:ai:hosted --search`. No credits were purchased. The UI now maps HTTP 402 to a safe setup explanation; upstream payloads remain private.

## Translation controls follow-up (#94)

The focused translation work adds ten source/target languages, automatic detection and one-click pair swapping with clear source/result behavior. Saved results retain pair labels, and invalid pairs fail before credits. Llama replaces the benchmark's m2m100 as an intentional model choice; the English interface remains unchanged in language. Controlled and hosted evidence belongs in `AI-ACCEPTANCE.md`.

The selected English-to-French task passed real private-persistence and one-credit acceptance on dedicated PostgreSQL staging at `2026-11-25T18:13:32.514Z`. See `AI-ACCEPTANCE.md` for the source revision, earlier failed attempt and linguistic-quality boundary.

## Server caching follow-up (#102)

The benchmark's reusable KV helpers are distinct from Sextant's private KV demo. Issue #102 adds stable segmented keys, validated read-through caching, bounded TTL/size/operation budgets, exact and paginated prefix invalidation, and graceful storage fallback. Public runtime configuration exercises the helper; security and financial decisions remain uncached. Tests cover cache corruption, unavailability, deadline fallback, isolation and bounded continuation. This is an actionable implementation gap, not an optional provider choice.

## Operator payment alerts follow-up (#101)

TanStarter's notification integration means Discord/Feishu payment alerts, which is distinct from Sextant's in-app bell. Issue #101 adds disabled-by-default provider selection, settlement-atomic outbox creation, durable queue/recovery and an admin failure/replay view. Local provider contracts must pass with both database adapters. Real channel receipt remains owner-dependent; this implementation sends no external acceptance messages.

## API key lifecycle clarity (#107)

Settings now labels the existing non-expiring lifetime (`Never`), gives clipboard
success/failure feedback and lets the owner dismiss the one-time secret panel.
Refresh and subsequent lists expose only masked prefixes. Revocation disables
the key immediately; the retained revoked row is an intentional audit difference
from deletion. Sextant uses its existing hash-only application verifier for the
credit API rather than claiming Better Auth API-key plugin integration. No key
expiry setting is claimed; the benchmark create dialog documents name only.

## Private storage adoption (#106)

Adds configurable per-file size/extension policy, owner-scoped purpose folders
and bounded cursor pagination in Settings. Keep the independent quota/recovery
and private-download contract. See `STORAGE.md`; private grouping intentionally
differs from arbitrary public folders. New integration/browser tests cover page
boundaries, deleted cursor rows, ownership and upload feedback.

## Blog adoption (#110)

The existing English Markdown blog now has validated frontmatter, optional
cover/category metadata, stable ordering and configurable URL pagination.
`BLOG.md` describes the deliberately limited parser and trusted-author boundary;
Sextant does not claim the benchmark Content Collections or localized pipeline.

## Presentation configuration (#111)

The shared config now supports validated light/dark/system defaults and local light/dark logos. SaaS resolves saved preferences before hydration, including blocked storage and a disabled switch. Public/auth headers and the dark app rail use appropriate assets; Astro deliberately keeps its warm light palette. See `CUSTOMIZATION.md` for the independent asset and theme boundary.

## Profile avatars (#112)

Settings now uploads and assigns owned ready raster files, displays the current private avatar in account navigation and removes selection without deleting user files. Both database adapters guard assignment; display rechecks ownership and current selection. The deliberate difference is an owner-only image endpoint rather than a public avatar URL. See `PROFILE-AVATARS.md` for storage and provider-metadata boundaries.

## Support chat lifecycle (#116)

Crisp now uses the benchmark's production-only default and a guarded document-level embed. Explicit local opt-in, missing configuration and blocked script behavior are tested without a real support conversation. Owner workspace acceptance remains distinct from these loader contracts.

## Authentication method configuration (#118)

Sextant exposes independent server-side credential/Google/GitHub switches with matching public availability and direct endpoint enforcement. OAuth-only forms omit password fields. Existing sessions and account lifecycle remain independent from new-login policy. This provides selective login configuration; owner Google consent is still deferred under #23.

## SaaS public metadata and blog visibility (#117)

Public pages/articles receive distinct metadata and deployment-origin canonical URLs; a curated public-only SaaS sitemap and robots file supplement the independent Astro pipeline. The blog flag removes routes, navigation and sitemap entries together. Controlled Worker/browser checks establish response behavior, not search-engine indexing or ranking.

## Dashboard shortcut correction (#123)

Fresh-project acceptance found three shortcuts opening Profile regardless of their label. Explicit validated tab search state now opens API Keys, Files or Usage, with reload and browser-back acceptance. The recent-activity link also targets Usage.

## Public acquisition pages (#125)

The final pages-guide review found missing standalone waitlist and roadmap routes.
`/waitlist` reuses the validated storage-only endpoint; `/roadmap` shows typed,
explicitly labeled editorial examples. Both join public metadata/navigation.
See `PUBLIC-PAGES.md` for the actual save/retry and responsive browser acceptance.
