# Template adoption measurement

Issue #214 separates template entry intent from demo product conversion. It does
not claim a measured acquisition lift or a complete visitor-to-deployment funnel.

## Evidence and coverage

| Stage                          | Evidence                                                        | Meaning and limit                                                                |
| ------------------------------ | --------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Read a guide                   | Consented `$pageview`, `surface=content`, guide `path`          | Page navigation, not proof the article was read                                  |
| Enter the product from a guide | Existing `product.entered` and consented handoff                | Campaign/identity only when both origins opt in                                  |
| Open source                    | `template.source_opened`                                        | Click on marked homepage/About or social source links; not a clone               |
| Start setup                    | `template.setup_opened`                                         | Marked homepage/header/About/demo-pricing link to `/docs`; not a completed setup |
| Export a project               | Matching manifest and local creator state                       | Export completed, not installed or deployed                                      |
| Install and migrate locally    | Completed creator steps                                         | Only stages run by the creator, including a successful resume                    |
| Deploy both apps               | Completed creator deployment or matching `deploy:setup` receipt | At least one successful run, not current uptime or first-ever deployment time    |
| Demo signup/payment            | Existing `user.signed_up` / `payment.succeeded`                 | Demo product activity, never template adoption                                   |

Arbitrary article links, context-menu copy/open actions and unconsented visits
are not captured as template intent. Modified primary clicks and middle clicks
are captured without intercepting navigation. Markers are limited to the full
template presentation. Product-mode signup links remain product actions.

## Browser configuration and reports

Use the existing [PostHog configuration](../POSTHOG.md); the template defaults remain
opt-out. Events contain only allowlisted properties. Template intent records the
referring path, `surface`, bare `site_origin` and any established guide campaign,
not the external destination, link text, query, fragment or form contents.

Filter production browser reports to the exact two production `site_origin`
values. Keep other origins and historical events without that field out of those
reports. Exclude recorded synthetic acceptance distinct IDs even when testing on
the production domains. The production report's start time is the verified
activation date; earlier absence is not measured zero traffic.

Use unique consenting visitors and event counts as different metrics. An ordered
`$pageview` -> `template.setup_opened` or `template.source_opened` funnel measures
intent only. Guide-to-product attribution additionally depends on the documented
handoff; blockers and missing consent leave identities separate. Do not divide
independent CLI report counts by browser visitor counts to invent a conversion rate.

The existing free PostHog project can be reused with origin/identity filters when
its plan does not allow a second free project. Keep synthetic and production
insights explicitly named; do not upgrade or add billing to complete acceptance.

## Local progress report

```bash
pnpm project:adoption --target ../my-project
# Or inside that generated project:
pnpm project:adoption
```

The command reads `.sextant.local/create-state.json`, the matching
`sextant.project.json`, and an optional `.sextant.local/adoption-deployment.json`.
It prints only the template revision, validated preset and milestone booleans,
plus the last recorded deployment timestamp/database where available. It makes
no network requests or writes. It excludes project ID/name, account/resource IDs,
local paths, repository URLs, credentials and arbitrary state properties.

Only after both app URL checks pass does `deploy:setup` write a matching local
receipt for a generated project. Dry runs, setup-only mode and failures cannot
create a successful receipt. An earlier successful receipt is historical evidence,
not erased by a later failed deployment and not a statement of current health.
An older creator's completed deployment can be reported without inventing its date.

A `false` flag means no recorded completion. Manually running installation,
migration, direct Wrangler or CI does not update creator state. Deleted/moved or
mismatched creation state fails closed; inspect the original evidence instead of
fabricating a receipt. Reports are locally editable self-reports. Review before
voluntary sharing; count independently verified projects only in an operator
ledger with evidence, date and explicit synthetic/real classification. The CLI
never uploads the report or links it to a browser visitor.

## Acceptance

Unit checks cover allowlisted origins, failed migration and resume, export-only and
dry-run behavior, receipt identity/date validation, setup-only and failed URL
checks. Browser checks cover opt-in/revocation, both source-link surfaces, normal
and modified navigation, private URL exclusion and existing account isolation.
Fresh local and provider receipt evidence is recorded with the issue/PR; synthetic
completion is not a customer, search ranking or natural AI citation outcome.

### Local acceptance on November 29, 2026

The fast tier passed format, lint (two pre-existing warnings), import boundaries,
workspace typechecks, 479 unit tests and both application builds. Eleven isolated
browser regressions passed, including expired consent, revocation, modified source
clicks and SPA setup navigation. The SPA check caught and fixed event loss during
route state refresh by observing marked clicks before router handlers run.

A new `free-tool` project, Harbor Notes, was created from implementation commit
`67a50f9302b5f1f3c9f172cd2ecce98396648740`. Real local installation and D1 migration
completed; the generated project's report, typechecks and both builds passed. Its
report correctly shows no recorded deployment. This is maintainer acceptance, not
an independent customer adoption or a cloud deployment timing claim.

### Consent readiness regression on December 1, 2026 (#249)

CI run 46639865064 failed the product source-click event check while signup and
order isolation passed. The test clicked Allow analytics and immediately left
the page, although product consent becomes active only after its preferences
request succeeds. A controlled 500 ms delay on that request reproduced the same
missing-event assertion (10 passed, one failed); the unchanged local baseline
without the delay passed all 11 cases.

Source/setup click acceptance now waits for the visible Product analytics on
confirmation before its next action, and source revocation waits for Product
analytics off. Both affected tests retain the controlled delay so CI exercises
the pending-consent state. Event counts, destinations, modified clicks and private
URL exclusions remain asserted. Production consent/transport, retries and timeouts
are unchanged. The full growth suite passed all 11 cases with the delay retained.

Private runs: `1796126982058-d1-e2e-8f0ea4` (unchanged baseline),
`1796127078932-d1-e2e-7e63a0` (controlled failure), and
`1796127212035-d1-e2e-25b99e` (fixed regression). This fixture correction does not
accept the separately tracked live PostHog linkage in #220.

The product resolves an incoming guide identity before recording its first
consented pageview. A route update during redemption retains the current path.
If redemption fails, navigation and consented product-local measurement continue.
