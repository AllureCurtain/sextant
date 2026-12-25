# Sextant

Sextant is a Cloudflare-native template for building outbound sites fast: one repo, two decoupled apps, shared plumbing. `apps/content` is a content / GEO site (Astro). `apps/saas` is a SaaS app (TanStack Start). Each app deploys on its own to Cloudflare Workers.

## Tech stack

| Layer           | Choice                                                                        |
| --------------- | ----------------------------------------------------------------------------- |
| Language        | TypeScript, strict mode                                                       |
| Content site    | Astro + `@astrojs/cloudflare`                                                 |
| SaaS app        | TanStack Start + Hono, React 19                                               |
| Runtime         | Cloudflare Workers (Wrangler); Node 22 LTS or newer for tooling               |
| Database        | Cloudflare D1 or Supabase PostgreSQL + Drizzle ORM                            |
| Files           | Cloudflare R2                                                                 |
| Auth            | Better Auth                                                                   |
| Payments        | Stripe or Paykeel (Creem MoR, Alipay V3, WeChat Pay V3; test mode by default) |
| Email           | Resend (free tier) or Cloudflare Email                                        |
| Analytics       | Optional browser providers; separate server business events                   |
| Styling         | Tailwind CSS v4                                                               |
| Components      | shadcn/ui (SaaS app)                                                          |
| Icons           | lucide-react                                                                  |
| Forms           | React Hook Form + Zod                                                         |
| Server state    | TanStack Query                                                                |
| Validation      | Zod                                                                           |
| Jobs            | Cloudflare Queues                                                             |
| Cron            | Cloudflare Cron Triggers                                                      |
| Content search  | Pagefind                                                                      |
| Testing         | Vitest + Worker integration + Playwright regression                           |
| Lint/format     | ESLint (flat config) + Prettier                                               |
| Package manager | pnpm workspaces                                                               |

## Layout

```
sextant/
  README.md
  AGENTS.md               # this file
  TODO.md                 # index of open issues, one row each
  THIRD_PARTY_NOTICES.md
  package.json            # pnpm workspaces + root scripts
  .github/workflows/ci.yml
  START.md                # quick-start onboarding & deployment overview
  docs/
    ARCHITECTURE.md       # app/package responsibilities and import boundaries
    development.md        # commands, env vars, deploy, release
    decisions.md          # append-only technical decisions (Dec 2026+; older in docs/archive/)
    archive/              # historical plans, reviews, and dated acceptance logs
  apps/
    content/              # Astro content / GEO site; rules in apps/content/AGENTS.md
    saas/                 # TanStack Start SaaS app; rules in apps/saas/AGENTS.md
  packages/
    admin-cli/            # Commander-based sextant-admin CLI
    analytics/            # browser providers, consent and handoff
    content-trigger/      # optional Ghost webhook Worker
    create-sextant/       # standalone npm project creator CLI
    deploy/               # shared deploy scripts
    deploy-cli/           # project creation, setup, launch, reviewed updates
    email/                # Resend wrapper + escaped email templates
    guides-search/        # optional hostname-scoped guide search Worker
    monitor/              # independent Cloudflare operational monitor Worker
    seo/                  # shared SEO/GEO generators
    site-config/          # public brand, navigation, SEO defaults, capabilities
```

## Common commands

Full command list in `docs/development.md`.

```bash
pnpm install
pnpm dev:content          # content site at http://localhost:4321
pnpm dev:saas             # SaaS app at http://localhost:3000
pnpm build                # both apps
pnpm typecheck
pnpm lint
pnpm check:boundaries
pnpm format:check
pnpm test                 # Vitest unit tests
pnpm test:e2e             # Playwright smoke tests
pnpm deploy:content
pnpm deploy:saas
```

## Development process

- Issue-driven after the scaffold. Direction is settled in a GitHub issue first, with completion criteria written down, before touching code. `TODO.md` is the index of open issues, one row each.
- One PR does one thing: a minimal feature, or the complete closure of one issue. Split unrelated changes.
- One worktree per task, created from the latest main **inside the repo at `.worktrees/<name>`** (`git worktree add .worktrees/<name> -b <branch> origin/main`). `.worktrees/` is gitignored — never put worktrees outside the project dir or commit it. Never commit directly on main; main only receives PR merges.
- Branch names are `<type>/<kebab-case-description>` with types `feat|fix|docs|refactor|test|chore|build|ci|perf`. No issue numbers in branch names; link the issue from the PR with `Closes #123` or `Refs #123`.
- Code, tests, and docs go in the same PR.

## Before pushing

Run the fast tier for the apps the change touched:

```bash
pnpm format:check
pnpm lint
pnpm check:licenses
pnpm check:boundaries
pnpm check:schema
pnpm check:design
pnpm typecheck
pnpm test                 # affected suites
pnpm build                # affected app
```

Never bypass checks. CI runs the same gates.

## Source of truth

| Information                         | Authority                          |
| ----------------------------------- | ---------------------------------- |
| Quick-start and architecture        | `START.md`, `docs/ARCHITECTURE.md` |
| Commands, env vars, deploy, release | `docs/development.md`              |
| Technical decisions                 | `docs/decisions.md`                |
| Content model and GEO rules         | `apps/content/AGENTS.md`           |
| SaaS API, auth, billing             | `apps/saas/AGENTS.md`              |
| Current progress                    | `TODO.md`                          |
| Reused code and licenses            | `THIRD_PARTY_NOTICES.md`           |

## Hard rules

- All English: docs, code comments, commit messages, branch names, UI copy. No Chinese in the repo. Conversation with the agent may be in Chinese; the written artifacts stay English.
- Never commit secrets. New environment variables go in `.dev.vars.example` in the same change.
- Money and credits are always integers in minor units (cents; 1 credit = 1 unit), never floating point.
- API contract first: Zod schemas + a routes table before handlers. No undocumented endpoint in the SaaS app.
- Webhook handlers verify the provider signature and deduplicate by event id.
- Cross-platform: dev scripts are pnpm scripts only; no `.sh`-only or `.bat`-only scripts.
- Read `docs/decisions.md` before changing a technology choice or overturning an existing one.
- The content app must not import auth or billing code. The SaaS app must not import the content pipeline.
- Reused open-source code keeps its LICENSE / NOTICE files; new dependencies must be MIT, Apache-2.0, BSD, or ISC licensed. Owner-approved existing exceptions are limited to exact package/version/license entries in `docs/license-exceptions.json`, with notices retained. Run `pnpm check:licenses`; upgrades outside that ledger require review.

## Documentation index

| When                                | Read                     |
| ----------------------------------- | ------------------------ |
| Starting any task                   | `TODO.md`                |
| Current docs and onboarding         | `docs/README.md`         |
| App/package responsibilities        | `docs/ARCHITECTURE.md`   |
| SEO/GEO implementation and outcomes | `docs/SEO-GEO.md`        |
| Quick-start overview                | `START.md`               |
| Commands, env vars, deploy, release | `docs/development.md`    |
| Historical scaffold plan & reviews  | `docs/archive/`          |
| Technical decisions                 | `docs/decisions.md`      |
| Content model and GEO rules         | `apps/content/AGENTS.md` |
| SaaS API, auth, billing             | `apps/saas/AGENTS.md`    |
| Reused code and licenses            | `THIRD_PARTY_NOTICES.md` |

## Documentation update rules

- Documentation is updated in the same PR as the code.
- Starting or finishing a task: update `TODO.md`.
- A technical decision made: append an entry to `docs/decisions.md`.
- New command or environment variable: update `docs/development.md` and `.dev.vars.example`.
- A user-visible behavior change: update `README.md`.
