# Update an independent Sextant project

A project created by `pnpm project:create --git` has independent Git history.
Its public `sextant.project.json` records the committed template revision used at
creation. A direct upstream merge has no shared ancestor with that product.
Use a revision-to-revision review bundle and Git's three-way file merge instead.
This preserves the product's history and gives local edits explicit conflicts.

`pnpm project:update` **prepares a review bundle**. It never applies a patch,
fetches a repository, creates commits, pushes, installs dependencies, migrates a
database or deploys a Worker. It reads committed local template objects and the
clean product's manifest/status; it does not evaluate code at the selected
revision. New code and scripts must be reviewed before running them.

## Prepare the baseline

Keep a separate Sextant template checkout. Update that checkout through your
normal trusted remote, install its dependencies, and select a commit you have
reviewed. Run the updater from this current template checkout, even if the old
product does not yet contain the command.

The product must have a clean Git checkout with a committed creation manifest.
Ignored secrets, dependencies and local state may remain. If creation was done
without `--git`, initialize and review the product's own first commit before using
this workflow; do not indiscriminately stage private files. The command requires
a Git root and rejects symlinks/submodules that need separate manual treatment.

For a product with an origin remote, first bring its main up to date while clean:

```bash
git fetch origin main
git switch main
git merge --ff-only origin/main
```

Use local main for a project with no remote. Do not overwrite uncommitted work;
commit it on its own branch or safely stash it before preparing an update.

From the template checkout:

```bash
pnpm project:update --target ../northstar --ref origin/main --dry-run
pnpm project:update --target ../northstar --ref origin/main --output .sextant.local/updates/northstar
pnpm project:update --verify --output .sextant.local/updates/northstar
```

`--source /absolute/path/to/template` selects another local template checkout.
`--ref` is required and resolves to an immutable commit recorded in the bundle.
It must descend from the product's recorded template revision. If the source is
shallow or the baseline is missing, obtain the necessary history from the trusted
template repository first. Do not guess a newer baseline or replace the manifest
with the current template revision to silence an error.

Dry run performs no writes or network calls. Preparation writes only a new
`--output` directory outside the product. Existing output is refused, including
partial output left by an interrupted attempt. Choose a new directory to retry.
A bundle without the final `update.json` completion marker is not ready to use.

## Review the bundle

| File              | Meaning                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `source.patch`    | Ordinary tracked source changes, including adds/deletes, binary changes and executable modes               |
| `protected.patch` | Upstream configuration and migration differences for individual review; never apply the whole file blindly |
| `REVIEW.md`       | Revisions, changed paths and acceptance checklist                                                          |
| `update.json`     | Product ID/HEAD, template revisions, paths and SHA-256 artifact checksums; written last                    |

Checksums detect incomplete/changed artifacts; they do not establish that an
upstream commit is trustworthy. Review the source revision and both patches.
The bundle contains upstream differences, not copies of product files or secrets.
Environment values, local state, dependencies and generated build output are
excluded by the same export rules as project creation. This is not a secret
scanner for an arbitrary custom template repository.

Protected files include:

- Public identity/navigation, capability and commercial catalog configuration,
  deployment profile JSON, and root `package.json`. Bring new
  scripts/dependencies across while retaining the product name and decisions.
- Every app Wrangler configuration. Keep owned resource IDs, account settings,
  domains, environment bindings, secrets and Cron allocation.
- `.github/` configuration. Keep repository permissions and the opt-in deployment
  gate; review new checks and build variables deliberately.
- D1 and PostgreSQL migration directories, including snapshots/journals. Review
  included migrations for the selected database before applying them locally.
- Generated project content such as `README.md`, `AGENTS.md`, `GETTING-STARTED.md`,
  and the commit feed.

The revision manifest is never automatically advanced. Even an update with no
ordinary source changes can still require protected-file decisions.

## Apply in a dedicated product worktree

Confirm the product HEAD still matches `productHead` in `update.json`. If it has
moved, regenerate the bundle from its new clean state. From the product root:

```bash
git worktree add .worktrees/template-update -b chore/template-update origin/main
git -C .worktrees/template-update rev-parse HEAD
```

Use `main` instead of `origin/main` for a product without a remote. The new
worktree's HEAD must also match the bundle's recorded product HEAD. Use another
branch/worktree name if that name is already in use.

Replace the paths and `SELECTED_TEMPLATE_COMMIT` below with the reviewed values
from the bundle. Fetching imports the base blobs needed by Git's three-way merge;
it does **not** merge the template commits into the product's ancestry or change
its origin remote. No unrelated-history merge is needed.

```bash
git -C .worktrees/template-update fetch --no-tags --no-write-fetch-head /absolute/path/to/sextant-template SELECTED_TEMPLATE_COMMIT
git -C .worktrees/template-update apply --3way /absolute/path/to/bundle/source.patch
git -C .worktrees/template-update status --short
git -C .worktrees/template-update diff --cached
```

Skip `git apply` when `source.patch` is empty. Git stages successful applications.
An overlapping local edit can cause an expected nonzero exit with conflict stages.
Inspect `git status`, resolve only the affected files, and stage the resolutions.
Do not rerun the patch blindly or use a blanket ours/theirs decision. Do not use
force, reverse patches or a hard reset to bypass conflicts. The original product
checkout and its private variables remain available throughout.

Review `protected.patch` separately. Copy required semantic additions into the
product's existing configuration and inspect the final diff. Never restore entire
Wrangler/site/workflow files from the template. If a new source feature requires
new configuration keys, add those keys while retaining the product's values.
Preserve the root package name while reconciling scripts/dependencies with the
updated lockfile.

For migrations, use the included new migration rather than generating a duplicate.
If an already-applied migration changed upstream, design a forward migration;
rewriting deployed history is not an update strategy. D1 and PostgreSQL adoption
remain separate choices; changing an adapter does not migrate existing data.

## Verify and finish

From the update worktree, after reviewing dependency and script changes:

```bash
pnpm install --frozen-lockfile
pnpm db:migrate:local
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

Run provider-specific suites when their behavior changed. For PostgreSQL, use the
local disposable PostgreSQL acceptance commands in [development](development.md).
Do not copy production credentials into the worktree for tests. Private local
variables are ignored and are not copied by `git worktree`; use explicit local
test configuration when needed. Review the build-generated commit feed before
staging it. Remote migration/deployment follows the product's separate release
process after review and backup decisions.

After all source changes and protected-file decisions are complete and acceptance
passes, edit only `templateRevision` in `sextant.project.json` to the bundle's `to`
commit. Preserve `version`, `id` and `name`. Record any deliberate skipped upstream
changes in the product update PR: moving the baseline treats them as reviewed,
so future bundles will not repeatedly offer those same changes. Do not advance
it while work remains unresolved.

Commit code, documentation, migrations and the manifest together on the update
branch, then open a focused product PR. Merge through the normal review process.
The product's Git ancestry remains independent. Creation's ignored resume state
is not an updater state; do not run `project:create --resume` after advancing a
project's template baseline.

If an update is abandoned, preserve any useful edits and remove only its dedicated
worktree through the product's normal Git workflow. Do not modify the primary
checkout or advance its manifest. Regenerate a fresh bundle for a later attempt.

## Acceptance boundaries

Unit fixtures cover independent Git roots, three-way preservation of local edits,
explicit overlap conflicts, adds/deletes, binary and executable-mode changes,
protected files, secret exclusion, absent/unrelated baselines, clean-state guards,
symlink rejection, no-op bundles, read-only preview, partial-output refusal and
checksum verification. Tests actually import the template objects and apply the
patches in a separate product worktree; checking filenames alone is insufficient.

Real exported-project rehearsal on 2026-11-25: an independent Northstar project
was created at `378e641301b1a0ee37803cbd518327533acc50d4` and updated to
`b9a3b52267bbf6dd3db67128e0863a3250fce838`. All 29 ordinary changed files applied
in a dedicated product worktree. The one protected site configuration change was
reviewed and its account/social fields added while preserving Northstar identity.
Dependency installation, local D1 migration, format/lint/typecheck, 154 then-current
unit tests, both builds and 25 browser regressions passed. Original project
configuration, private auth variable file and baseline remained byte-identical.
Only the accepted update branch advanced the manifest and received a local commit.
The updater implementation also passed all 180 current template unit tests.

No GitHub publication, hosted migration, production secret upload or deployment is
part of this acceptance. The public benchmark documents Git updates; Sextant's
review bundle addresses its intentional independent-history export design.

Source reviewed on 2026-11-25: [TanStarter updates](https://docs.tanstarter.dev/updates).
