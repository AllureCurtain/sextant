# TanStarter alignment

Reviewed on 2026-11-25 against TanStarter's public homepage and documentation
index, including its CLI, configuration and integration guides. The benchmark is
functional capability and project adoption, not access to or reproduction of its
paid source, assets, component count or commercial claims. Sextant retains the
owner-approved Astro content app and TanStack Start/Hono SaaS architecture.

## Reading the evidence

- **Implemented** means shipped code and its relevant checks; it does not imply a
  real provider account, message receipt, funded model or successful business.
- **Controlled acceptance** uses isolated Workers, D1/PostgreSQL and browser tests
  with explicit provider fixtures. It establishes application contracts.
- **Hosted acceptance** names a revision, environment and outcome in an acceptance
  document. Earlier receipts are historical evidence, not a claim that every
  current deployment has been retested.
- **Intentional differences** are stated below. They must not be presented as
  support for a missing provider or interchangeable output quality.
- **Owner-dependent acceptance** needs credentials, provider funding, domain
  ownership or the owner's deferred action. It remains distinct from code gaps.

## Functional and adoption coverage

Paths beginning `src/` are relative to `apps/saas/`.

| Benchmark area                    | Sextant implementation and evidence                                                                                                               | Boundary / status                                                                                                                                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start on Workers                  | `src/router.tsx`, `src/server-entry.ts`, Cloudflare Vite integration; CI builds both apps                                                         | Implemented. Hono entry dispatch and separate Astro app retained.                                                                                                                                                    |
| Guided creation                   | `project:create`: prompts/flags, clean committed export, brand, install, local migration, independent Git, optional GitHub/deploy, failure/resume | #78, PR #79. Fresh local and independent-history acceptance; remote orchestration fixtures are not live publication. [Creation](PROJECT-CREATION.md).                                                                |
| Resource deployment               | `deploy:setup`: selected D1 or Hyperdrive, R2/KV, queues, signing secret, migration/build/deploy and URL checks                                   | Existing hosted app/database receipts. Account quotas and new project resources require deployment acceptance. [Development](development.md), [database acceptance](archive/DATABASE-ACCEPTANCE.md).                 |
| Domains and repository deployment | `project:launch`: preview origins, explicit config/secret sync, separate deployment enable gate                                                   | #86, PR #87. Preserves bindings; owner validates DNS, certificates, secrets and callbacks. [Launch](LAUNCH-CONFIGURATION.md).                                                                                        |
| Template updates                  | `project:update`: revision manifest, source/protected patches and three-way review                                                                | #83, PR #85. Real independent-history upgrade verified; no unrelated-history merge or automatic overwrite. [Updates](TEMPLATE-UPDATES.md).                                                                           |
| Identity and menus                | Shared public brand, metadata, navbar/footer/sidebar/account/social destinations and widget flags                                                 | #76/#80, PRs #77/#81. Alternate config, mobile/keyboard, delayed sessions and logout retry checked. [Customization](CUSTOMIZATION.md).                                                                               |
| Themes and logo assets            | Light/dark/system defaults, saved choice, blocked storage, pre-hydration bootstrap, local logos                                                   | #111, PR #115 merged. Actual light/dark images, fixed dark rail and Astro light logo tested. Astro retains its own palette.                                                                                          |
| Login and account lifecycle       | Credentials, Google/GitHub, verification/resend, recovery, profile/password, session invalidation, guarded deletion                               | #59 and #118; PR #121 merged. Methods enforced by server and UI, including OAuth-only configuration. Real Resend verification/recovery and Google consent/session/logout passed. [Auth](archive/AUTH-ACCEPTANCE.md). |
| Profile avatars                   | Owned ready raster upload/assignment, private current-image endpoint, display/removal, retry without duplicate upload                             | #112, PR #119 merged. D1/PostgreSQL and browser acceptance. No public remote avatar URL. [Avatars](PROFILE-AVATARS.md).                                                                                              |
| Administration                    | Search/filter/cursor pages, account detail, guarded role/ban/revoke, final-admin protection                                                       | #60, PR #66. Both databases and browser flows. Generic plugin mutation routes are blocked. [Development](development.md).                                                                                            |
| API keys                          | One-time copy/dismiss, masked lists, creation/last use, explicit `Never` expiry, immediate revocation                                             | #107, PR #108. Browser and bearer contract checks. Hash-only application verifier; revoked audit rows retained.                                                                                                      |
| Billing and credits               | Stripe subscriptions/credit packs/portal, signature checks, deduplication, reconciliation, refunds/debt and integer ledger                        | Real Stripe sandbox acceptance in [phase one](archive/PHASE-ONE-ACCEPTANCE.md). No Creem/Waffo support or live-payment claim.                                                                                        |
| Files                             | Private R2 ownership, quotas/recovery, configurable size/extensions, purpose folders and stable cursor pages                                      | #42/#106; PR #113 merged. Both database/policy tests and browser pages. [Storage](STORAGE.md), [hardening](archive/HARDENING-ACCEPTANCE.md).                                                                         |
| Server cache                      | Validated read-through KV helpers, bounded keys/TTL/size/time, exact/prefix invalidation and storage fallback                                     | #102, PR #105. Used for public config; financial/auth state remains authoritative in the database. KV invalidation is eventual.                                                                                      |
| Email                             | Durable outbox/Queues/recovery, escaped templates, Resend and Cloudflare Email Service selection                                                  | #22/#43/#52. Observed Resend inbox, verification/recovery; Cloudflare sender/delivery remains owner acceptance. Missing config fails delivery.                                                                       |
| Newsletter and waitlist           | Explicit opt-in, local/Resend Contacts/Beehiiv synchronization, versioned intent, failure/retry view                                              | #61/#69, PRs #67/#70. Both database fault/lease acceptance. No broadcast send, MailCheap integration or automatic signup subscription. [Newsletter](archive/NEWSLETTER-ACCEPTANCE.md).                               |
| Payment notifications             | Disabled-by-default Discord/Feishu, settlement-atomic work, queue/recovery, admin failure/replay                                                  | #101, PR #109. Both database/config contracts; no real channel sends claimed. Uncertain delivery requires reconciliation. [Alerts](PAYMENT-ALERTS.md).                                                               |
| AI text and translation           | Durable summary/chat, five taglines, ten language pairs, auto-detect/swap and saved pair labels                                                   | #55/#88/#94. Real text/tagline/translation receipts; one-credit idempotency/refunds and private persistence. [AI](archive/AI-ACCEPTANCE.md).                                                                         |
| Speech and image understanding    | Eight Aura 2 voices, saved private MP3; owned image caption presets                                                                               | #90/#91, PRs #96/#97. Hosted inference receipts plus real fixture playback and browser persistence. [AI](archive/AI-ACCEPTANCE.md).                                                                                  |
| Image generation/editing          | Schnell and Klein 4B/9B generation; owned reference image, styles, saved preview/download                                                         | #92, PR #100. Both Klein edits passed hosted acceptance. Workers AI substitutes for fal integration. [AI](archive/AI-ACCEPTANCE.md).                                                                                 |
| Web search                        | Ceramic/Exa/Linkup gateway selection, safe saved source links, empty/retry/setup states                                                           | #93, PR #103. Controlled results verified; hosted attempt returned 402 and refunded once. Funding/BYOK remains owner-dependent. [AI](archive/AI-ACCEPTANCE.md).                                                      |
| Typed AI decisions                | Clef/Clef Flash urgency, probabilities and severity with validated saved output                                                                   | #88, PR #89. Real Clef receipt; Flash controlled contract coverage. Outputs require human review. [AI](archive/AI-ACCEPTANCE.md).                                                                                    |
| Analytics                         | Per-app Cloudflare, GA4, Umami, Plausible or Clarity opt-in; guarded loading/navigation                                                           | #82, PR #84. Isolated provider browser acceptance; actual dashboards and third-party collection remain owner setup. [Analytics](BROWSER-ANALYTICS.md).                                                               |
| Chat                              | Production-only Crisp default, explicit dev opt-in, one document widget, safe failure/retry                                                       | #116, PR #120 merged. Loader tests intercept provider; real workspace/conversation not verified. [Customization](CUSTOMIZATION.md).                                                                                  |
| Blog and public pages             | English Markdown validation, optional covers/categories, stable URL pagination; landing/pricing/docs/legal/showcase/tools                         | #110, PR #114 merged. Parser and browser navigation checked. Authored HTML is trusted; sample content must be replaced. [Blog](BLOG.md).                                                                             |
| Public acquisition pages          | Standalone `/waitlist` with saved/retry states and `/roadmap` with editable typed stages                                                          | #125, PR #126. Real save/duplicate and failure-recovery browser checks, 390px layout. Sample roadmap, no email promise. [Pages](PUBLIC-PAGES.md).                                                                    |
| Metadata and discovery            | SaaS page/article canonical/OG/Twitter, robots/public sitemap, disabled blog 404; independent Astro SEO/Pagefind                                  | #117, PR #122 merged. Actual SPA and indexing/disabled fixtures. Final origin/indexing choice belongs to each deployment. [Public SEO](PUBLIC-SEO.md).                                                               |
| Operations                        | Readiness, private monitor state, bounded recovery/workload and alerts                                                                            | #56 schedule receipt now observed. See [hosted operations](archive/HOSTED-OPERATIONS-ACCEPTANCE.md). Ongoing mail disabled; PostgreSQL staging Cron remains paused.                                                  |

Fresh-project acceptance found dashboard shortcuts opening Profile. Issue #123
and PR #124 correct the destinations, with reload/back acceptance. Final creation,
independent-history update and browser receipts are recorded in
[adoption acceptance](archive/TEMPLATE-ADOPTION-ACCEPTANCE.md).

## Intentional implementation and scope differences

- **Architecture/language:** independent Astro content and Start/Hono SaaS apps;
  English-only repository and UI. No bilingual route/content parity is claimed.
- **Payments:** Stripe is the agreed default. Creem, Waffo and automatic Waffo
  sandbox provisioning are not implemented. Stripe setup is documented separately.
- **AI:** Workers bindings and durable saved tasks replace the benchmark's REST/
  TanStack AI orchestration. Llama handles summary/taglines/translation instead of
  Gemma/m2m100; Workers AI handles edits instead of fal. Model catalog and output
  quality are not identical. Flash currently has controlled, not hosted evidence.
- **Private data:** avatar and file access remain authenticated. API keys use the
  existing hash verifier, are nonexpiring until revoked, and retain revoked audit
  records. These choices do not imply Better Auth API-key plugin support.
- **Content/UI:** Vite/Marked blog and Astro keyword pipeline replace Content
  Collections. ESLint/Prettier remain instead of Biome. Existing components,
  Tailwind tokens and marketing pages are independent; no claim of 180 copied
  blocks, matching paid layouts, customer testimonials or a CMS. Legal pages and
  changelog entries are editable TSX/typed data instead of Content Collections
  Markdown. Changelog versions/dates and roadmap entries are labeled examples.
  The extra video tool is an explicitly planned interest page, not a generator
  or a benchmark capability; the OG and logo tools are working browser utilities.
- **Newsletter:** explicit consent, local/Resend/Beehiiv only. MailCheap,
  automatic subscribe-after-verification and broadcast authoring are not included.
- **Adoption:** independent Git history with reviewed update patches; explicit
  remote flags and launch gate. No system-package installers or destructive
  repository/cloud teardown command. These are deliberate operational boundaries.
- **Separate products/services:** MkImage, MkExt, prompt libraries, commercial
  community/support and paid-template access are not the Sextant template scope.
  ReleaseKit #57 is a separate first-party validation product, not a parity claim.

## External acceptance still owned by the adopter

| Item               | Current evidence                                                                                                                                          | What remains                                                                                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google deployment  | #23 real owner consent, verified session, logout and repeat login passed on dedicated D1 staging on 2026-11-26. [Evidence](archive/GOOGLE-ACCEPTANCE.md). | New products still register their own callback/client and repeat acceptance. The verified client remains External / Testing; production Google is disabled.     |
| Funded search      | Hosted 402 with exactly-once refund; controlled successful results                                                                                        | Supply gateway credits or BYOK, then run bounded hosted search acceptance. No purchase was made.                                                                |
| Provider delivery  | Real Resend inbox only; other integration contracts tested                                                                                                | Cloudflare sender/receipt, newsletter provider state, Discord/Feishu channel receipt, analytics dashboards and Crisp workspace. No additional sends authorized. |
| New product launch | Existing deployment receipts and safe configuration workflows                                                                                             | Product domains, callback registrations, secrets, quota, intended indexing, payment live mode and actual product acceptance.                                    |

The final implementation work is in focused PRs #124 and #126. Reconciliation
#95 completes this ledger and its adoption receipts after those merge. Their PR
checks record exact-head D1/PostgreSQL acceptance; merge only after both pass.
With that sequence complete, this reviewed benchmark has no remaining actionable
application or onboarding gap under the scope above. This is scoped functional
alignment, not identical implementation or complete external-service acceptance.

## Sources and receipt index

Public documentation checked on 2026-11-25:

- https://tanstarter.dev/
- https://docs.tanstarter.dev/llms.txt
- https://docs.tanstarter.dev/cli and https://docs.tanstarter.dev/updates
- https://docs.tanstarter.dev/config and its website/navbar/footer/sidebar/avatar/social pages
- https://docs.tanstarter.dev/auth and https://docs.tanstarter.dev/user-management
- https://docs.tanstarter.dev/apikeys-management
- https://docs.tanstarter.dev/storage and https://docs.tanstarter.dev/cache
- https://docs.tanstarter.dev/payment and https://docs.tanstarter.dev/ai
- https://docs.tanstarter.dev/email and https://docs.tanstarter.dev/newsletter
- https://docs.tanstarter.dev/notification and https://docs.tanstarter.dev/analytics
- https://docs.tanstarter.dev/chatbox and https://docs.tanstarter.dev/blog
- https://docs.tanstarter.dev/metadata and https://docs.tanstarter.dev/test
- https://docs.tanstarter.dev/pages and https://docs.tanstarter.dev/components

The homepage and documentation index/CLI/AI/pages/components guides were re-read during final
reconciliation. Public claims are a comparison source, not independent proof of
TanStarter's production behavior. Feature/model/provider availability can change.

Historical hosted receipts and their exact UTC times/revisions remain in
`archive/AI-ACCEPTANCE.md`, `archive/AUTH-ACCEPTANCE.md`, `archive/DATABASE-ACCEPTANCE.md`,
`archive/PHASE-ONE-ACCEPTANCE.md`, `archive/HARDENING-ACCEPTANCE.md` and
`archive/HOSTED-OPERATIONS-ACCEPTANCE.md`. Do not flatten them into a single unqualified
"production-ready" or complete external-parity claim.

## Template portability closure — 2026-11-26

Issues #140–#145 add shared plan entitlements, explicit live/test payment mode,
validated configurable catalogs and monthly/yearly terms, isolated deployment
profiles, enforced capabilities and business navigation. Three independent
products passed clean install/migration/builds, 333 unit contracts, both database
adapters and configured browser/authentication journeys. Real update/resume and
offline profile plans preserved product choices and paused Cron. See
[portability acceptance](archive/PORTABILITY-ACCEPTANCE.md) for exact revisions, original
failures, successful receipts and the distinction from hosted provider acceptance.

The public TanStarter homepage was checked again on 2026-11-26. Functional
benchmark scope remains the common SaaS/adoption capabilities; existing provider
and architecture differences are intentional and are not described as full
external-provider parity.
