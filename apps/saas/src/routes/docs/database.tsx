import { createFileRoute } from "@tanstack/react-router";
import { Code, DocsPageIntro, SectionHeading } from "./index";

export const Route = createFileRoute("/docs/database")({
  component: DocsDatabase,
});

const TABLES: { name: string; purpose: string }[] = [
  { name: "user", purpose: "Better Auth accounts, including admin-plugin role/ban columns" },
  { name: "session", purpose: "Active sessions — the cookie token maps to a row here" },
  { name: "account", purpose: "OAuth + credential accounts linked to a user" },
  { name: "verification", purpose: "Password-reset, Magic Link, and email-verification tokens" },
  {
    name: "entitlement",
    purpose: "Per-user plan, provider customer ids, status, and credit balance",
  },
  { name: "stripe_event", purpose: "Webhook dedup — one row per processed provider event id" },
  { name: "api_key", purpose: "User API keys; only the SHA-256 hash is stored" },
  { name: "usage_event", purpose: "Audit trail of credit-consuming actions" },
  { name: "generation_task", purpose: "Atomic AI job & streaming chat reservations and results" },
  { name: "user_file", purpose: "Metadata for user-uploaded files in R2" },
  { name: "newsletter_subscriber", purpose: "Newsletter opt-ins in the selected database" },
  { name: "waitlist_entry", purpose: "Waitlist signups with optional source" },
];

function DocsDatabase() {
  return (
    <div className="min-w-0 max-w-3xl">
      <DocsPageIntro
        kicker="Documentation"
        title="Database & Custom APIs"
        blurb="D1 or PostgreSQL behind a single AppStore contract — plus the exact 5-step recipe for adding your own tables and Bearer-ready APIs."
      />

      <section className="mt-14">
        <SectionHeading id="database-provider">Choose a database</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          D1 is the default. Set{" "}
          <code className="font-mono text-xs">DATABASE_PROVIDER=postgres</code> to use PostgreSQL
          (such as Supabase or RDS). Local development uses a loopback{" "}
          <code className="font-mono text-xs">DATABASE_URL</code>; hosted Workers use a{" "}
          <code className="font-mono text-xs">HYPERDRIVE</code> binding with query caching disabled.
          Changing this setting does not migrate existing data between engines.
        </p>
        <div className="mt-4">
          <Code>{`pnpm --filter @sextant/saas db:generate:postgres
pnpm db:migrate:postgres   # uses DATABASE_MIGRATION_URL
pnpm test:postgres         # disposable local PostgreSQL suite`}</Code>
        </div>
      </section>

      <section className="mt-14">
        <SectionHeading id="schema-overview">Schema overview</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          D1 definitions live in{" "}
          <code className="rounded bg-panel-2 px-1.5 py-0.5 font-mono text-xs text-ink-1">
            src/db/schema.ts
          </code>{" "}
          and PostgreSQL definitions live in{" "}
          <code className="rounded bg-panel-2 px-1.5 py-0.5 font-mono text-xs text-ink-1">
            src/db/postgres-schema.ts
          </code>
          . Run <code className="font-mono text-xs">pnpm check:schema</code> anytime (also enforced
          in CI) to verify 1-to-1 table and column parity across all 22+ tables.
        </p>
        <div className="glass-surface mt-5 overflow-x-auto rounded-[20px]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-panel-2/65">
                <th className="px-4 py-2.5 text-left font-medium text-ink-1">Table</th>
                <th className="px-4 py-2.5 text-left font-medium text-ink-1">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-panel">
              {TABLES.map((t) => (
                <tr key={t.name}>
                  <td className="px-4 py-2.5 font-mono text-xs text-ink-1">{t.name}</td>
                  <td className="px-4 py-2.5 text-ink-2">{t.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-14">
        <SectionHeading id="adding-a-table">
          Adding a custom business table &amp; API (5-step recipe)
        </SectionHeading>
        <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-ink-2">
          <li>
            <strong>Declare the table in both schemas</strong>:{" "}
            <code className="font-mono text-xs">src/db/schema.ts</code> (
            <code className="font-mono text-xs">sqliteTable</code>) and{" "}
            <code className="font-mono text-xs">src/db/postgres-schema.ts</code> (
            <code className="font-mono text-xs">pgTable</code>). Money and credit amounts are always
            integers in minor units.
          </li>
          <li>
            <strong>Verify parity &amp; generate migrations</strong>:
          </li>
        </ol>
        <div className="mt-3">
          <Code>{`pnpm check:schema                                 # verifies D1 <-> Postgres column parity
pnpm --filter @sextant/saas db:generate           # generates D1 SQL in apps/saas/drizzle/
pnpm --filter @sextant/saas db:generate:postgres  # generates PG SQL in apps/saas/drizzle-postgres/
pnpm db:migrate:local                             # applies D1 migration locally`}</Code>
        </div>
        <ol
          className="mt-4 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-ink-2"
          start={3}
        >
          <li>
            <strong>Expose a typed repository on AppStore</strong>: add your repository interface to{" "}
            <code className="font-mono text-xs">src/server/data/contracts.ts</code> and implement it
            in <code className="font-mono text-xs">src/server/data/d1/</code> and{" "}
            <code className="font-mono text-xs">src/server/data/postgres/</code>.
          </li>
          <li>
            <strong>Declare the route in API_ROUTES &amp; mount in custom.ts</strong>: add the entry
            to <code className="font-mono text-xs">API_ROUTES</code> in{" "}
            <code className="font-mono text-xs">src/server/api.ts</code> (enforced by{" "}
            <code className="font-mono text-xs">api-parity.test.ts</code>) and register handlers
            inside <code className="font-mono text-xs">src/server/routes/custom.ts</code> (protected
            from upstream template merge conflicts during{" "}
            <code className="font-mono text-xs">pnpm project:update</code>):
          </li>
        </ol>
        <div className="mt-3">
          <Code>{`// apps/saas/src/server/routes/custom.ts
import { getStore } from "../data";
import { requireActor, type ApiApp } from "../http-context";

export function registerCustomRoutes(app: ApiApp) {
  app.get("/api/projects", async (c) => {
    // Supports BOTH browser session cookies and Authorization: Bearer sk_live_...
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    return c.json({ projects: await getStore().projects.list(actor.userId) });
  });
}`}</Code>
        </div>
        <ol
          className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-2"
          start={5}
        >
          <li>
            <strong>Add a sidebar entry</strong>: create{" "}
            <code className="font-mono text-xs">src/routes/projects.tsx</code> and add{" "}
            <code className="font-mono text-xs">
              {'{ key: "business:projects", label: "Projects", to: "/projects" }'}
            </code>{" "}
            to <code className="font-mono text-xs">navigation.app</code> in{" "}
            <code className="font-mono text-xs">packages/site-config/src/site.ts</code>.
          </li>
        </ol>
      </section>

      <section className="mt-14">
        <SectionHeading id="local-vs-remote">Local vs remote migrations</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Local D1 state lives under{" "}
          <code className="font-mono text-xs">.sextant.local/worker-state</code>.{" "}
          <code className="font-mono text-xs">pnpm db:migrate:remote</code> applies migrations to
          your hosted database. Always call <code className="font-mono text-xs">getStore()</code>{" "}
          inside request handlers rather than at module scope so Worker bindings resolve per
          request.
        </p>
      </section>
    </div>
  );
}
