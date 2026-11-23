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
    config.d1_databases[0].migrations_dir = migrations;
    writeFileSync(configPath, JSON.stringify(config));
    migrate();
    migrate();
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
  },
  60_000,
);
