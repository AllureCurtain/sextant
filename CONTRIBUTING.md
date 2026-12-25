# Contributing to Sextant

Thanks for helping improve Sextant. Start with the [architecture](docs/ARCHITECTURE.md),
[documentation index](docs/README.md) and repository rules in [AGENTS.md](AGENTS.md).
All repository documentation, UI text, code comments, branches and commits use English.

## Discuss the change

Search existing issues before opening a bug report or feature proposal. Describe
the problem, scope and observable acceptance criteria in an issue before changing
code. Keep one PR focused on a minimal feature or the complete closure of one
issue. Changes to technologies or runtime boundaries need an explicit decision
record in `docs/decisions.md`.

For usage help, see [SUPPORT.md](SUPPORT.md). Report potential vulnerabilities
privately using [SECURITY.md](SECURITY.md), not a public issue.

## Set up a contributor checkout

Install Node 22.23.4 or newer and pnpm 12.16.1. Fork the repository and clone your
fork, then add the canonical repository as `upstream`:

```bash
git clone https://github.com/YOUR_USERNAME/sextant.git
cd sextant
git remote add upstream https://github.com/AllureCurtain/sextant.git
git fetch upstream
mkdir -p .worktrees
git worktree add .worktrees/my-change -b docs/my-change upstream/main
cd .worktrees/my-change
pnpm install --frozen-lockfile
```

Maintainers use `origin/main` for the base. Branch names use
`feat|fix|docs|refactor|test|chore|build|ci|perf` followed by `/kebab-case-description`.
Do not include issue numbers. Keep worktrees inside the repository's `.worktrees/`
and never commit directly to main. Add an issue row to `TODO.md` when work starts.

For a product instead of a template contribution, use the
[project creator](docs/PROJECT-CREATION.md). It creates fresh bindings and a private
local auth secret. A contributor clone retains the template's public deployment
configuration; do not deploy it unchanged. See [development](docs/development.md)
for local variables, migrations and isolated test resources.

## Implementation expectations

- Preserve the content/SaaS boundary and keep private server configuration out of
  browser-visible shared packages.
- Add API schemas and route documentation before handlers. Check authorization
  on the server. Use both data adapters for database behavior changes.
- Keep money and credits as integers; verify and deduplicate signed provider events.
- Add or update tests that demonstrate the behavior and failure modes. Never use
  real customer data or production services for automated fixtures.
- Keep secrets, raw private logs and local evidence out of Git. New variables
  belong in the relevant `.dev.vars.example` and `docs/development.md`.
- Update docs with the change. User-visible behavior belongs in the README or its
  linked guide; append technical decisions and retain third-party license notices.
- Preserve unrelated local changes. Do not mass-format or refactor unrelated files.

## Validate and submit

Run the required fast tier before pushing:

```bash
pnpm format:check
pnpm lint
pnpm check:licenses
pnpm check:boundaries
pnpm check:schema
pnpm check:design
pnpm typecheck
pnpm test
pnpm build
```

For app behavior, also run affected real Worker/browser/provider suites listed in
[development](docs/development.md#testing). D1/PostgreSQL changes need both-backend
acceptance; PostgreSQL tests require Docker or a dedicated loopback test database.
Run config-mutating fixture commands sequentially in one checkout. Full CI remains
required; a documentation PR does not bypass required checks.

Push the task branch and open a PR against `AllureCurtain/sextant:main`. Use
`Closes #123` for complete issue closure or `Refs #123` for partial work. Describe
the resulting behavior, test commands/results, limitations and any configuration
or migration impact. Screenshots help for visible changes. Do not claim live
provider acceptance when only fixtures were run.

Maintainers review and merge after required checks pass. Resolve review feedback
on the same branch; refresh the issue index when the task completes.

## Clean up after merge

Verify the PR is merged, the worktree has no uncommitted/untracked work and any
useful ignored files are retained. Stop its local preview/test processes before
running `git worktree remove .worktrees/my-change` from the main checkout.
For squash merges, compare the final PR tree/patch with the merge result rather
than relying only on commit ancestry. Delete the local branch only after confirming
its work is integrated. Keep shared `.sextant.local` evidence and private variables.

## License and community

Contributions are made under the repository's [MIT license](LICENSE). Preserve
reused code notices and only add dependencies allowed by [AGENTS.md](AGENTS.md).
Participation follows the [Code of Conduct](CODE_OF_CONDUCT.md).
