# Independent product portability acceptance

Date: 2026-11-26. Scope: the six owner-approved portability issues #140–#145.
This is controlled local acceptance, not a new hosted deployment or live charge.
No subagents were used. Existing Google acceptance and paused staging Crons were
not changed.

## Source and independent history

The five implementation PRs are #146 (entitlements), #147 (payment mode), #148
(catalog/intervals), #149 (deployment profiles) and #150 (capabilities/presets).
Their combined merged baseline is `9cf2491aea05d0cdad21c955f3083b6cb90d41f4`.
Three fresh projects were exported from `c2879bcf8dca0386ebd0520996283f93be4955aa`,
which adds the acceptance journeys on top of that merged baseline. Creation used
`--git --skip-install --yes`, then a real frozen install and local migration.
Each product has its own initial history and isolated state. Product changes and
reviewed updates use dedicated worktrees inside that product.

| Product    | Preset and configured behavior                                                                    | Initial product commit                     | Accepted product commit                    |
| ---------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------ |
| plainkit   | `free-tool`: accounts and API keys; no billing, credits, uploads or AI                            | `4ef781c255a3809bd6cc44e9dd4ae56bef02a0af` | `06f5617c827280ebebb3235113282e03f4eaac5c` |
| studiodesk | `subscription-saas`: Starter/Studio, EUR 29 monthly / EUR 290 yearly, zero credit grants          | `ee9c28f677bf6aa21fc608c97765b634b7eb8a16` | `ef3f4b1a26ba6ea45c660cdba112962b34318659` |
| sparkdraft | `ai-credit`: five signup credits, Studio subscriptions and EUR 5/20 packs granting 50/250 credits | `c258cf56086335641c4ac2f681c5d8cd47a584b8` | `e9a66506343cacc412c5c37f782e3e0848541916` |

All three add a product-owned authenticated `/projects` page and configure its
`business:projects` app/account links through public site config. Commerce,
capabilities, identity, navigation and deployment profiles are ordinary product
files. A diff inspection confirmed that no core backend handler was patched to
make any fixture pass. The route tree changes only register the new product page.
These are adoption fixtures, not three launched businesses.

## Validation

Each fresh project completed frozen installation, D1 migration, format, lint,
typecheck and both Astro/Start builds. After the reviewed update, each passed all
333 unit tests and the same gates/builds again. Lint reported warnings but no
errors; final template checks retain only the two pre-existing warnings.

| Product    | D1 configured API contracts | PostgreSQL configured API contracts | D1 browser product journeys | PostgreSQL browser product journeys | Email verification/recovery, each database |
| ---------- | --------------------------- | ----------------------------------- | --------------------------- | ----------------------------------- | ------------------------------------------ |
| PlainKit   | 3 passed                    | 3 passed                            | 1 passed                    | 1 passed                            | 4 API + 2 browser passed                   |
| StudioDesk | 3 passed                    | 3 passed                            | 3 passed                    | 3 passed                            | 4 API + 2 browser passed                   |
| SparkDraft | 3 passed                    | 3 passed                            | 5 passed                    | 5 passed                            | 4 API + 2 browser passed                   |

The configured contracts check anonymous and authenticated disabled API requests,
readiness, signup grants, actual API-key allocation limits and private-file count
limits/ownership. Each active product settles using its declared plan, currency,
amount and interval. Renewal event aliases do not double-grant credits. Enabled
AI saves a result and charges one credit; disabled AI cannot reserve a credit.

Browser journeys exercise configured branding, signup, logout, protected-route
redirect, login, password reset and login with the replacement password. At 390px
width they follow the custom Projects link. Hidden modules have no menu/tab/action
and disabled pricing/playground URLs return 404. Every active configured product
completes checkout, including both EUR subscription intervals and both EUR packs.
AI output survives refresh. An extra SparkDraft browser run with no AI provider
passed five tests, including its explicit setup message and disabled submit.

Email tests use only the isolated private R2 mailbox. They cover required
verification, tampered/expired links, reset-token replay, old-password/session
rejection, enumeration-safe responses and foreign callback rejection. No external
message was sent. Optional live provider availability is not inferred from these
results.

A separate manual Ego browser visit registered a PlainKit account, inspected its
free dashboard, opened Projects from the app navigation and account menu, checked
a 390px screenshot, logged out, and observed `/projects` redirect to login.
The screenshot stays private at `.sextant.local/portability-plainkit-mobile.png`.
The complete default-template browser regression for #144 separately passed 47
tests with five optional-mode skips; the expanded default product journey passed
four tests. #150's public D1/checks and PostgreSQL CI jobs both succeeded.

## Defects found and repaired

1. Unit tests used the adopting product's demo plan names, grants and AI switch.
   Changing to a valid preset caused 24/25/7 failures in the first three runs.
   Library tests now use explicit stable fixtures, while integration/browser tests
   use the product's actual public config. No production switch was forced on.
2. The controlled checkout page omitted its UTF-8 declaration, so EUR signs were
   garbled in browser tests. The provider double now declares UTF-8; all EUR
   checkout paths passed after the fix. This was a fixture defect, not a claim
   of a Stripe-hosted checkout defect.
3. Manual logout exposed template-only login copy claiming Stripe/AI on a free
   product. Login now uses configured identity and only advertises enabled,
   configured features. The focused browser journey checks the login pitch.
4. Generated product CI inherited template-demonstration-only regressions. Presets
   now select configured product contracts, browser/missing-provider checks and
   account verification on both databases, while keeping fast gates/builds and
   the explicit deployment gate. The template retains its broader demo CI.

An early browser-test authoring attempt used a card attribute absent from the
actual component; the locator was corrected before the accepted template run.
An alternate-catalog fixture initially omitted the `.ts` suffix required by Node
CLI imports; its public config was corrected before final runtime acceptance.
Original failed receipts remain in local logs; successful reruns do not erase
those observations.

## Real update, resume and deployment planning

Each independent project prepared and verified an update bundle from its creation
baseline to `2e1119d1047b5308c5a748ca7b1b51b7c9fb2b84`. The source patch applied
with `git apply --3way` in a new product worktree without conflicts or an unrelated
history merge. The changes repair tests/tooling; the product CI choice was reviewed
explicitly as protected configuration. The manifest advanced only after review.
Byte comparisons confirmed that brand/navigation, catalog, capabilities, both
Wrangler files and the project-specific profile were preserved. Source history
is available as imported Git objects but is not an ancestor of the product.

Creation resume was run against each original target. It retained the saved
preset and completed steps; private signing-secret hashes before/after matched.
No secrets appear in this document or public manifests. A final fresh free-tool
export from `9543c9baed40effbf09fbef9b2062e72968e4d11` confirmed that creation
selects portable CI and keeps deployment opt-in. That final revision only adds
lint-compatible type imports after the accepted update candidate.

Each product's `environment plan --profile deploy/product-staging.json` produced
a distinct Worker/state prefix, explicit services, retained core R2/KV/Queues and
Cron disabled. Free-tool selected no prices/AI; StudioDesk selected only the two
Studio price variables; SparkDraft selected its four configured prices and AI.
`stripe:catalog` produced the matching offline EUR terms. These commands made
no provider calls or writes. Setup/secrets/Cron preservation is additionally
covered by the command doubles in the 333-unit suite; it is not new hosted
resource acceptance.

## Repeat

From a new product after editing its public config and adding its business route:

```text
pnpm install --frozen-lockfile
pnpm db:migrate:local
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:integration --suite capabilities
pnpm test:postgres --suite capabilities
pnpm test:capabilities
pnpm test:capabilities --postgres
pnpm test:capabilities --missing-ai
pnpm test:auth:email
pnpm test:postgres:email
pnpm environment plan --profile deploy/product-staging.json
pnpm stripe:catalog
```

Runtime commands use fixed local ports and must run sequentially. Install/build
checks in independent directories can run concurrently. Add product-specific
tests for real business code; these fixtures demonstrate reusable infrastructure.

## Remaining product launch responsibilities

Configure owned provider accounts, test/live separation, callback URLs, domains,
email sender, resource quotas and recovery schedules for each launched product.
Replace sample editorial/legal content and validate actual users. Historical
Google, Resend, Workers AI and Stripe sandbox receipts remain valid only for their
recorded environments/revisions. This milestone does not activate live billing,
fund search providers, validate demand or promise feature-for-feature support for
TanStarter's alternative payment/AI providers. The accepted architecture and
intentional differences are retained in `TANSTARTER-ALIGNMENT.md`.

## Final login correction and receipt index

A second verified update to template `19de90ed8be761154ef04ebef6ca233277f8f256`
carried the login-copy repair and type-only test import cleanup. Final product
commits are PlainKit `1f4a01657ae3e4e01cbdb0e13e09612d214ac01a`, StudioDesk
`b5581a6a37b6c4c4f8c01f590f49cf536ac741f8` and SparkDraft
`b9521ed26409a09b3fcb17256cc753c691e3ba3f`. The table above names the earlier
backend/full-adapter acceptance revisions; final D1 browser journeys passed 1, 3 and 5 tests respectively, rechecking
the new login presentation and completing the same product paths. No backend behavior
changed in this second update. The final template fast gates and SaaS build passed.
The manual browser refresh confirmed the corrected PlainKit pitch.

Sanitized [run receipts](../evidence/portability-20261126.json) record exact product
revisions, completion times, adapter/mode and pass status. No cookies, credentials,
account data or provider snapshots are included.
