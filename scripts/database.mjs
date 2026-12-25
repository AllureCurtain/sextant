import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import {
  databaseBinding,
  databaseProvider,
  hyperdriveId,
  postgresUrl,
  validateHyperdrive,
} from "./database-config.mjs";
import { checkout, saas, state, wrangler } from "./local-paths.mjs";
import { migratePostgres } from "../apps/saas/scripts/postgres.mjs";

const { parse } = createRequire(resolve(checkout, "packages/deploy-cli/package.json"))(
  "jsonc-parser",
);
const { Pool } = createRequire(resolve(saas, "package.json"))("pg");

export async function preflightPostgres(id, url, accountId = process.env.CLOUDFLARE_ACCOUNT_ID) {
  hyperdriveId(id);
  postgresUrl(url);
  if (accountId && !/^[0-9a-f]{32}$/i.test(accountId))
    throw new Error("Invalid Cloudflare account id");
  // Do not inherit a template or another deployment's account before setup writes its config.
  const directory = mkdtempSync(resolve(tmpdir(), "sextant-preflight-"));
  const configPath = resolve(directory, "wrangler.json");
  let output;
  try {
    writeFileSync(
      configPath,
      JSON.stringify({ account_id: accountId, compatibility_date: "2025-09-02" }),
      { mode: 0o600 },
    );
    output = wrangler(["hyperdrive", "get", id, "--config", configPath], {
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    throw new Error("Could not read Hyperdrive configuration (provider values omitted)");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  validateHyperdrive(output, id, url);
  const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 10_000 });
  let closing = false;
  pool.on?.("error", (error) => {
    if (closing || error?.code === "57P01") return;
    console.error("PostgreSQL pool error:", error?.code ?? "unknown");
  });
  try {
    await pool.query("SELECT 1");
  } catch {
    throw new Error("PostgreSQL connection preflight failed (connection details omitted)");
  } finally {
    closing = true;
    await pool.end();
  }
}

export async function migrateDatabase({ configPath, local = false }) {
  const errors = [];
  const config = parse(readFileSync(configPath, "utf8"), errors, { allowTrailingComma: true });
  if (errors.length || !config || typeof config !== "object")
    throw new Error("Invalid database configuration");
  if (local) {
    const varsPath = resolve(dirname(configPath), ".dev.vars");
    const vars = existsSync(varsPath) ? parseEnv(readFileSync(varsPath, "utf8")) : {};
    const provider = databaseProvider(
      process.env.DATABASE_PROVIDER ?? vars.DATABASE_PROVIDER ?? config.vars?.DATABASE_PROVIDER,
    );
    if (provider === "postgres") {
      const runtime =
        process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE ||
        process.env.DATABASE_URL ||
        vars.DATABASE_URL;
      const url = process.env.DATABASE_MIGRATION_URL || runtime;
      const migration = postgresUrl(url, { local: true });
      if (runtime) {
        const target = postgresUrl(runtime, { local: true });
        if (
          target.hostname !== migration.hostname ||
          (target.port || "5432") !== (migration.port || "5432") ||
          target.pathname !== migration.pathname
        )
          throw new Error("Local runtime and migration connections must target the same database");
      }
      await migratePostgres(url);
    } else {
      databaseBinding({ ...config, vars: { ...config.vars, DATABASE_PROVIDER: provider } });
      wrangler([
        "d1",
        "migrations",
        "apply",
        "DB",
        "--local",
        "--persist-to",
        state,
        "--config",
        configPath,
      ]);
    }
  } else {
    const { provider, binding } = databaseBinding(config);
    if (process.env.DATABASE_PROVIDER && process.env.DATABASE_PROVIDER !== provider)
      throw new Error("DATABASE_PROVIDER disagrees with the deployment configuration");
    if (provider === "postgres") {
      const url = process.env.DATABASE_MIGRATION_URL;
      await preflightPostgres(binding.id, url, config.account_id);
      await migratePostgres(url);
    } else {
      wrangler(["d1", "migrations", "apply", "DB", "--remote", "--config", configPath]);
    }
  }
  console.log(`Database migrations applied (${local ? "local" : "remote"})`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        config: { type: "string" },
        local: { type: "boolean" },
        "hyperdrive-id": { type: "string" },
      },
    });
    if (positionals[0] === "check") {
      await preflightPostgres(values["hyperdrive-id"], process.env.DATABASE_MIGRATION_URL);
      console.log("PostgreSQL deployment preflight passed");
    } else if (positionals[0] === "migrate") {
      await migrateDatabase({
        configPath: resolve(
          values.config ?? process.env.SEXTANT_WRANGLER_CONFIG ?? resolve(saas, "wrangler.jsonc"),
        ),
        local: values.local,
      });
    } else throw new Error("Use database.mjs check or migrate");
  } catch {
    console.error(
      "Database operation failed. Check provider, bindings, matching connection targets, TLS and migration permissions; details omitted.",
    );
    process.exitCode = 1;
  }
}
