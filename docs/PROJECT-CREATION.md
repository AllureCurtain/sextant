# Create an independent project

The guided entry point exports a committed Sextant revision, applies your public
identity, installs dependencies and migrates a disposable local D1 database.
Local creation is the default. Git history, GitHub publication and Cloudflare
deployment are separate explicit choices. The standalone `create-sextant` launcher runs this creator from a pinned
template checkout in a temporary directory. Pass the destination first, followed
by creator options. Use the same launcher version to resume an interrupted run.

## Prerequisites and local creation

Install Node 22.23.4 or newer, Git and the pnpm version pinned in `package.json`
(currently 12.16.1). Run the published creator from the parent directory of your new project.
Local creation works without a cloud account, payment key or email provider.

```bash
pnpm create sextant my-product --yes
```

### Choose a version

Check `npm view create-sextant@latest version templateRevision`. Versions before 0.3.0 show only the package version. The GitHub release and the npm launcher are published separately. For repeatable creation and resume, substitute the published version in `pnpm create sextant@X.Y.Z my-product --yes`. Compare `templateRevision` in the generated `sextant.project.json` with the commit behind the release tag.

If npm is behind, use the checkout below and run `git checkout --detach vX.Y.Z` with the desired release tag before installing. Run `pnpm project:create --target ../my-product --yes` from that checkout.

To work from a contributor checkout, install its dependencies and run the creator locally.

```bash
git clone https://github.com/AllureCurtain/sextant.git sextant-template
cd sextant-template
pnpm install --frozen-lockfile
pnpm project:create
```

The terminal prompts for an empty/new destination, project slug, brand,
tagline, preset, payment provider, and hosted database (with defaults in brackets).
Explicit flags support noninteractive use:

```bash
pnpm project:create --target ../northstar --name northstar --brand "Northstar" --tagline "Plan a better week" --yes
```

The slug uses 1–50 lowercase letters, digits or hyphens and also names the new
Workers and resources. Brand/tagline are single-line public text. Then run
`pnpm dev` from the new project to start both apps together (or run
`pnpm dev:saas` and `pnpm dev:content` in separate terminals).
The apps open at localhost ports 3000 and 4321. Sign up with a disposable account;
local email is captured by the test provider and sends no external messages.
Billing, hosted AI and external identity providers still require configuration.
Remote bindings are disabled in Vite by default. To use actual Workers AI locally,
authenticate Cloudflare and export `SEXTANT_REMOTE_BINDINGS=true` to the dev
process; inference then consumes provider usage. Hosted bindings are unchanged.

`--skip-install` exports only. Run `pnpm install --frozen-lockfile` and
`pnpm db:migrate:local` inside the generated project when ready. `--ref <revision>`
selects an available local template commit (default `HEAD`); uncommitted template
edits are not exported. The resolved commit is recorded in `sextant.project.json`.

```bash
pnpm project:create --target ../northstar --name northstar --brand "Northstar" --dry-run
```

Dry run checks local prerequisites and reads the selected Git revision. It makes
no project or build writes and performs no authentication or provider requests.
It does not prove credentials, remote quotas or deployment readiness. The initial
template dependency installation is a separate prerequisite.

## What changes in the new project

- Fresh public brand, tagline and SEO descriptions in `packages/site-config/src/site.ts`.
- Default SEO images/icons and contact destinations cleared; a requested GitHub
  repository becomes the public source link.
- Fresh local Wrangler configuration, resource names, development origin and a
  random private `BETTER_AUTH_SECRET`. No source accounts, deployment bindings,
  named staging environments, credentials or local database are copied.
- No inherited Git history or upstream commit feed. Local state stays inside
  the new project even when its parent directory is another Git repository.
- Tailored product-owned `README.md`, `AGENTS.md`, `GETTING-STARTED.md`, and a
  public revision manifest (`sextant.project.json`); ignored private progress
  at `.sextant.local/create-state.json`. Upstream storefront screenshots under
  `docs/assets/` and internal template logs (`CHANGELOG.md`, `TODO.md`,
  `docs/archive/`) are excluded.
- CI checks retained, with deployment gated by `SEXTANT_DEPLOY_ENABLED=true`.

Only tracked regular source files are exported. Symlinks/submodules are rejected;
common secrets, build products, dependencies, worktrees and local state are
excluded. This is not a secret scanner: audit any custom template revision before
sharing it. Keep all LICENSE/NOTICE files. Sample editorial, legal, showcase and
marketing copy still need product-specific review; see [customization](CUSTOMIZATION.md).

## Optional Git and GitHub

`--git` initializes independent history on `main`. Configure global Git
`user.name` and `user.email` first; a template checkout's local identity is not
copied. `--repo owner/name` also initializes Git, creates a new GitHub repository
and pushes `main`. Authenticate the GitHub CLI with `gh auth login` first.

```bash
pnpm project:create --target ../northstar --name northstar --brand "Northstar" --git --yes
pnpm project:create --target ../northstar-public --name northstar --brand "Northstar" --repo YOUR_OWNER/northstar --visibility public --yes
```

Repositories default to private. Existing repositories are refused before export.
Remote actions require their flags; `--yes` only skips terminal prompts. Push
never uses force and validates the recorded GitHub repository identity and origin.
Initialization stages only generated public files and refuses unrelated staged
files; private variables/state remain ignored.

GitHub secrets are not uploaded by this command. For ongoing CI deployment, use
the secrets and URL variables documented in [development](development.md), review
the generated Wrangler bindings, then set the repository variable
`SEXTANT_DEPLOY_ENABLED` to `true`. Provider secret setup and repository creation
are different operations. Public/private GitHub billing and runner availability
remain account concerns.

## Optional Cloudflare deployment

Authenticate Wrangler, select your Cloudflare account and its existing
`workers.dev` subdomain, then opt in explicitly:

```bash
pnpm project:create --target ../northstar --name northstar --brand "Northstar" --deploy --subdomain YOUR_SUBDOMAIN --account-id YOUR_ACCOUNT_ID --yes
```

This delegates to `deploy:setup` for configuration, provisioning, migration,
Worker auth-secret synchronization, build, deployment and origin verification.
It reuses resources by their exact project names, so choose a unique slug for a
new product. Existing provider limits still apply. In particular, Queues and Cron
capacity are required; the command never pauses another service or upgrades a
plan. Resolve a quota failure in the selected account and resume.

`--database postgres --hyperdrive-id YOUR_HYPERDRIVE_ID` selects hosted PostgreSQL.
Supply `DATABASE_MIGRATION_URL` through the tooling environment; do not put it
on the command line. `CLOUDFLARE_ACCOUNT_ID` and `HYPERDRIVE_ID` can also supply
their flags. The existing deployment preflight validates Hyperdrive and database
identity. Local creation still starts with isolated D1; local PostgreSQL is a
separate documented setup. `--deploy` requires installation and cannot be combined
with `--skip-install`. It can be combined with GitHub publication.

## Failure and continuation

Nonempty targets are refused. For a project created by this command, resume the
saved plan from the template checkout:

```bash
pnpm project:create --target ../northstar --resume
```

Resume verifies directory and manifest identity, preserves edits and secrets,
and skips completed steps. Supply only `--target`, `--resume` and optional
`--dry-run`/`--yes`; new project/remote options are refused. Keep the project in
its original location until creation finishes. Deleting its private state removes
automatic continuation. A completed local-only run cannot be extended by changing
resume flags: run the ordinary deployment or Git commands afterward.

Install, migration and deployment failures retain the project. Provider output
is suppressed to avoid leaking credentials; use the reported stage and run the
relevant command directly in a trusted terminal for detailed diagnostics. If an
export itself fails, the error identifies the partial sibling directory to inspect.
The tool does not delete that directory automatically.

If repository creation ends without an acknowledged identity, resume stops rather
than guessing whether GitHub created it. Inspect GitHub manually; finish publication
with normal Git/GitHub commands once ownership is established. A failed push after
acknowledged repository creation can be resumed without creating another repository.
There is no destructive project/cloud deletion command.

## Acceptance boundary

Focused tests cover export filtering, clean bindings, dry run, nonempty targets,
prerequisites, nested no-Git exports, failure/resume, staged-secret refusal and
repository identity checks. GitHub and Cloudflare orchestration tests use command
doubles; they do not constitute live remote publication/deployment acceptance.
Fresh-directory local acceptance is recorded with the associated issue/PR.

### Recorded local acceptance — 2026-11-25

Two new temporary projects were exported from snapshots of the #78 implementation
with the brand `Northstar & Co`. The no-Git project completed frozen installation,
D1 migrations, both typechecks/builds and all 23 browser regressions. A second
project exercised real independent Git initialization: one initial commit, no
source history, and both `.dev.vars` and private state ignored/untracked.
Its generated files passed format, lint, typecheck, all 150 then-current unit
tests and both builds.

The standard development commands ran both apps concurrently at ports 3000/4321
after fixing their debugger-port collision and disabling implicit remote bindings.
Browser acceptance confirmed the configured brand in both apps, local signup,
the 10-credit grant, refresh persistence, logout and subsequent login. No external
email, payment, model inference or new cloud resource was used. The final template
checks passed format/lint/typecheck, 151 unit tests (14 creator tests), both builds
and all 23 browser regressions. An additional command test verifies that local
migration cannot inherit another checkout's provider/config/state overrides.

TanStarter's public CLI also describes custom-domain/payment automation,
repository secret synchronization, updateable upstream history and resource
deletion. Those are not claims of this entry point. Follow the alignment ledger
for subsequent adoption work; keep the existing Astro + Start/Hono architecture.

## Receive later template updates

Keep the public `sextant.project.json` manifest in the product repository. Run
`pnpm project:update` from a current local template checkout to prepare an update
review bundle between its recorded baseline and a selected new template commit.
The workflow preserves independent product history, separates protected
configuration/migrations, and leaves application to a dedicated product worktree.
Follow [template updates](TEMPLATE-UPDATES.md); do not merge unrelated template
histories or replace project bindings to get an update to apply.

## Connect product domains and GitHub Actions

After `deploy:setup` has configured real bindings, use `pnpm project:launch` to
preview independent app origins and optional custom-domain routes. Explicit flags
write local public configuration, configure GitHub variables, sync only required
deployment secrets via stdin, and separately enable the deployment gate.
[Launch configuration](LAUNCH-CONFIGURATION.md) covers the full order, Worker
runtime secrets and real-domain/provider acceptance.

The final benchmark pass re-created independent branded projects and exercised a
real reviewed update. See [template adoption acceptance](archive/TEMPLATE-ADOPTION-ACCEPTANCE.md)
for revisions, test counts and the separate external-launch boundary.

### Business presets

`--preset free-tool`, `--preset subscription-saas` and `--preset ai-credit`
write coherent public module, catalog, homepage and navigation selections. The
default `full` preserves the template demo. The saved plan and manifest record
the selected preset, and `--resume` reuses it. Configure the resulting public
files and add your own ordinary business routes; see [Capabilities](CAPABILITIES.md).

Product presets also select portable CI suites; the full template keeps its demonstration regressions. Existing projects review `.github/workflows/ci.yml` separately when adopting this change.

### Payment providers

Pass `--payment stripe` (default), `--payment creem`, `--payment alipay`, or
`--payment wechat` for billing-enabled presets. The creator sets
`PAYMENT_PROVIDER` in `apps/saas/wrangler.jsonc` and writes the matching
commented credential placeholders into `apps/saas/.dev.vars`.

## Inspect local adoption progress

Run `pnpm project:adoption --target ../northstar` from the template, or `pnpm project:adoption` inside a generated project. The command prints sanitized local milestone evidence without network access or writes. A successful `deploy:setup` records its verified completion for generated projects. See [adoption measurement](archive/ADOPTION-MEASUREMENT.md) for limits, skipped/manual steps and sharing.
