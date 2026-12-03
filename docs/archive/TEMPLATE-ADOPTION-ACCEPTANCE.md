# Template adoption acceptance

This closes the local adoption review for #95 after the focused capability PRs.
All timestamps below are UTC on 2026-11-25. These are local, isolated acceptance
receipts; they do not create a new hosted product or verify every provider account.
No external email, channel message, paid model call or new cloud resource was used.

## Fresh branded project

The guided creator exported `Northstar & Co` / `northstar-parity` from template
snapshot `ba48def99429df3129bc7722753c7c9a9224080f` into a new temporary directory.
It completed frozen installation, local D1 migrations and independent Git
initialization. Product revision `5a8319b4d92dea112546a4453c11cec2027ded80` had one
initial commit, no remotes and no inherited template history. Private variables
and progress were ignored, and source staging bindings were absent.

Format, lint, typecheck, 277 unit tests and both app builds passed. The complete
browser suite passed 42 tests with four fixture-specific skips. Receipt
`1795637987848-d1-e2e-332c1d/result.json` records success at
`2026-11-25T20:22:26.887Z` against that product revision.

Manual use of the normal development commands confirmed the configured brand
in both apps, the actual quickstart, signup with ten credits, refresh persistence,
logout and login. Dashboard and Profile were inspected at 390px; account
navigation remained usable without horizontal overflow. This use found the
shortcut defect tracked in #123, subsequently covered by focused browser tests.

A second independent export from template snapshot
`449d5b087bbfd60f66fcb055b818599d487550b8` used slug `northstar-final`. Product
revision `577b50f724f7446495b0fbbe773882eeaa3a9cc0` again passed all fast gates,
277 units, both builds and 43 browser tests (four fixture-specific skips), including
the shortcut fix. Receipt `1795638587172-d1-e2e-5971cd/result.json` completed at
`2026-11-25T20:32:27.198Z`. These snapshots predate the separate #125 pages.

## Real independent-history update

`project:update` prepared a review bundle from the first project's recorded
`ba48def99429df3129bc7722753c7c9a9224080f` baseline to template snapshot
`189ece2a032d9406ff67492794f0d5fb0d146043`. Checksums and the review classified two
source files and zero protected files. A three-way application in a product
worktree succeeded without merging unrelated histories. Brand, bindings and
private configuration were preserved. After format, lint, typecheck, 277 units
and both builds passed, product commit
`ceb29561fe09a721e3a06a712f23f131524bc026` accepted those two files and advanced
only the public template manifest.

The snapshot IDs above identify local acceptance before the implementation
branches were rebased for focused PRs; they are historical receipts, not release
tags or a recommendation to update a new project to those intermediate snapshots.
Use the merged template revision recorded by your own creator invocation.

## Final focused additions

PR #124 fixes API Keys, Files and Usage dashboard destinations, including recent
activity. Its browser checks cover actual clicks, reload and back navigation.
PR #126 adds standalone waitlist/roadmap routes and source customization docs.
Its complete browser suite passed 45 tests with four fixture-specific skips,
including actual waitlist creation/duplicate responses, a controlled 503 followed
by retry, saved-without-mail feedback and a 390px roadmap. The local receipt
`1795639002905-d1-e2e-8c2c7e/result.json` completed at
`2026-11-25T20:39:24.331Z`; this local run used the implementation working tree
before its commit, so its recorded base revision is not an exact-head receipt.
Both PRs require separate D1/PostgreSQL CI on their actual pushed heads.

The final #95 PR checks the combined code, current docs and example labels.
Exact-head CI links belong to each focused PR; the local counts above must not
be substituted for a different revision's CI. Four skips are fixture branches
for alternate configuration/provider cases, not claimed successful assertions.

## Evidence and remaining owner work

Local logs and screenshots were inspected during acceptance and remain in
private temporary/test-run directories, not committed database or credential
artifacts. Public source, tests, PR check runs and this scoped summary are the
reviewable record. The unit/browser fixtures simulate selected providers.

Retained external acceptance is listed in [the alignment ledger](../TANSTARTER-ALIGNMENT.md):
funded search, real optional provider dashboards and delivery, plus
product-specific domains/secrets/quotas and launch validation. Google owner
consent (#23) subsequently passed on dedicated D1 staging on 2026-11-26; see the
[Google acceptance ledger](GOOGLE-ACCEPTANCE.md). New products still configure
and validate their own OAuth client and callback.
Historical hosted AI/auth/billing/operations receipts remain separate. ReleaseKit
#57 is the owner's next product validation, not an unfinished template feature.

## Three product presets and reviewed updates — 2026-11-26

Issues #140–#145 add shared plan entitlements, explicit live/test payment mode,
validated configurable catalogs and monthly/yearly terms, isolated deployment
profiles, enforced capabilities and business navigation. Three independent
products passed clean install/migration/builds, 333 unit contracts, both database
adapters and configured browser/authentication journeys. Real update/resume and
offline profile plans preserved product choices and paused Cron. See
[portability acceptance](PORTABILITY-ACCEPTANCE.md) for exact revisions, original
failures, successful receipts and the distinction from hosted provider acceptance.

The public TanStarter homepage was checked again on 2026-11-26. Functional
benchmark scope remains the common SaaS/adoption capabilities; existing provider
and architecture differences are intentional and are not described as full
external-provider parity.

## November 28, 2026: avatar image readiness (#196)

A complete PostgreSQL browser run exposed a test race after reloading settings:
the avatar element was visible before its image response decoded. Use a bounded
poll of the decoded image width; a missing or invalid image still fails. Retain
all upload retry, persistence, account navigation and private removal checks.

Validation: frozen install, formatting, lint, types, unit tests and both builds
passed. The full local PostgreSQL browser run passed 54 tests with 23 existing
configuration-dependent skips; the roadmap navigation check also passed.
