import { createRequire } from "node:module";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { startTestPostgres } from "../../scripts/postgres-test.mjs";
import { migratePostgres } from "../../apps/saas/scripts/postgres.mjs";

test.skipIf(process.env.SEXTANT_TEST_DATABASE !== "postgres")(
  "PostgreSQL upgrade retains opening balances, reapplication is safe and public roles cannot read application tables",
  async () => {
    const instance = await startTestPostgres({ migrate: false });
    const { Pool } = createRequire(resolve("apps/saas/package.json"))("pg");
    const pool = new Pool({ connectionString: instance.url, max: 1 });
    try {
      const migrations = resolve("apps/saas/drizzle-postgres");
      const legacy = resolve(process.env.SEXTANT_TEST_RUN!, "postgres-upgrade");
      mkdirSync(resolve(legacy, "meta"), { recursive: true });
      const journal = JSON.parse(readFileSync(resolve(migrations, "meta/_journal.json"), "utf8"));
      journal.entries = journal.entries.slice(0, 1);
      writeFileSync(resolve(legacy, "meta/_journal.json"), JSON.stringify(journal));
      copyFileSync(
        resolve(migrations, `${journal.entries[0].tag}.sql`),
        resolve(legacy, `${journal.entries[0].tag}.sql`),
      );
      await migratePostgres(instance.url, legacy);
      await pool.query(
        `INSERT INTO "user" (id,name,email) VALUES ('legacy','Legacy','legacy@example.test'); INSERT INTO entitlement (user_id,credits,plan,status) VALUES ('legacy',37,'pro','active')`,
      );
      await migratePostgres(instance.url);
      await migratePostgres(instance.url);
      expect(
        (
          await pool.query(
            "SELECT credits,credit_debt,plan,status FROM entitlement WHERE user_id='legacy'",
          )
        ).rows,
      ).toEqual([{ credits: "37", credit_debt: "0", plan: "pro", status: "active" }]);
      expect(
        (
          await pool.query(
            "SELECT amount,kind,balance_after FROM credit_ledger WHERE user_id='legacy'",
          )
        ).rows,
      ).toEqual([{ amount: "37", kind: "opening", balance_after: "37" }]);
      await pool.query(
        "BEGIN; CREATE ROLE sextant_test_anon; GRANT SELECT ON ALL TABLES IN SCHEMA public TO sextant_test_anon; SET LOCAL ROLE sextant_test_anon",
      );
      expect((await pool.query('SELECT * FROM "user"')).rows).toHaveLength(0);
      expect((await pool.query("SELECT * FROM entitlement")).rows).toHaveLength(0);
      await pool.query("ROLLBACK");
    } finally {
      await pool.end();
      await instance.close();
    }
  },
  60_000,
);
