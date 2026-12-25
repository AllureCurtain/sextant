# @sextant/saas

The product application: TanStack Start, React 19 and Hono on Cloudflare Workers.
It owns Better Auth, accounts/admin, Stripe billing and integer credits, private
R2 files, durable AI/email jobs and optional growth integrations.

`src/server-entry.ts` dispatches API, SSR, public discovery, queue and scheduled
work. `src/server/api.ts` defines application contracts. `src/server/data/`
provides D1 and PostgreSQL implementations of the same business data interface.
The app has its own public Markdown blog and does not import the Astro pipeline.

## Local start

Use the root [project creator](../../docs/PROJECT-CREATION.md) for a product with
fresh local bindings, auth secret, dependencies and migrations. Contributor
checkouts follow [development setup](../../docs/development.md#setup); optional
provider credentials are needed only for the services you exercise.

From this workspace:

```bash
pnpm dev                # http://localhost:3000
pnpm typecheck          # TypeScript
pnpm build              # Validate blog, generate commit feed, build SSR/client
pnpm db:migrate:local   # Migrate the selected local database
```

Use root `pnpm test:integration` and `pnpm test:e2e` for isolated Worker/browser
checks; `pnpm test:postgres` and `pnpm test:postgres:e2e` exercise PostgreSQL.
See [development](../../docs/development.md) for provider setup, database generation,
remote migrations and deployment. Do not deploy the template's existing bindings
as your own product configuration.

## Guides

- [Architecture](../../docs/ARCHITECTURE.md) and [app rules](AGENTS.md).
- [Commerce](../../docs/COMMERCE.md), [storage](../../docs/STORAGE.md), [capabilities](../../docs/CAPABILITIES.md).
- [SaaS SEO](../../docs/PUBLIC-SEO.md), [blog](../../docs/CONTENT-PUBLISHING.md), [operations](../../docs/OPERATIONS.md).
- [Full documentation index](../../docs/README.md).
