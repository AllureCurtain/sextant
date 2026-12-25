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
    let closing = false;
    pool.on("error", (error: { code?: string }) => {
      if (closing || error?.code === "57P01") return;
      console.error("PostgreSQL pool error:", error?.code ?? "unknown");
    });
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
      const preAliasJournal = JSON.parse(
        readFileSync(resolve(migrations, "meta/_journal.json"), "utf8"),
      );
      preAliasJournal.entries = preAliasJournal.entries.slice(
        0,
        preAliasJournal.entries.findIndex((entry: { tag: string }) =>
          entry.tag.endsWith("checkout-request"),
        ),
      );
      writeFileSync(resolve(legacy, "meta/_journal.json"), JSON.stringify(preAliasJournal));
      for (const entry of preAliasJournal.entries)
        copyFileSync(resolve(migrations, `${entry.tag}.sql`), resolve(legacy, `${entry.tag}.sql`));
      await migratePostgres(instance.url, legacy);
      await pool.query(
        `INSERT INTO "user" (id,name,email) VALUES ('removed','Removed Fixture','removed@example.test');
         INSERT INTO billing_order (id,user_id,request_key,product_code,product_name,amount_cents,currency,mode,credits,stripe_price_id,status,checkout_session_id,checkout_url,created_at,updated_at)
         VALUES ('legacy-order','legacy','legacy-request','pro','Pro',1900,'usd','subscription',1000,'price_legacy','pending','cs_legacy','https://checkout.example.test/legacy',1,1),
                ('orphan-order','removed','orphan-request','pro','Pro',1900,'usd','subscription',1000,'price_legacy','paid','cs_orphan',NULL,1,1); DELETE FROM "user" WHERE id='removed'`,
      );
      await migratePostgres(instance.url);
      await migratePostgres(instance.url);
      expect(
        (await pool.query("SELECT plan_id,interval FROM billing_order WHERE id='legacy-order'"))
          .rows,
      ).toEqual([{ plan_id: "pro", interval: "month" }]);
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
      expect(
        (await pool.query("SELECT user_id,request_key,order_id FROM checkout_request")).rows,
      ).toEqual([{ user_id: "legacy", request_key: "legacy-request", order_id: "legacy-order" }]);
      expect(
        (
          await pool.query(
            "SELECT checkout_expires_at,checkout_session_id,checkout_url FROM billing_order WHERE id='legacy-order'",
          )
        ).rows,
      ).toEqual([
        {
          checkout_expires_at: null,
          checkout_session_id: "cs_legacy",
          checkout_url: "https://checkout.example.test/legacy",
        },
      ]);
      await pool.query(
        "BEGIN; CREATE ROLE sextant_test_anon; GRANT SELECT ON ALL TABLES IN SCHEMA public TO sextant_test_anon; SET LOCAL ROLE sextant_test_anon",
      );
      expect((await pool.query('SELECT * FROM "user"')).rows).toHaveLength(0);
      expect((await pool.query("SELECT * FROM entitlement")).rows).toHaveLength(0);
      expect((await pool.query("SELECT * FROM checkout_request")).rows).toHaveLength(0);
      expect((await pool.query("SELECT * FROM admin_idempotency")).rows).toHaveLength(0);
      expect((await pool.query("SELECT * FROM admin_approval")).rows).toHaveLength(0);
      expect((await pool.query("SELECT * FROM app_setting")).rows).toHaveLength(0);
      expect((await pool.query("SELECT * FROM admin_api_key")).rows).toHaveLength(0);
      expect((await pool.query("SELECT * FROM admin_audit_log")).rows).toHaveLength(0);
      await pool.query("ROLLBACK");
      await pool.query(`DELETE FROM "user" WHERE id='legacy'`);
      expect((await pool.query("SELECT * FROM checkout_request")).rows).toHaveLength(0);
      expect(
        (await pool.query("SELECT user_id FROM billing_order WHERE id='legacy-order'")).rows,
      ).toEqual([{ user_id: null }]);
    } finally {
      closing = true;
      await pool.end();
      await instance.close();
    }
  },
  60_000,
);
