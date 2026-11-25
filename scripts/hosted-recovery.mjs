import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, appendFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { checkout, local, saas, revision, run, writeJson } from "./local-paths.mjs";
import { pnpmCommand } from "./pnpm-command.mjs";
import { rateLimitBindings } from "./rate-limit-config.mjs";
import { encryptBundle, decryptBundle, checksum } from "./recovery-bundle.mjs";

// This opt-in drill has no existing-resource or restore-target argument.
// Every remote mutation targets names generated in this process and registered below.
assert.equal(process.argv.length, 2, "No existing-resource arguments are accepted");
if (!/^[a-f0-9]{64}$/.test(process.env.OPS_BACKUP_KEY ?? ""))
  throw new Error("A private 256-bit backup key is required");
if (!/^[a-z0-9-]+$/.test(process.env.OPS_WORKERS_SUBDOMAIN ?? ""))
  throw new Error("A Workers subdomain is required");
const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: checkout, encoding: "utf8" })
  .split("\n")
  .filter((line) => line && !line.endsWith(" apps/saas/src/data/commits.json"));
assert.equal(dirty.length, 0, "Commit an identifiable source revision before hosted acceptance");
const id = randomBytes(5).toString("hex");
const directory = resolve(local, "hosted-recovery", `${Date.now()}-${id}`);
mkdirSync(directory, { recursive: true, mode: 0o700 });
const scratch = resolve(directory, "plaintext");
mkdirSync(scratch, { mode: 0o700 });
const resources = [];
const report = {
  revision: revision(),
  database: "d1",
  startedAt: new Date().toISOString(),
  passed: false,
  phase: "configuration",
  cleanup: [],
  checks: [],
  workload: null,
};
const log = resolve(directory, "private-command.log");
const record = () => writeJson(resolve(directory, "resources.json"), resources);
const phase = (value) => {
  report.phase = value;
  console.log(JSON.stringify({ phase: value }));
};
function command(args, options = {}) {
  try {
    const cmd = pnpmCommand(["--filter", "@sextant/saas", "exec", "wrangler", ...args]);
    const output = execFileSync(cmd.executable, cmd.args, {
      cwd: checkout,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
      ...options,
    });
    // Queries can contain authentication rows. Keep only command diagnostics.
    if (!args.includes("--command")) appendFileSync(log, output ?? "", { mode: 0o600 });
    return output;
  } catch (error) {
    appendFileSync(log, `${error.stdout ?? ""}\n${error.stderr ?? ""}\n`, { mode: 0o600 });
    throw new Error(`Cloudflare command failed during ${report.phase}`);
  }
}
function query(resource, sql) {
  const output = command([
    "d1",
    "execute",
    "DB",
    "--remote",
    "--config",
    resource.config,
    "--command",
    sql,
    "--json",
  ]);
  return JSON.parse(output.slice(output.indexOf("["))).at(-1).results;
}
async function provision(label) {
  const name = `sextant-drill-${id}-${label}`;
  const resource = {
    name,
    config: resolve(directory, `${label}.json`),
    database: false,
    bucket: false,
    namespace: false,
    worker: false,
  };
  resources.push(resource);
  record();
  writeJson(resource.config, { name, compatibility_date: "2025-09-02" });
  const db = command(["d1", "create", name, "--config", resource.config, "--no-update-config"]);
  resource.databaseId = db.match(/"database_id"\s*:\s*"([a-f0-9-]{36})"/)?.[1];
  assert(resource.databaseId);
  resource.database = true;
  record();
  command(["r2", "bucket", "create", name, "--config", resource.config, "--no-update-config"]);
  resource.bucket = true;
  record();
  const kv = command([
    "kv",
    "namespace",
    "create",
    name,
    "--config",
    resource.config,
    "--no-update-config",
  ]);
  resource.namespaceId = kv.match(/"id"\s*:\s*"([a-f0-9]{32})"/)?.[1];
  assert(resource.namespaceId);
  resource.namespace = true;
  record();
  resource.origin = `https://${name}.${process.env.OPS_WORKERS_SUBDOMAIN}.workers.dev`;
  const config = {
    name,
    main: resolve(saas, "src/server-entry.ts"),
    compatibility_date: "2025-09-02",
    compatibility_flags: ["nodejs_compat"],
    workers_dev: true,
    d1_databases: [
      {
        binding: "DB",
        database_name: name,
        database_id: resource.databaseId,
        migrations_dir: resolve(saas, "drizzle"),
      },
    ],
    r2_buckets: [{ binding: "BUCKET", bucket_name: name }],
    kv_namespaces: [{ binding: "KV", id: resource.namespaceId }],
    ratelimits: rateLimitBindings(name),
    observability: { enabled: false },
    vars: {
      APP_ENV: "staging",
      APP_REVISION: revision(),
      DATABASE_PROVIDER: "d1",
      PUBLIC_SITE_URL: resource.origin,
      NO_INDEX: "true",
      EMAIL_PROVIDER: "test",
      REQUIRE_EMAIL_VERIFICATION: "false",
      FILE_QUOTA_BYTES: "1048576",
      FILE_QUOTA_COUNT: "5",
    },
  };
  writeJson(resource.config, config);
  return resource;
}
const authSecret = randomBytes(32).toString("hex"),
  opsToken = randomBytes(32).toString("hex");
function deployWithSecrets(config, secrets) {
  const path = resolve(directory, "deployment-secrets.json");
  writeJson(path, secrets);
  try {
    // Code and its credentials become one version; no intermediate unsigned app.
    command(["deploy", "--config", config, "--secrets-file", path]);
  } finally {
    rmSync(path, { force: true });
  }
}
async function deploy(resource) {
  phase(`build-${resource.name.endsWith("-source") ? "source" : "restored"}`);
  run(["build:saas"], {
    env: { ...process.env, SEXTANT_WRANGLER_CONFIG: resource.config },
    stdio: ["ignore", "pipe", "pipe"],
  });
  deployWithSecrets(resolve(saas, "dist/server/wrangler.json"), {
    BETTER_AUTH_SECRET: authSecret,
    OPS_TOKEN: opsToken,
  });
  resource.worker = true;
  record();
  phase(`health-${resource.name.endsWith("-source") ? "source" : "restored"}`);
  for (let attempt = 1; attempt <= 6; attempt++) {
    let health;
    try {
      const response = await fetch(`${resource.origin}/api/health`, {
        signal: AbortSignal.timeout(15000),
      });
      const body = await response.json().catch(() => null);
      const ready = await fetch(`${resource.origin}/api/ready`, {
        headers: { Authorization: `Bearer ${opsToken}` },
        signal: AbortSignal.timeout(15000),
      });
      health = {
        attempt,
        status: response.status,
        revisionMatches: body?.revision === revision(),
        noindex: response.headers.get("x-robots-tag") === "noindex, nofollow",
        dependenciesReady: ready.ok && (await ready.json()).ready === true,
      };
    } catch {
      health = { attempt, status: 0, revisionMatches: false, noindex: false };
    }
    // Fixed labels/booleans only: never retain remote response bodies or headers.
    report.health = health;
    console.log(JSON.stringify({ phase: report.phase, ...health }));
    if (
      health.status === 200 &&
      health.revisionMatches &&
      health.noindex &&
      health.dependenciesReady
    )
      return;
    if (attempt < 6) await delay(3000);
  }
  throw new Error("Deployment health did not become ready within the bounded wait");
}
const metrics = [];
async function request(
  resource,
  path,
  account,
  { method = "GET", body, key, expected = 200 } = {},
) {
  const start = performance.now();
  let status = 0;
  try {
    const response = await fetch(resource.origin + path, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        Origin: resource.origin,
        ...(account ? { Cookie: account.cookie } : {}),
        ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    });
    status = response.status;
    report.lastRequest = {
      method,
      status,
      expected,
      path: path.replace(/[a-f0-9-]{36}/g, ":id"),
      appResponse: response.headers.has("x-request-id"),
      jsonResponse: response.headers.get("content-type")?.includes("application/json") ?? false,
      noindex: response.headers.get("x-robots-tag") === "noindex, nofollow",
    };
    assert.equal(status, expected);
    return response;
  } finally {
    metrics.push({ elapsedMs: Math.round(performance.now() - start), status, expected });
  }
}
async function login(resource, account, signup = false) {
  const response = await request(
    resource,
    `/api/auth/${signup ? "sign-up" : "sign-in"}/email`,
    null,
    {
      method: "POST",
      body: { name: "Hosted recovery fixture", email: account.email, password: account.password },
    },
  );
  const body = await response.json();
  account.userId = body.user.id;
  account.cookie = response.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
  assert(account.cookie);
}
const snapshot = `SELECT (SELECT count(*) FROM "user") AS users,(SELECT count(*) FROM account) AS accounts,(SELECT count(*) FROM user_file) AS files,(SELECT count(*) FROM credit_ledger) AS ledger,(SELECT count(*) FROM usage_event) AS usage,(SELECT sum(credits) FROM entitlement) AS credits,(SELECT sum(credit_debt) FROM entitlement) AS debt`;
try {
  phase("provision-source");
  const source = await provision("source");
  command(["d1", "migrations", "apply", "DB", "--remote", "--config", source.config]);
  await deploy(source);
  const accounts = Array.from({ length: 2 }, () => ({
    email: `restore-${randomUUID()}@example.test`,
    password: randomBytes(24).toString("hex"),
    replayKey: randomUUID(),
    bytes: randomBytes(512),
  }));
  phase("hosted-fixtures");
  for (const account of accounts) {
    await login(source, account, true);
    const form = new FormData();
    form.set("file", new Blob([account.bytes]), "fixture.bin");
    account.file = await (
      await request(source, "/api/files/upload", account, {
        method: "POST",
        body: form,
        expected: 201,
      })
    ).json();
  }
  phase("bounded-concurrent-workload");
  const metricStart = metrics.length;
  const operations = accounts.flatMap((account) =>
    [account.replayKey, account.replayKey, account.replayKey, randomUUID()].map(
      (key) => () => request(source, "/api/credits/consume", account, { method: "POST", key }),
    ),
  );
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < operations.length) await operations[next++]();
    }),
  );
  for (let i = 0; i < accounts.length; i++) {
    const account = accounts[i],
      other = accounts[1 - i];
    assert.equal((await (await request(source, "/api/entitlement", account)).json()).credits, 8);
    await request(source, `/api/files/${account.file.id}/download`, other, { expected: 404 });
    await request(source, `/api/files/${account.file.id}/download`, null, { expected: 401 });
  }
  const load = metrics.slice(metricStart),
    latency = load.map((m) => m.elapsedMs).sort((a, b) => a - b);
  report.workload = {
    accounts: 2,
    concurrentWrites: 4,
    writes: 8,
    totalRequests: load.length,
    failures: load.filter((m) => m.status !== m.expected).length,
    expectedDenials: load.filter((m) => m.expected >= 400).length,
    p50Ms: latency[Math.ceil(latency.length * 0.5) - 1],
    p95Ms: latency[Math.ceil(latency.length * 0.95) - 1],
    maxMs: latency.at(-1),
  };
  // There is no Cron or queue consumer on these disposable Workers. Stop all
  // fixture requests while exporting; exclude private auth outbox objects.
  phase("encrypted-export");
  const before = query(source, snapshot);
  const tables = query(
    source,
    "SELECT sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND sql IS NOT NULL ORDER BY name",
  );
  const post = query(
    source,
    "SELECT sql FROM sqlite_master WHERE type IN ('index','trigger','view') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND sql IS NOT NULL ORDER BY type,name",
  );
  const dataPath = resolve(scratch, "data.sql");
  command([
    "d1",
    "export",
    "DB",
    "--remote",
    "--no-schema",
    "--output",
    dataPath,
    "--config",
    source.config,
  ]);
  const rows = query(
    source,
    "SELECT key,content_type,size_bytes FROM user_file WHERE status='ready' ORDER BY id",
  );
  assert.equal(rows.length, 2);
  const objects = rows.map((row, index) => {
    const path = resolve(scratch, `object-${index}`);
    command([
      "r2",
      "object",
      "get",
      `${source.name}/${row.key}`,
      "--remote",
      "--file",
      path,
      "--config",
      source.config,
    ]);
    const bytes = readFileSync(path);
    assert.equal(bytes.length, row.size_bytes);
    return {
      key: row.key,
      contentType: row.content_type,
      sizeBytes: bytes.length,
      sha256: checksum(bytes),
      bytes: bytes.toString("base64"),
    };
  });
  const bundle = {
    version: 1,
    revision: revision(),
    snapshot: before,
    tables: tables.map((row) => row.sql + ";").join("\n"),
    data: readFileSync(dataPath, "utf8"),
    post: post.map((row) => row.sql + ";").join("\n"),
    objects,
  };
  const key = Buffer.from(process.env.OPS_BACKUP_KEY, "hex"),
    encrypted = encryptBundle(bundle, key);
  const archive = resolve(directory, "database-and-objects.enc");
  writeFileSync(archive, encrypted, { mode: 0o600 });
  rmSync(scratch, { recursive: true });
  mkdirSync(scratch, { mode: 0o700 });
  const restored = decryptBundle(readFileSync(archive), key);
  assert.deepEqual(restored, bundle);
  report.archive = {
    bytes: encrypted.length,
    sha256: checksum(encrypted),
    objects: objects.length,
    encrypted: true,
  };
  const restoreStarted = performance.now();
  phase("provision-new-restore");
  const target = await provision("restored");
  assert.notEqual(source.databaseId, target.databaseId);
  phase("restore-database-and-objects");
  for (const [label, sql] of [
    ["tables", restored.tables],
    ["data", "PRAGMA defer_foreign_keys=ON;\n" + restored.data],
    ["post", restored.post],
  ]) {
    phase(`restore-${label}`);
    const path = resolve(scratch, `${label}.sql`);
    writeFileSync(path, sql, { mode: 0o600 });
    command(["d1", "execute", "DB", "--remote", "--file", path, "--config", target.config]);
  }
  assert.deepEqual(query(target, "PRAGMA foreign_key_check"), []);
  assert.deepEqual(query(target, snapshot), before);
  for (const [index, object] of restored.objects.entries()) {
    const bytes = Buffer.from(object.bytes, "base64");
    assert.equal(checksum(bytes), object.sha256);
    const path = resolve(scratch, `restore-object-${index}`);
    writeFileSync(path, bytes, { mode: 0o600 });
    command([
      "r2",
      "object",
      "put",
      `${target.name}/${object.key}`,
      "--remote",
      "--file",
      path,
      "--content-type",
      object.contentType,
      "--config",
      target.config,
    ]);
  }
  await deploy(target);
  phase("post-restore-http-acceptance");
  for (const account of accounts) {
    await login(target, account);
    assert.equal((await (await request(target, "/api/entitlement", account)).json()).credits, 8);
    const download = Buffer.from(
      await (
        await request(target, `/api/files/${account.file.id}/download`, account)
      ).arrayBuffer(),
    );
    assert.equal(checksum(download), checksum(account.bytes));
    await request(target, "/api/credits/consume", account, {
      method: "POST",
      key: account.replayKey,
    });
    assert.equal((await (await request(target, "/api/entitlement", account)).json()).credits, 8);
    await request(target, "/api/credits/consume", account, { method: "POST", key: randomUUID() });
    assert.equal((await (await request(target, "/api/entitlement", account)).json()).credits, 7);
  }
  await request(target, `/api/files/${accounts[0].file.id}/download`, accounts[1], {
    expected: 404,
  });
  const after = query(target, snapshot)[0];
  assert.equal(after.credits, 14);
  assert.equal(after.debt, 0);
  assert.equal(after.ledger, 8);
  assert.equal(after.usage, 6);
  report.recoveryMs = Math.round(performance.now() - restoreStarted);
  report.checks = [
    "new-resources-only",
    "authenticated-encryption",
    "database-counts",
    "foreign-keys",
    "owned-r2-checksums",
    "http-sign-in",
    "cross-user-denial",
    "credit-ledger-consistency",
    "restored-idempotency",
    "restored-trigger-debit",
  ];
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = {
    kind: error instanceof assert.AssertionError ? "assertion" : "operation",
    // Stack locations identify the assertion without copying its private values.
    locations: String(error.stack ?? "")
      .split("\n")
      .filter((line) => /^\s+at .*hosted-recovery\.mjs:\d+:\d+\)?$/.test(line))
      .map((line) => line.trim()),
  };
  console.error(`Hosted drill failed at ${report.phase}; private diagnostics retained.`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
  const acceptancePhase = report.phase;
  phase("cleanup-created-resources");
  // Cleanup contract for this temporary fixture Worker only:
  // POST / with a per-run bearer secret deletes at most 100 objects; no app data API.
  const cleaner = resolve(directory, "cleanup-worker.mjs");
  writeFileSync(
    cleaner,
    `export default { async fetch(request,env) { if(request.method!=="POST" || request.headers.get("authorization")!=="Bearer "+env.CLEANUP_TOKEN) return new Response(null,{status:403}); const page=await env.BUCKET.list({limit:100}); if(page.objects.length) await env.BUCKET.delete(page.objects.map(o=>o.key)); return Response.json({done:!page.truncated}); } };\n`,
    { mode: 0o600 },
  );
  for (const resource of [...resources].reverse()) {
    const outcome = {
      name: resource.name,
      worker: !resource.worker,
      bucket: !resource.bucket,
      database: !resource.database,
      namespace: !resource.namespace,
    };
    try {
      if (resource.bucket) {
        const config = resolve(directory, `${resource.name}-cleanup.json`),
          token = randomBytes(32).toString("hex");
        writeJson(config, {
          name: resource.name,
          main: cleaner,
          compatibility_date: "2025-09-02",
          workers_dev: true,
          observability: { enabled: false },
          r2_buckets: [{ binding: "BUCKET", bucket_name: resource.name }],
        });
        deployWithSecrets(config, { CLEANUP_TOKEN: token });
        resource.worker = true;
        record();
        for (let attempt = 0; attempt < 3; attempt++) {
          const response = await fetch(
            `https://${resource.name}.${process.env.OPS_WORKERS_SUBDOMAIN}.workers.dev/`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
              signal: AbortSignal.timeout(15000),
            },
          );
          assert.equal(response.status, 200);
          if ((await response.json()).done) break;
          assert(attempt < 2);
        }
        command(["r2", "bucket", "delete", resource.name, "--config", config]);
        outcome.bucket = true;
      }
    } catch {
      /* Retain the resource registry for explicit cleanup after failure. */
    }
    for (const [kind, args] of [
      ["worker", ["delete", resource.name, "--config", resource.config]],
      [
        "database",
        ["d1", "delete", resource.name, "--skip-confirmation", "--config", resource.config],
      ],
      [
        "namespace",
        [
          "kv",
          "namespace",
          "delete",
          "--namespace-id",
          resource.namespaceId,
          "--config",
          resource.config,
        ],
      ],
    ]) {
      if (!resource[kind]) continue;
      try {
        command(args);
        outcome[kind] = true;
      } catch {
        /* Report cleanup separately. */
      }
    }
    report.cleanup.push(outcome);
  }
  report.passed &&= report.cleanup.every(({ name: _name, ...states }) =>
    Object.values(states).every(Boolean),
  );
  report.phase = acceptancePhase;
  report.completedAt = new Date().toISOString();
  writeJson(resolve(directory, "result.json"), report);
  console.log(JSON.stringify({ ...report, evidence: directory }, null, 2));
  if (!report.passed) process.exitCode = 1;
}
