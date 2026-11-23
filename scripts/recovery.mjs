import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, readdirSync, writeFileSync, chmodSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { randomBytes, randomUUID } from "node:crypto";
import { local, saas, wrangler, revision, writeJson } from "./local-paths.mjs";

// Deliberately accepts no connection string, existing config or restore destination.
const { values } = parseArgs({ options: { database: { type: "string" } } });
if (!["d1", "postgres"].includes(values.database))
  throw new Error("Choose --database d1 or postgres");
const provider = values.database;
const directory = resolve(
  local,
  "recovery",
  `${Date.now()}-${provider}-${randomBytes(4).toString("hex")}`,
);
mkdirSync(directory, { recursive: true, mode: 0o700 });
const require = createRequire(resolve(saas, "package.json"));
const { hashPassword, verifyPassword } = await import(
  pathToFileURL(require.resolve("better-auth/crypto")).href
);
const password = "Disposable-recovery-fixture-7381!";
const hash = await hashPassword(password);
const now = Date.now();
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const stamp = provider === "postgres" ? "now()" : String(now);
const expires = provider === "postgres" ? "now()+interval '1 day'" : String(now + 86400000);
const seed = `INSERT INTO "user" (id,name,email) VALUES ('recovery','Recovery Fixture','recovery@example.test');
INSERT INTO account (id,account_id,provider_id,user_id,password,updated_at) VALUES ('recovery-account','recovery','credential','recovery',${quote(hash)},${stamp});
INSERT INTO session (id,token,user_id,expires_at,updated_at) VALUES ('recovery-session','disposable-session-fixture','recovery',${expires},${stamp});
INSERT INTO entitlement (user_id,credits) VALUES ('recovery',0);
INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,created_at) VALUES ('recovery-grant','recovery',11,'signup','recovery-grant',${now});
INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,action,created_at) VALUES ('recovery-debit','recovery',-3,'consume','recovery-debit','fixture',${now});
INSERT INTO user_file (id,user_id,name,key,content_type,size_bytes) VALUES ('recovery-file','recovery','fixture.txt','files/v1/recovery/fixture','text/plain',7);`;
const inspect = `SELECT (SELECT COUNT(*) FROM "user") AS users,(SELECT COUNT(*) FROM account) AS accounts,(SELECT COUNT(*) FROM session) AS sessions,(SELECT COUNT(*) FROM credit_ledger) AS ledger,(SELECT COUNT(*) FROM usage_event) AS usage,(SELECT COUNT(*) FROM user_file) AS files,credits,credit_debt FROM entitlement WHERE user_id='recovery'`;
const spend = `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,action,created_at) VALUES ('restored-debit','recovery',-1,'consume','restored-debit','fixture',${now + 1})`;
let container;
let passed = false;
let phase = "initialization";
let checked;
const started = Date.now();
try {
  if (provider === "d1") {
    const source = resolve(directory, "source.json"),
      target = resolve(directory, "restored.json");
    for (const [path, name] of [
      [source, "source"],
      [target, "restored"],
    ])
      writeJson(path, {
        name: `recovery-${name}`,
        compatibility_date: "2025-09-02",
        d1_databases: [
          {
            binding: "DB",
            database_name: `recovery-${name}`,
            database_id: randomUUID(),
            migrations_dir: resolve(saas, "drizzle"),
          },
        ],
      });
    const command = (args, config) =>
      wrangler(["d1", ...args, "--local", "--config", config], {
        stdio: ["ignore", "pipe", "pipe"],
      });
    phase = "source-migrations";
    command(["migrations", "apply", "DB"], source);
    const query = (text, config) => {
      const result = command(["execute", "DB", "--command", text, "--json"], config);
      const parsed = JSON.parse(result.slice(result.indexOf("[")));
      return parsed.at(-1).results;
    };
    phase = "source-fixtures";
    query(seed, source);
    phase = "source-inspection";
    const before = query(inspect, source);
    const dump = resolve(directory, "backup.sql");
    phase = "export";
    command(["export", "DB", "--output", dump], source);
    chmodSync(dump, 0o600);
    // D1 enforces foreign keys while importing. Install all table definitions
    // first, defer row constraints, and install triggers only after data import
    // so restored ledger rows do not apply balance changes a second time.
    const tables = query(
      "SELECT sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND sql IS NOT NULL ORDER BY name",
      source,
    );
    const post = query(
      "SELECT sql FROM sqlite_master WHERE type IN ('index','trigger','view') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND sql IS NOT NULL ORDER BY type,name",
      source,
    );
    const schemaFile = resolve(directory, "tables.sql"),
      dataFile = resolve(directory, "data.sql"),
      postFile = resolve(directory, "post-data.sql");
    writeFileSync(schemaFile, tables.map((row) => row.sql + ";").join("\n"), { mode: 0o600 });
    writeFileSync(postFile, post.map((row) => row.sql + ";").join("\n"), { mode: 0o600 });
    command(["export", "DB", "--no-schema", "--output", dataFile], source);
    chmodSync(dataFile, 0o600);
    writeFileSync(dataFile, "PRAGMA defer_foreign_keys=ON;\n" + readFileSync(dataFile, "utf8"), {
      mode: 0o600,
    });
    phase = "restore";
    command(["execute", "DB", "--file", schemaFile], target);
    command(["execute", "DB", "--file", dataFile], target);
    command(["execute", "DB", "--file", postFile], target);
    if (query("PRAGMA foreign_key_check", target).length)
      throw new Error("Restored foreign keys differ");
    phase = "restore-inspection";
    const after = query(inspect, target);
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error("Restored rows differ");
    const restoredHash = query(
      "SELECT password FROM account WHERE id='recovery-account'",
      target,
    )[0].password;
    if (!(await verifyPassword({ hash: restoredHash, password })))
      throw new Error("Restored credential differs");
    phase = "restored-triggers";
    query(spend, target);
    const final = query(inspect, target)[0];
    if (final.credits !== 7 || final.credit_debt !== 0 || final.ledger !== 3 || final.usage !== 2)
      throw new Error("Restored triggers differ");
    checked = final;
  } else {
    container = `sextant-recovery-${randomBytes(6).toString("hex")}`;
    // No network ports are published. Every command targets this newly created container.
    execFileSync(
      "docker",
      [
        "run",
        "--rm",
        "-d",
        "--name",
        container,
        "-e",
        "POSTGRES_USER=sextant_test",
        "-e",
        `POSTGRES_PASSWORD=${randomBytes(24).toString("hex")}`,
        "postgres:17-alpine",
      ],
      { stdio: "pipe" },
    );
    const docker = (args, input) =>
      execFileSync("docker", ["exec", "-i", container, ...args], {
        input,
        stdio: ["pipe", "pipe", "pipe"],
        maxBuffer: 16 * 1024 * 1024,
      });
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try {
        docker(["pg_isready", "-h", "127.0.0.1", "-U", "sextant_test"]);
        ready = true;
        break;
      } catch {
        await new Promise((done) => setTimeout(done, 100));
      }
    }
    if (!ready) throw new Error("Disposable PostgreSQL unavailable");
    const query = (text, database = "postgres") =>
      docker(
        ["psql", "-X", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-U", "sextant_test", "-d", database],
        text,
      )
        .toString()
        .trim();
    query("CREATE DATABASE recovery_source; CREATE DATABASE recovery_restored;");
    const folder = resolve(saas, "drizzle-postgres");
    for (const name of readdirSync(folder)
      .filter((name) => name.endsWith(".sql"))
      .sort())
      query(readFileSync(resolve(folder, name), "utf8"), "recovery_source");
    query(seed, "recovery_source");
    const before = query(inspect, "recovery_source");
    const dump = docker([
      "pg_dump",
      "-U",
      "sextant_test",
      "-d",
      "recovery_source",
      "--format=custom",
    ]);
    writeFileSync(resolve(directory, "backup.dump"), dump, { mode: 0o600 });
    docker(
      [
        "pg_restore",
        "-U",
        "sextant_test",
        "-d",
        "recovery_restored",
        "--exit-on-error",
        "--no-owner",
        "--no-acl",
      ],
      dump,
    );
    if (query(inspect, "recovery_restored") !== before) throw new Error("Restored rows differ");
    if (
      !(await verifyPassword({
        hash: query(
          "SELECT password FROM account WHERE id='recovery-account'",
          "recovery_restored",
        ),
        password,
      }))
    )
      throw new Error("Restored credential differs");
    query(spend, "recovery_restored");
    const final = query(inspect, "recovery_restored").split("|").map(Number);
    if (final.join(",") !== "1,1,1,3,2,1,7,0") throw new Error("Restored triggers differ");
    if (
      query(
        "SELECT count(*) FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity",
        "recovery_restored",
      ) !== "0"
    )
      throw new Error("Restored RLS missing");
    checked = {
      users: final[0],
      accounts: final[1],
      sessions: final[2],
      ledger: final[3],
      usage: final[4],
      files: final[5],
      credits: final[6],
      credit_debt: final[7],
      rls: true,
    };
  }
  passed = true;
  console.log(
    `${provider} backup/restore drill passed: credential hash, session rows, ledger, file metadata and post-restore debit verified.`,
  );
} catch (error) {
  writeFileSync(
    resolve(directory, "private-error.txt"),
    String(error.stack ?? error) + "\n" + String(error.stderr ?? ""),
    { mode: 0o600 },
  );
  console.error(
    `${provider} recovery drill failed at ${phase}; only disposable destinations were used. Provider details omitted.`,
  );
  process.exitCode = 1;
} finally {
  if (container) {
    try {
      execFileSync("docker", ["stop", container], { stdio: "pipe" });
    } catch {
      console.error("Could not remove disposable recovery container");
      process.exitCode = 1;
    }
  }
  writeJson(resolve(directory, "result.json"), {
    revision: revision(),
    provider,
    passed,
    elapsedMs: Date.now() - started,
    checked,
    limits:
      "Database rows and executable triggers only; no R2 object backup, hosted PITR or HTTP login after restore.",
  });
  console.log(`Sanitized recovery result: ${directory}/result.json`);
}
