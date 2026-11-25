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

| Area                              | Public benchmark                                                                   | Sextant evidence                                                                                          | Status and next action                                                                                                                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework and hosting             | TanStack Start on Cloudflare Workers                                               | `apps/saas/vite.config.ts`, `src/router.tsx`, `src/server-entry.ts`; main CI builds and deploys both apps | Implemented; Hono dispatch through the custom Start entry is an intentional integration. No framework rewrite is needed.                                                                                                                       |
| Authentication                    | Credentials, optional Google login, verification and recovery                      | `src/server/auth.ts`, login/signup/recovery routes, `AUTH-ACCEPTANCE.md`                                  | Real email verification/recovery passed. Hosted Google remains owner-deferred (#23). Verification resend and guarded account deletion are covered by #59.                                                                                      |
| User account and private data     | Account settings and dashboard                                                     | `src/routes/settings.tsx`, `src/lib/api.ts`, `src/components/billing-history.tsx`                         | Profile/password/files/keys, retryable deletion and owner-scoped client state are implemented (#59); both database/browser suites cover the lifecycle.                                                                                         |
| Administration                    | Search, pagination, account status and ban/unban                                   | `src/routes/admin.tsx`, `/api/admin/users`                                                                | Bounded search/filter/pagination, safe account details and guarded role/ban/session operations are implemented under #60; D1/PostgreSQL acceptance is recorded in development documentation.                                                   |
| Payments                          | Stripe, Creem and Waffo checkout, subscriptions and portals                        | `src/server/payments/`, `PHASE-ONE-ACCEPTANCE.md`                                                         | Stripe sandbox lifecycle, refunds and atomic credits passed. Creem/Waffo are not implemented; additional vendors require their own issue and sandbox acceptance.                                                                               |
| Database, files and cache         | D1, R2 and KV                                                                      | Typed D1/PostgreSQL stores, file quota/recovery code, `DATABASE-ACCEPTANCE.md`                            | Implemented; dedicated hosted Supabase/Hyperdrive acceptance passed. Provider choice does not migrate existing data.                                                                                                                           |
| Transactional email               | Cloudflare Email and Resend                                                        | `src/server/jobs.ts`, `email-delivery.ts`, shared templates                                               | Durable Resend flow and real inbox receipt passed. Cloudflare provider selection exists but equivalent real delivery is unproven.                                                                                                              |
| Newsletter                        | Provider-backed subscriber management                                              | `src/server/newsletter/`                                                                                  | Durable subscribe/unsubscribe synchronization supports local, Resend Contacts and Beehiiv (#61). Missing configuration fails closed; live provider acceptance remains opt-in. See `NEWSLETTER-ACCEPTANCE.md`.                                  |
| AI                                | Text, speech, image understanding/generation/editing, search and decision examples | `src/routes/playground.tsx`, `/api/ai/tasks`, `AI-ACCEPTANCE.md`                                          | Reliable persisted generation and reserve/commit/release passed hosted text/image acceptance (#55, PR #63). Speech, captions, search, decision demos and supported image editing are separate gaps. Do not advertise unavailable capabilities. |
| Content and acquisition           | Landing, pricing, blog, metadata and marketing pages                               | SaaS routes, Markdown blog, Astro keyword pipeline, SEO package, Pagefind                                 | Implemented template content. Astro independently generates 106 pages; sample content/testimonials remain explicitly labeled.                                                                                                                  |
| Configuration and deployment      | Guided CLI provisioning and deployment                                             | `packages/deploy-cli`, `scripts/staging.mjs`, CI                                                          | Setup provisions resources and deploys both apps. Shared public identity, navigation and widget configuration are addressed by #76; see `CUSTOMIZATION.md`. A full clone-to-GitHub workflow remains the next adoption gap.                     |
| Themes, notifications and support | Themes, notifications, analytics and chat                                          | Theme tokens, notification bell, Crisp integration, Cloudflare analytics                                  | Core features exist. Alternative analytics providers and multi-language UI are outside the current accepted scope.                                                                                                                             |
| Operational acceptance            | Public template feature claims                                                     | `OPERATIONS.md`, `HARDENING-ACCEPTANCE.md`                                                                | Observed alert receipt, encrypted hosted D1/R2 restore and bounded business workload passed; independent scheduled execution remains #56. See `HOSTED-OPERATIONS-ACCEPTANCE.md`.                                                               |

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
first-party ReleaseKit validation; see `RELEASEKIT-VALIDATION.md`. Optional benchmark
features below are separate scope rather than claims of complete TanStarter parity.

## Current adoption work

The owner reaffirmed the complete TanStarter-style template experience as the
main goal. Issue #76 centralizes public brand, navigation, metadata, contacts and
optional widget visibility, with alternate-brand browser acceptance across both
apps. Guided project creation, prerequisite checks, provisioning/deployment and
GitHub initialization are next. ReleaseKit remains a real adoption example; its
private-repository CI billing limitation is not a Sextant acceptance gate.

## Work order and closure evidence

1. **#55: reliable AI tasks.** Finish the existing worktree; pass both database
   regressions, browser refresh/retry/failure journeys and real bounded hosted
   inference. Persisted output and charge must settle together. No paid upgrade.
2. **#59: account lifecycle and private client state.** Make visible account
   operations truthful and complete, prove account-switch isolation in one
   browser, and cover deletion/recovery semantics on both databases.
3. **#56: hosted operations.** Observe a real failure and recovery alert to the
   designated owner, restore encrypted database/object backups into newly
   created resources, then verify sign-in/files/credits and a bounded workload.
4. **#60 and #61: admin and newsletter completion.** Complete existing feature
   surfaces with authorization, provider failure and retry acceptance.
5. Add optional provider/media features only through focused issues with real
   credentials, cost bounds, API contracts and acceptance evidence. A registry
   entry or marketing label is insufficient.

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
