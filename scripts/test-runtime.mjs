import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { checkout, local, revision, run, saas, wrangler, writeJson } from "./local-paths.mjs";

const mode = process.argv[2] ?? "integration";
const runDirectory = resolve(
  local,
  "test-runs",
  `${Date.now()}-${mode}-${randomBytes(3).toString("hex")}`,
);
mkdirSync(runDirectory, { recursive: true });
const config = resolve(runDirectory, "wrangler.json");
const state = resolve(runDirectory, "state");
writeJson(config, {
  name: "sextant-test",
  main: resolve(saas, "src/server-entry.ts"),
  compatibility_date: "2025-09-02",
  compatibility_flags: ["nodejs_compat"],
  d1_databases: [
    {
      binding: "DB",
      database_name: "sextant-test",
      database_id: "00000000-0000-4000-8000-000000000001",
      migrations_dir: resolve(saas, "drizzle"),
    },
  ],
  r2_buckets: [{ binding: "BUCKET", bucket_name: "sextant-test-files" }],
  kv_namespaces: [{ binding: "KV", id: "00000000000000000000000000000001" }],
  vars: {
    APP_ENV: "test",
    APP_REVISION: revision(),
    NO_INDEX: "true",
    PUBLIC_SITE_URL: "http://localhost:3100",
    EMAIL_PROVIDER: "test",
  },
});
writeFileSync(
  resolve(runDirectory, ".dev.vars"),
  'BETTER_AUTH_SECRET="test-only-signing-secret-never-for-deployment-123456"\n',
  { mode: 0o600 },
);
const env = {
  ...process.env,
  SEXTANT_WRANGLER_CONFIG: config,
  SEXTANT_STATE_DIR: state,
  SEXTANT_TEST_RUN: runDirectory,
  SAAS_SITE_URL: "http://localhost:3100",
  CONTENT_SITE_URL: "http://localhost:4322",
  PUBLIC_SITE_URL: "http://localhost:4322",
  PUBLIC_SAAS_SITE_URL: "http://localhost:3100",
  PUBLIC_NO_INDEX: "true",
};
const children = [];
function start(args, filename) {
  const log = createWriteStream(resolve(runDirectory, filename), { mode: 0o600 });
  const child = spawn(process.platform === "win32" ? "pnpm.cmd" : "pnpm", args, {
    cwd: checkout,
    env,
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  children.push(child);
  return child;
}
async function ready(url) {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* Server is starting. */
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error(`Server did not become ready; inspect ${runDirectory}`);
}
let passed = false;
try {
  wrangler([
    "d1",
    "migrations",
    "apply",
    "DB",
    "--local",
    "--persist-to",
    state,
    "--config",
    config,
  ]);
  start(
    ["--filter", "@sextant/saas", "exec", "vite", "dev", "--port", "3100", "--strictPort"],
    "worker.log",
  );
  await ready("http://localhost:3100/api/health");
  if (mode === "e2e") {
    // Astro manages its own background process; always stop this test instance.
    run(
      ["--filter", "@sextant/content", "exec", "astro", "dev", "--background", "--port", "4322"],
      { env: { ...env, SEXTANT_WRANGLER_CONFIG: "" } },
    );
    await ready("http://localhost:4322");
  }
  run(
    mode === "e2e"
      ? ["exec", "playwright", "test"]
      : ["exec", "vitest", "run", "--config", "vitest.integration.config.ts"],
    { env },
  );
  passed = true;
} finally {
  if (mode === "e2e") {
    try {
      run(["--filter", "@sextant/content", "exec", "astro", "dev", "stop"], { env });
    } catch {
      /* Keep original failure. */
    }
  }
  for (const child of children) {
    try {
      process.kill(process.platform === "win32" ? child.pid : -child.pid, "SIGTERM");
    } catch {
      /* Already stopped. */
    }
  }
  writeJson(resolve(runDirectory, "result.json"), {
    mode,
    revision: revision(),
    passed,
    completedAt: new Date().toISOString(),
  });
  console.log(`Test evidence: ${runDirectory}`);
}
