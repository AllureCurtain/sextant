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
