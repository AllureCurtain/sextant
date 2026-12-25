# TODO

Issue index — one row per task, retaining completed milestones. Add a row when work starts; mark it done when the PR merges.

The #18 release review includes request-log redaction and a summary-only CI artifact.
Database adapter and deployment implementation is merged (#35–#37, PRs #38–#40).
Hosted Supabase/Hyperdrive acceptance passed on dedicated test resources for #37;
see `docs/DATABASE-ACCEPTANCE.md`. The database work is now available on main.

For #22, real Resend delivery, observed Inbox receipt, verification and password
recovery passed on dedicated PostgreSQL staging. Old credentials/sessions and
reset-token replay were rejected; see `docs/AUTH-ACCEPTANCE.md`.
TanStarter functional and onboarding alignment is recorded in
`docs/TANSTARTER-ALIGNMENT.md`. Guided creation, reviewed independent updates,
launch configuration and the focused capability work are implemented. The final
closure PR reconciles claims, public acquisition pages and fresh-project evidence;
see `docs/TEMPLATE-ADOPTION-ACCEPTANCE.md`. Completed status below takes effect
when the associated PR merges. Real provider acceptance remains explicit in the
ledger. ReleaseKit #57 is a separate first-party product and does not block the
template benchmark. Its independent public product, observed user journeys and
remaining commercial gates are recorded in `docs/RELEASEKIT-ADOPTION.md`.

For #23, owner-operated real Google consent passed on D1 staging on 2026-11-26.
Verified sessions, logout protection and one signup credit grant across repeat
login were observed. See `docs/GOOGLE-ACCEPTANCE.md` for the sanitized evidence.

| #   | Task                                                                           | Status |
| --- | ------------------------------------------------------------------------------ | ------ |
| 1   | Scaffold: monorepo skeleton, official starters, shared packages, CI            | done   |
| 2   | Content app: keyword table → 100+ pages, sitemap/robots/llms, Pagefind         | done   |
| 3   | SaaS app: auth, dashboard, credits, Stripe billing, admin                      | done   |
| 4   | Deploy both apps to `*.workers.dev` + verify 200 (needs Cloudflare account)    | done   |
| 5   | Final verification pass + docs/BUILD-REPORT.md                                 | done   |
| 6   | Remove zh locale, restore English-only SaaS (#2)                               | done   |
| 7   | Exercise Stripe test-mode flow + record evidence (#3)                          | done   |
| 8   | Green CI deploy on main: secrets/vars/database_id + docs (#4)                  | done   |
| 9   | Regenerate THIRD_PARTY_NOTICES.md against lockfile (#5)                        | done   |
| 10  | Doc drift: page count, wrangler names, content-collections note (#6)           | done   |
| 11  | Landing: product visual, display font, bento, honest testimonials (#7)         | done   |
| 12  | Dashboard/admin: hide Admin nav, dedupe KPI, /admin redirect (#8)              | done   |
| 13  | Content overview page: fill the empty first screen (#9)                        | done   |
| 14  | Independent staging and real Worker regression harness (#18, PR #20)           | done   |
| 15  | Stripe orders, lifecycle reconciliation and atomic credit ledger (#19, PR #21) | done   |
| 16  | Verify transactional email delivery and password recovery on staging (#22)     | done   |
| 17  | Owner-run Google sign-in and callbacks on Cloudflare (#23)                     | done   |
| 18  | Safe hosted OAuth diagnostics and manual verification runbook (#27)            | done   |
| 19  | Isolate user KV demo values and internal configuration (#28)                   | done   |
| 20  | First-deploy setup from an already-configured template (#29)                   | done   |
| 21  | Retain safe OAuth diagnostics for hosted-test investigation (#33)              | done   |
| 22  | Extract typed application data access (#35)                                    | done   |
| 23  | PostgreSQL backend with shared business acceptance (#36)                       | done   |
| 24  | Provider-aware database setup, deployment and CI (#37)                         | done   |
| 25  | Hosted rate limiting and abuse controls (#41)                                  | done   |
| 26  | Atomic file quotas and R2 recovery (#42)                                       | done   |
| 27  | Durable email jobs and scheduled maintenance (#43)                             | done   |
| 28  | Readiness checks and recovery drills (#44)                                     | done   |
| 29  | Owned-product plan and acceptance criteria (#45)                               | done   |
| 30  | Hosted hardening evidence and remaining launch gates (#51)                     | done   |
| 31  | Escape dynamic email template values (#52)                                     | done   |
| 32  | Reliable AI tasks and atomic credit reservations (#55)                         | done   |
| 33  | Hosted monitoring, recovery and business-load acceptance (#56)                 | done   |
| 34  | ReleaseKit owned-product MVP and first-party acceptance (#57)                  | done   |
| 35  | TanStarter feature comparison and roadmap reconciliation (#58)                 | done   |
| 36  | Account lifecycle and private client-state isolation (#59)                     | done   |
| 37  | Administrator search and account management (#60)                              | done   |
| 38  | Newsletter synchronization and provider configuration (#61)                    | done   |
| 39  | Deterministic newsletter lease acceptance (#69)                                | done   |
| 40  | Restore app navigation on small screens (#71)                                  | done   |
| 41  | Wait for settled authentication before checkout navigation (#73)               | done   |
| 42  | Centralize public site identity and navigation configuration (#76)             | done   |
| 43  | Guided project creation and optional repository deployment (#78)               | done   |
| 44  | Complete configurable account and social navigation (#80)                      | done   |
| 45  | Optional browser analytics provider configuration (#82)                        | done   |
| 46  | Safe template update review for independent project history (#83)              | done   |
| 47  | Guided origins and GitHub deployment configuration (#86)                       | done   |
| 48  | Saved taglines and typed AI decisions (#88)                                    | done   |
| 49  | Saved text-to-speech examples (#90)                                            | done   |
| 50  | Owned image captioning examples (#91)                                          | done   |
| 51  | Saved image editing examples (#92)                                             | done   |
| 52  | Source-linked web search examples (#93)                                        | done   |
| 53  | Complete translation language controls (#94)                                   | done   |
| 54  | Reconcile template claims and benchmark closure (#95)                          | done   |
| 55  | Reject stale preview servers in isolated test acceptance (#98)                 | done   |
| 56  | Reusable bounded server-side KV cache helpers (#102)                           | done   |
| 57  | Durable payment alerts for Discord and Feishu (#101)                           | done   |
| 58  | Clarify API key lifetime and one-time handling (#107)                          | done   |
| 59  | Configurable private storage and paginated file management (#106)              | done   |
| 60  | Validated blog metadata and configurable pagination (#110)                     | done   |
| 61  | Configurable default theme and brand assets (#111)                             | done   |
| 62  | Private profile avatars and account navigation (#112)                          | done   |
| 63  | Production-scoped idempotent optional chat (#116)                              | done   |
| 64  | Server-authoritative authentication method selection (#118)                    | done   |
| 65  | SaaS public metadata, sitemap and blog visibility (#117)                       | done   |
| 66  | Correct dashboard quick-action destinations (#123)                             | done   |
| 67  | Standalone waitlist and roadmap adoption pages (#125)                          | done   |
| 68  | Revalidate queued generation owners before inference (#129)                    | done   |
| 69  | Serialize subscription checkout and recover pending sessions (#130)            | done   |
| 70  | Verify transient generation storage recovery and backend evidence (#132)       | done   |
| 71  | Recover pricing checkout after confirmed session expiry (#135)                 | done   |
| 72  | Avoid idle maintenance KV mutations (#137)                                     | done   |
| 73  | Enforce shared plan entitlements for keys and storage (#140)                   | done   |
| 74  | Explicit Stripe production payment mode (#141)                                 | done   |
| 75  | Configurable product catalog and subscription intervals (#142)                 | done   |
| 76  | Reusable deployment profiles and optional services (#143)                      | done   |
| 77  | Composable capabilities and business navigation (#144)                         | done   |
| 78  | Three independent project portability acceptance (#145)                        | done   |
| 79  | Honor documented empty provider defaults (#152)                                | done   |
| 80  | Reject checkout with incomplete Stripe fulfillment configuration (#153)        | done   |

| 81 | Fixed-version Open SaaS comparison and growth scope (#156) | done |
| 82 | Validated content lifecycle and discovery (#157) | done |
| 83 | Optional consent-controlled PostHog conversion analytics (#158) | done |
| 84 | Optional Ghost public content import and publishing (#159) | done |
| 85 | Optional Chatwoot with provider selection and account isolation (#160) | done |

Growth stages G1–G5 (#156–#160) are implemented and merged in PRs #161–#165.
Controlled acceptance is complete. Real PostHog, Ghost and Chatwoot follow-up
results and the remaining production-specific/indexing boundaries are recorded;
see `docs/GROWTH-ROADMAP.md`.

| 86 | Real local growth provider acceptance and browser handoff (#167) | done |

Completion of #167 takes effect when its PR merges. Local provider acceptance and
remaining hosted checks are recorded in `docs/GROWTH-PROVIDER-ACCEPTANCE.md`.

| 87 | Isolated public growth provider acceptance and native dispatch fix (#169) | done |

Completion of #169 takes effect when its PR merges. Public Ghost dispatch/recovery
and Chatwoot dashboard evidence are recorded in `docs/GROWTH-PROVIDER-ACCEPTANCE.md`;
real PostHog receipt/person/funnel also passed. Crisp and production-specific
checks remain explicit.

| 88 | Repository onboarding, architecture and SEO/GEO documentation (#171) | done |

| 89 | Align content canonical URLs and review sample-content quality (#172) | done |
| 90 | Enforce app/shared-package import boundaries in CI (#173) | done |
| 91 | Bound payment-alert replay delivery acceptance (#176) | done |

Completion of #172, #173 and #176 takes effect when each associated PR merges.
The import guard and violating fixtures are documented in `docs/ARCHITECTURE.md`;
content conventions and editorial review are in `docs/CONTENT-PUBLISHING.md` and
`docs/CONTENT-REVIEW.md`.

| 92 | Configure project custom domains and canonical origins (#179) | done |
| 93 | Reusable content hub, reading experience and discovery (#180) | done |
| 94 | Bound generation ban acceptance waits beyond queue batching (#183) | done |

Custom-domain deployment #179 is verified on both HTTPS origins.
Completion of #180 takes effect when its PR merges.
Completion of #183 takes effect when its PR merges.

| 95 | Deployed SEO/GEO audits and optional observation workflow (#185) | done |

Completion of #185 takes effect when PR #186 merges. The manual audit and optional
operator workbench are implemented; provider login/extension collection and real
search outcomes remain separate in `docs/DISCOVERY-ACCEPTANCE.md`.

| 96 | Review inherited Astro/SVGO SAX license compatibility (#187) | done |
| 97 | Publish the independent Astro and SaaS deployment guide (#188) | done |

Completion of #188 takes effect when its PR merges. The published guide and its
fresh-project validation are recorded in `docs/DISCOVERY-ACCEPTANCE.md`; provider
retrieval and indexing remain explicit external checks.

| 98 | Make core search and Ghost guides actionable for first-time operators (#190) | done |

Completion of #190 takes effect when its PR merges. Core-page editorial decisions
and controlled validation are recorded in `docs/CONTENT-REVIEW.md` and
`docs/DISCOVERY-ACCEPTANCE.md`; external indexing and citation remain separate.

| 99 | Correct public database, authentication and billing claims (#192) | done |
| 100 | Review legacy answers, preserve redirects and document database adoption (#193) | done |
| 102 | Wait for avatar decoding in browser acceptance (#196) | done |

| 101 | Verify manual Google and AI discovery outcomes after content review (#194) | external pending |

| 103 | Clarify template adoption and publish sourced selection guidance (#201) | done |

Completion of #201 takes effect when its PR merges. Local validation and external
tool limitations are recorded in `docs/TEMPLATE-SELECTION-REVIEW.md`; search and
provider recommendation outcomes remain under #194.

| 104 | Optional discovery notifications and external tool acceptance (#203) | done |
| 105 | Fix public form labels and pricing heading hierarchy (#205) | done |
| 106 | Resolve blog pagination canonical and sitemap redirects (#207) | done |
| 107 | Map acquisition intent and publish sourced selection comparisons (#210) | done |
| 108 | Improve homepage feature-label contrast (#211) | done |

| 111 | Restore scheduled monitoring after account recovery (#217) | done |

Completion of #205 and #207 takes effect when their respective PRs merge. See
`docs/PUBLIC-SEMANTICS-ACCEPTANCE.md` and `docs/BLOG-DISCOVERY-ACCEPTANCE.md`.

Discovery tool setup, completed manual audits and release acceptance are recorded in `docs/DISCOVERY-TOOLS-ACCEPTANCE.md`. Completion of #203 takes effect only when the acceptance PR merges after successful main deployments, live fix/proof verification and accepted IndexNow receipts. Final run IDs and notification evidence are recorded in #203; search and citation outcomes remain under #194.

| 109 | Measure template entry actions and local adoption milestones (#214) | done |
| 110 | Publish a measured local template adoption case study (#216) | done |

| 112 | Apply open-source SEO/GEO tools and record useful findings (#221) | done |
| 113 | Link legal pages from the default homepage footer (#222) | done |
| 114 | Describe the SaaS homepage in document and social titles (#226) | done |
| 115 | Remove noindex response header from public sitemap (#228) | done |
| 116 | Clarify SEO metadata and connect the SaaS homepage to guides (#232) | done |
| 117 | Serve llms.txt and llms-full.txt from the SaaS app (#234) | done |
| 118 | Use absolute URLs in content llms.txt exports (#239) | done |
| 119 | Exempt sextant hosts from zone AI bot blocking (#237) | done |
| 120 | Resolve SaaS llms body links against their public origin (#242) | done |

| 121 | Diagnose signup navigation and isolate browser fixture visitors (#225) | done |
| 122 | Verify linked production analytics handoff (#220) | done |
| 123 | Track external listings and community launch (#236) | external pending |
| 124 | Publish the standalone project creator (#238) | done |
| 125 | Align public AI retrieval robots policy (#243) | done |
| 126 | Reconcile milestone and acceptance records (#244) | done |

The December 1 reconciliation confirms that #232, #234, #237 and #239 are
merged and deployed. #237 covers training-crawler access; the public retrieval
policy and its live verification are tracked separately in #243.
Real scheduled monitor executions resumed, but their observed multi-hour gaps do
not meet the configured 15-minute target; see `docs/MONITORING-ACCEPTANCE.md`.

| 127 | Wait for confirmed analytics consent in click acceptance (#249) | done |

| 128 | Diagnose intermittent PostgreSQL reset-mail acceptance (#251) | callback isolation repaired; Dec 13 D1/PostgreSQL repeated acceptance passed with sanitized timeout evidence; original delivery cause unproven |

Completion of #225 takes effect when the signup navigation repair merges. The
controlled delayed-route regression and historical evidence boundary are in
`docs/SIGNUP-ACCEPTANCE.md`.

Completion of #217 takes effect on merge after three real Cloudflare alarm
receipts span two 15-minute intervals. The live receipt record is in #217;
manual checks and the initial failed deployment are retained separately.

| 129 | Pilot hostname-scoped retrieval of published guides (#256) | done |
| 130 | Keep the first product pageview linked during redemption (#259) | done |
| 131 | Reposition Sextant as MIT TanStarter alternative and archive historical docs (#263) | done |
| 132 | Bump create-sextant to 0.1.1 pinned to v0.1.0 storefront release (#265) | done |
| 133 | Synchronize the cloud Round 8 audit baseline through focused PRs (#267-#274) | done |
| 134 | Align documentation, TODO index, and README preview screenshots with Round 8 updates (#276) | done |
| 135 | Release v0.2.0 and bump create-sextant to 0.2.0 pinned to v0.2.0 (#278) | done |
| 136 | Reconcile verified Stripe discounts and actual receipts (#281) | done |
| 137 | Integrate Paykeel WebCrypto SDK for Creem MoR, Alipay V3, and WeChat Pay V3 credit packs (#280) | done |
| 138 | Shared admin investigations, scoped keys, CLI and MCP (#282) | done |
| 139 | Allocate credit lots atomically and support bounded credit redemptions (#283) | done |
| 140 | Add dual-database admin control plane, execution engine, and RLS/rate-limit hardening (#287) | done |
| 141 | Expose scoped User API, Zod v4 OpenAPI 3.1 specs, self-hosted /docs/api explorer, and START.md (#289) | done |
| 142 | Build complete Admin CLI and dual-plane Remote MCP (#291) | done |
| 143 | Build modular Admin Console UI, Sextant UI primitives, zero-dependency SVG charts, and upgraded reports (#293) | done |
| 144 | Complete Admin Governance UI (approvals, audit diff, agent keys, settings, redemptions), user credit lots UI, E2E coverage, and docs alignment (#295) | done |
| 145 | Fix payment edge cases, Admin CLI profile precedence, CSRF origin gaps, legacy redirects, and OpenAPI drift (#297) | done |
