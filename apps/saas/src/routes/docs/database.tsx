import { createFileRoute } from "@tanstack/react-router";
import { Code, DocsPageIntro, SectionHeading } from "./index";

export const Route = createFileRoute("/docs/database")({
  component: DocsDatabase,
});

const TABLES: { name: string; purpose: string }[] = [
  { name: "user", purpose: "Better Auth accounts, including admin-plugin role/ban columns" },
  { name: "session", purpose: "Active sessions — the cookie token maps to a row here" },
  { name: "account", purpose: "OAuth + credential accounts linked to a user" },
  { name: "verification", purpose: "Password-reset and email-verification tokens" },
  { name: "entitlement", purpose: "Per-user plan, Stripe ids, status, and credit balance" },
  { name: "stripe_event", purpose: "Webhook dedup — one row per processed Stripe event id" },
  { name: "api_key", purpose: "User API keys; only the SHA-256 hash is stored" },
  { name: "usage_event", purpose: "Audit trail of credit-consuming actions" },
  { name: "user_file", purpose: "Metadata for user-uploaded files in R2" },
  { name: "newsletter_subscriber", purpose: "Newsletter opt-ins in the selected database" },
  { name: "waitlist_entry", purpose: "Waitlist signups with optional source" },
];

function DocsDatabase() {
  return (
    <div className="min-w-0 max-w-2xl">
      <DocsPageIntro
        kicker="Docs"
        title="Database"
        blurb="D1 or PostgreSQL with Drizzle — typed repositories and independent migrations."
      />

      <section className="mt-14">
        <SectionHeading id="database-provider">Choose a database</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          D1 is the default. Set DATABASE_PROVIDER to postgres to use PostgreSQL, targeting
          Supabase. Local development uses a loopback DATABASE_URL; hosted Workers require a
          HYPERDRIVE binding with query caching disabled. Better Auth and R2 remain in use. Changing
          this setting does not migrate data.
        </p>
        <div className="mt-4">
          <Code>{`pnpm --filter @sextant/saas db:generate:postgres
pnpm db:migrate:postgres   # uses DATABASE_MIGRATION_URL
pnpm test:postgres        # disposable local database`}</Code>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          PostgreSQL definitions live in src/db/postgres-schema.ts and migrations in
          drizzle-postgres. The following D1 commands retain their SQLite history. Hosted Supabase
          acceptance is separate from local PostgreSQL tests.
        </p>
      </section>
      <section className="mt-14">
        <SectionHeading id="schema-overview">Schema overview</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          The schema lives in{" "}
          <code className="rounded bg-panel-2 px-1.5 py-0.5 text-xs font-mono text-ink-1">
            src/db/schema.ts
          </code>
          . The first four tables are Better Auth core tables. The table below is a selected
          overview; current schemas also include orders, payments, credit ledgers, generation tasks,
          jobs, deletion state and payment alerts.
        </p>
        <div className="mt-5 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-panel-2">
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
        <SectionHeading id="adding-a-table">Adding a table</SectionHeading>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-2">
          <li>
            Define it in <code className="font-mono text-xs">src/db/schema.ts</code> with{" "}
            <code className="font-mono text-xs">sqliteTable</code>. Money and credit amounts are
            always <code className="font-mono text-xs">integer</code> minor units, never floats.
          </li>
          <li>
            Generate a migration from inside <code className="font-mono text-xs">apps/saas</code>:
          </li>
        </ol>
        <div className="mt-4">
          <Code>{`cd apps/saas
pnpm db:generate        # drizzle-kit generate → drizzle/ folder`}</Code>
        </div>
        <ol
          className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-2"
          start={3}
        >
          <li>Review the generated SQL in the new migration file, then apply it:</li>
        </ol>
        <div className="mt-4">
          <Code>{`cd ../..               # return from apps/saas to the repository root
pnpm db:migrate:local
pnpm db:migrate:remote  # run from the repository root; selected remote database`}</Code>
        </div>
      </section>

      <section className="mt-14">
        <SectionHeading id="local-vs-remote">Local vs remote migrations</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          <code className="font-mono text-xs">--local</code> applies migrations to the SQLite file
          wrangler serves during <code className="font-mono text-xs">pnpm dev:saas</code>. Local
          state normally lives under .sextant.local/worker-state; test runs use their own isolated
          directories. Deleting state erases its data.
          <code className="font-mono text-xs">--remote</code> applies them to the real D1 database
          selected by the project configuration. Review the target before running the migration
          command; automated invocations may not pause for confirmation.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          The binding is <code className="font-mono text-xs">DB</code> in both cases. Application
          queries go through the typed store from{" "}
          <code className="font-mono text-xs">src/server/data/index.ts</code> — call{" "}
          <code className="font-mono text-xs">getStore()</code> inside handlers, never at module
          scope, so bindings resolve per request. Implement schema queries inside the database
          adapter; credit and payment operations must retain their atomic boundaries.
        </p>
      </section>
    </div>
  );
}
