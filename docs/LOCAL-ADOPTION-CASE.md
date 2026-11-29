# Harbor Notes local adoption case

Issue #216, observed November 29, 2026. This is a maintainer experiment, not an
independent customer story. The [sanitized record](local-adoption-case.json)
contains the exact revision, environment, command timing and report output.

## Method

Create a new directory from committed template revision
`67a50f9302b5f1f3c9f172cd2ecce98396648740`, with name/brand Harbor Notes, tagline
“Notes for a small research team” and preset `free-tool`. Request no GitHub or
Cloudflare actions. The template checkout and its dependencies were already ready;
the pnpm store was populated. Time each command using Python's monotonic clock.
No cloud-cost measurement or competitor deployment was performed.

The host was macOS arm64. The shell resolves Node 26.11.1, while `pnpm exec node`
and the pnpm scripts resolve Node 24.22.1. pnpm was 12.16.1. The measured runtime
is therefore the pnpm script runtime, not the shell's standalone Node version.

| Command in order                                          | Wall seconds | Result                                                    |
| --------------------------------------------------------- | ------------ | --------------------------------------------------------- |
| `pnpm project:create` with the documented flags           | 12.64        | Export, install and local D1 migrations completed         |
| `pnpm --silent project:adoption` in the generated project | 0.21         | Local milestones true; deployment unrecorded              |
| `pnpm typecheck` in the generated project                 | 6.94         | Workspace checks passed                                   |
| `pnpm build` in the generated project                     | 4.42         | Both applications built                                   |
| `pnpm test:capabilities` in the generated project         | 22.50        | One browser scenario passed; runner reported 10.2 seconds |

This is one warm-cache observation, not an expected duration, cold-install test,
production deployment timing or comparative speed claim. Raw output is retained
privately; it contains local paths and disposable test details. The sanitized
record is sufficient to inspect what is and is not claimed.

## Browser coverage

The generated free-tool project's existing capability scenario checked public
module visibility and brand, signup, dashboard navigation, hidden unavailable
modules, logout protection, subsequent login and password reset through the local
mailbox. It uses isolated local Worker/database services and controlled providers.
No email was delivered externally and no hosted payment or inference was requested.
The free-tool case has no enabled commercial product checkout; it must not inherit
the full template's payment acceptance claim.

## Adoption evidence and recovery

The recorded export, dependency-install and local-migration milestones are true.
Deployment is false with null timestamp/database, meaning no recorded evidence.
The new report omits private paths, names, credentials and cloud identifiers and
never submits data. A local report is editable and does not establish a unique
customer count or attribution to a website visitor.

The actual creation run required no recovery. Creator unit tests separately cover
migration failure and resume, export-only/dry-run behavior and invalid deployment
receipts. A later independent deployment must have its own provider evidence;
`deploy:setup` records its receipt only after both URL checks succeed.

## Publication acceptance

The original article uses a stable publication ID/URL, organization authorship,
real dates and revision-pinned implementation sources. It links to the existing
selection, deployment and database guides. Publication validation, content build
and browser/mobile acceptance are recorded with the PR and release. Search
indexing, provider retrieval and natural AI citations remain external issue #194.

Local publication acceptance passed format, lint (two existing warnings), boundaries,
typechecks, 476 unit tests and the content build. The 390 px browser viewport and
document width both measured 390 px; visual inspection confirmed readable title,
metadata and opening content. Live release checks remain attached to the PR.
