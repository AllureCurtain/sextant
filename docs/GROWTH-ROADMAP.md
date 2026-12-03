# Growth integrations roadmap

Approved 2026-11-27. Implement in dependency order, one issue/PR per stage.
Keep the Astro content site and TanStack Start application independent.

| Stage | Issue | Deliverable                                                        | Evidence boundary                                                   |
| ----- | ----- | ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| G1    | #156  | Fixed-version Open SaaS comparison                                 | Source review and local prerequisites; no upstream end-to-end claim |
| G2    | #157  | Validated content lifecycle, metadata, discovery and product entry | Build, lifecycle and browser checks; external indexing separate     |
| G3    | #158  | Optional PostHog, preferences and conversion contract              | Controlled delivery tests; real project receipt separate            |
| G4    | #159  | Optional public Ghost content source                               | Controlled lifecycle/failure checks; target instance separate       |
| G5    | #160  | Optional Chatwoot with account isolation                           | Controlled widget checks; dedicated inbox roundtrip separate        |

See [Open SaaS comparison](OPEN-SAAS-COMPARISON.md). Each implementation must
update development instructions, configuration examples, relevant decisions and
its issue entry here and in TODO. Progress is also maintained in the owner's
Obsidian project notes. Do not mark unmerged PRs or unavailable live checks done.

New services are optional and disabled by default. Reuse provider APIs rather
than importing entire applications or replacing authentication, storage or billing.
Public deployment is a separate step: merging main triggers deployment.

## Implementation completion (2026-11-27)

All five stages merged into main in dependency order through PRs #161–#165.
Their final PR revisions passed the complete `checks` and `postgres` CI jobs.
The merged application tree is identical to the tested G5 tree (`721ba19`).
Main CI runs again before either application deploys.

The implementation includes 367 unit tests, isolated content and Ghost publication
lifecycle builds, D1/PostgreSQL conversion checks, browser preference and identity
checks, optional chat account-isolation checks, and independent project export
verification. Provider fixtures establish integration contracts, not real service
receipt or growth outcomes. Operational deployment evidence is maintained in the
owner's Obsidian project notes.

Remaining external acceptance after the initial five stages (historical):

- PostHog: configure a dedicated project and observe real receipt and the conversion
  funnel. Delivery remains best-effort; the payment ledger is authoritative.
- Ghost: use a real instance to publish, update, rename and withdraw content, then
  verify the separately deployed signed trigger, rebuild and recovery path.
- Chatwoot: use a dedicated inbox to verify the actual vendor SDK, mobile layout,
  account isolation and browser-to-operator reply roundtrip.
- SEO/GEO: observe search indexing and AI citations over time; successful technical
  checks do not establish rankings or acquisition results.
- Open SaaS: the fixed-source comparison and executable local prerequisites are
  recorded; the upstream full signup/payment journey was not executed.

PostHog, Ghost and Chatwoot remain optional and disabled by default. These external
acceptance items do not change the completed implementation status, and must not be
reported as passed until their evidence is recorded.

## Follow-up acceptance (#167)

The detailed provider audit adds complete browser handoff coverage, actual local
Ghost/Chatwoot services, and real workerd restart/alarm acceptance. It found and
corrected the trigger compatibility-date startup failure missed by bundle-only
checks. See [provider acceptance](archive/GROWTH-PROVIDER-ACCEPTANCE.md) for the per-stage
evidence matrix and remaining hosted acceptance.

## Public provider follow-up (#169)

Real PostHog Cloud receipt, identity merge and the ordered five-step funnel passed
on a dedicated free project. Ghost 6/MySQL production-mode lifecycle and public
signed webhook → cloud alarm → Actions → content deployment/recovery passed.
Public HTTPS Chatwoot passed the real operator-dashboard reply and account/mobile
journey, including the specified primary-tab cookie restriction. Runtime testing
fixed native fetch invocation; Cloud testing fixed signup occurrence timestamps.
See [provider acceptance](archive/GROWTH-PROVIDER-ACCEPTANCE.md) for evidence and limitations.

Remaining work is production-domain/CSP acceptance when configuring a concrete
product, long-lived service operations, optional Crisp live receipt, and observed
search indexing/AI citations. Upstream Open SaaS full signup/payment remains an
unexecuted comparison item. Temporary Ghost/Chatwoot resources were removed;
PostHog's dedicated free project and synthetic insight are retained for review.
