import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, copyFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { sql } from "./helpers";

test.skipIf(process.env.SEXTANT_TEST_DATABASE === "postgres")(
  "existing D1 balances migrate into opening ledger without a second signup grant; reapplying is safe",
  async () => {
    const directory = resolve(process.env.SEXTANT_TEST_RUN!, "migration-upgrade");
    const legacy = resolve(directory, "legacy");
    mkdirSync(legacy, { recursive: true });
    const migrations = resolve("apps/saas/drizzle");
    for (const name of readdirSync(migrations).filter((name) => /^000[0-4]_.*\.sql$/.test(name)))
      copyFileSync(resolve(migrations, name), resolve(legacy, name));
    const config = JSON.parse(
      readFileSync(resolve(process.env.SEXTANT_TEST_RUN!, "wrangler.json"), "utf8"),
    );
    config.d1_databases[0].migrations_dir = legacy;
    const configPath = resolve(directory, "wrangler.json");
    writeFileSync(configPath, JSON.stringify(config));
    const migrate = () =>
      execFileSync(
        process.platform === "win32" ? "pnpm.cmd" : "pnpm",
        [
          "--filter",
          "@sextant/saas",
          "exec",
          "wrangler",
          "d1",
          "migrations",
          "apply",
          "DB",
          "--local",
          "--persist-to",
          resolve(directory, "state"),
          "--config",
          configPath,
        ],
        { stdio: "pipe" },
      );
    migrate();
    await sql(
      "INSERT INTO user (id,name,email) VALUES ('legacy','Legacy Fixture','legacy@example.test'); INSERT INTO entitlement (user_id,credits,plan,status) VALUES ('legacy',37,'pro','active')",
      directory,
      configPath,
    );
    // Upgrade to the last pre-alias schema, then preserve real historical orders.
    for (const name of readdirSync(migrations).filter(
      (name) => name.endsWith(".sql") && name < "0011_",
    ))
      copyFileSync(resolve(migrations, name), resolve(legacy, name));
    migrate();
    await sql(
      `INSERT INTO "user" (id,name,email) VALUES ('removed','Removed Fixture','removed@example.test');
         INSERT INTO billing_order (id,user_id,request_key,product_code,product_name,amount_cents,currency,mode,credits,stripe_price_id,status,checkout_session_id,checkout_url,created_at,updated_at)
       VALUES ('legacy-order','legacy','legacy-request','pro','Pro',1900,'usd','subscription',1000,'price_legacy','pending','cs_legacy','https://checkout.example.test/legacy',1,1),
              ('orphan-order','removed','orphan-request','pro','Pro',1900,'usd','subscription',1000,'price_legacy','paid','cs_orphan',NULL,1,1); DELETE FROM "user" WHERE id='removed'`,
      directory,
      configPath,
    );
    config.d1_databases[0].migrations_dir = migrations;
    writeFileSync(configPath, JSON.stringify(config));
    migrate();
    migrate();
    expect(
      await sql(
        "SELECT plan_id,interval FROM billing_order WHERE id='legacy-order'",
        directory,
        configPath,
      ),
    ).toEqual([{ plan_id: "pro", interval: "month" }]);
    expect(
      await sql(
        "SELECT credits,credit_debt,plan,status FROM entitlement WHERE user_id='legacy'",
        directory,
        configPath,
      ),
    ).toEqual([{ credits: 37, credit_debt: 0, plan: "pro", status: "active" }]);
    expect(
      await sql(
        "SELECT amount,kind,balance_after FROM credit_ledger WHERE user_id='legacy'",
        directory,
        configPath,
      ),
    ).toEqual([{ amount: 37, kind: "opening", balance_after: 37 }]);
    expect(
      await sql("SELECT user_id,request_key,order_id FROM checkout_request", directory, configPath),
    ).toEqual([{ user_id: "legacy", request_key: "legacy-request", order_id: "legacy-order" }]);
    expect(
      await sql(
        "SELECT checkout_expires_at,checkout_session_id,checkout_url FROM billing_order WHERE id='legacy-order'",
        directory,
        configPath,
      ),
    ).toEqual([
      {
        checkout_expires_at: null,
        checkout_session_id: "cs_legacy",
        checkout_url: "https://checkout.example.test/legacy",
      },
    ]);
    await sql("DELETE FROM user WHERE id='legacy'", directory, configPath);
    expect(await sql("SELECT * FROM checkout_request", directory, configPath)).toHaveLength(0);
    expect(
      await sql("SELECT user_id FROM billing_order WHERE id='legacy-order'", directory, configPath),
    ).toEqual([{ user_id: null }]);
  },
  60_000,
);
