import { jobsConfig } from "./jobs-config.mjs";
import { ensureJobQueues } from "./jobs-setup.mjs";

import { rateLimitBindings } from "./rate-limit-config.mjs";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { stagingDatabase } from "./database-config.mjs";
import { preflightPostgres } from "./database.mjs";
import { checkStagingEmail, stagingEmailProfile } from "./staging-email.mjs";
import { listWorkerSecrets } from "./worker-secrets.mjs";
import {
  checkout,
  local,
  revision,
  rootEnv,
  run,
  saas,
  wrangler,
  writeJson,
} from "./local-paths.mjs";

const env = { ...rootEnv(), ...process.env };
const database = stagingDatabase(env);
const directory = resolve(local, database.directory);
const manifestPath = resolve(directory, "resources.json");
const saasConfig = resolve(directory, "saas.json");
const contentConfig = resolve(directory, "content.json");
const command = process.argv[2] ?? "check";
const prefix = database.prefix;
if (
  !["setup", "migrate", "secrets", "deploy", "check", "email-check", "google-check"].includes(
    command,
  )
)
  throw new Error("Unknown staging command");

function jsonCommand(args) {
  const text = wrangler(args, { stdio: ["ignore", "pipe", "inherit"] });
  const begin = text.search(/^(?:\[|\{)/m);
  if (begin < 0) throw new Error("Expected Wrangler JSON output");
  return JSON.parse(text.slice(begin));
}

const emailAcceptance = process.argv.includes("--email") || command === "email-check";
const googleAcceptance = process.argv.includes("--google") || command === "google-check";
if (emailAcceptance && googleAcceptance)
  throw new Error("Run email and Google acceptance separately");
if (
  googleAcceptance &&
  (!env.STAGING_GOOGLE_CLIENT_ID?.endsWith(".apps.googleusercontent.com") ||
    !env.STAGING_GOOGLE_CLIENT_SECRET)
) {
  throw new Error(
    "Set STAGING_GOOGLE_CLIENT_ID and STAGING_GOOGLE_CLIENT_SECRET in the ignored primary .env",
  );
}
if (emailAcceptance) stagingEmailProfile(env);
if (command === "email-check") {
  const result = await checkStagingEmail(env);
  console.log(result.message);
  if (result.simulatedRecipient) {
    console.log(
      "Official Resend event-simulation recipient selected; inbox receipt and link completion remain unproven.",
    );
  }
  process.exit(0);
}
const saasUrl = env.STAGING_SAAS_SITE_URL;
const contentUrl = env.STAGING_CONTENT_SITE_URL;
if (!saasUrl || !contentUrl) {
  throw new Error("Set STAGING_SAAS_SITE_URL and STAGING_CONTENT_SITE_URL in the root .env");
}
if (
  googleAcceptance &&
  (env.STAGING_GOOGLE_CLIENT_ID === env.GOOGLE_CLIENT_ID ||
    env.STAGING_GOOGLE_CLIENT_SECRET === env.GOOGLE_CLIENT_SECRET)
) {
  throw new Error("Use a dedicated staging Google OAuth client");
}
if (command === "google-check") {
  console.log(
    `Dedicated staging credentials configured. Register the exact redirect URI: ${saasUrl}/api/auth/callback/google`,
  );
  console.log(
    "Provider acceptance and user consent must still be observed through hosted sign-in.",
  );
  process.exit(0);
}
// Validate all PostgreSQL destinations before provisioning or writing configurations.
if (database.provider === "postgres") {
  if (
    new URL(saasUrl).hostname.split(".")[0] !== `${prefix}-saas` ||
    new URL(contentUrl).hostname.split(".")[0] !== `${prefix}-content`
  )
    throw new Error("PostgreSQL staging requires its dedicated workers.dev origins");
  await preflightPostgres(database.hyperdriveId, database.migrationUrl);
}
if (command === "setup") {
  let databaseId;
  if (database.provider === "d1") {
    const databases = jsonCommand(["d1", "list", "--json"]);
    let database = databases.find((item) => item.name === `${prefix}-saas`);
    if (!database) {
      wrangler(["d1", "create", `${prefix}-saas`, "--no-update-config"]);
      database = jsonCommand(["d1", "list", "--json"]).find(
        (item) => item.name === `${prefix}-saas`,
      );
    }
    databaseId = database?.uuid;
    if (!databaseId) throw new Error("Staging D1 provisioning incomplete");
  }
  let namespace = jsonCommand(["kv", "namespace", "list"]).find(
    (item) => item.title === `${prefix}-kv`,
  );
  if (!namespace) {
    wrangler(["kv", "namespace", "create", `${prefix}-kv`, "--no-update-config"]);
    namespace = jsonCommand(["kv", "namespace", "list"]).find(
      (item) => item.title === `${prefix}-kv`,
    );
  }
  const buckets = wrangler(["r2", "bucket", "list"], { stdio: ["ignore", "pipe", "inherit"] });
  if (!buckets.includes(`${prefix}-files`))
    wrangler(["r2", "bucket", "create", `${prefix}-files`, "--no-update-config"]);
  if (!namespace?.id) throw new Error("Staging provisioning incomplete");
  const provisionConfig = resolve(directory, "jobs-provision.json");
  writeJson(provisionConfig, {
    name: `${prefix}-saas`,
    account_id: env.CLOUDFLARE_ACCOUNT_ID,
    compatibility_date: "2025-09-02",
  });
  ensureJobQueues(`${prefix}-saas`, provisionConfig);
  writeJson(manifestPath, {
    provider: database.provider,
    databaseId,
    hyperdriveId: database.hyperdriveId,
    kvId: namespace.id,
    bucket: `${prefix}-files`,
  });
  console.log("Independent staging resources are ready.");
}

if (!existsSync(manifestPath)) throw new Error("Run pnpm staging:setup first");
const resources = JSON.parse(readFileSync(manifestPath, "utf8"));
if (
  (resources.provider ?? "d1") !== database.provider ||
  (database.provider === "postgres" && resources.hyperdriveId !== database.hyperdriveId)
)
  throw new Error("Staging database configuration changed; review and rerun staging:setup");
const vars = {
  APP_ENV: "staging",
  DATABASE_PROVIDER: database.provider,
  APP_REVISION: revision(),
  NO_INDEX: "true",
  PUBLIC_SITE_URL: saasUrl,
  EMAIL_PROVIDER: emailAcceptance ? "resend" : "test",
  REQUIRE_EMAIL_VERIFICATION: emailAcceptance ? "true" : "false",
  PAYMENT_PROVIDER: "stripe",
  STRIPE_MODE: "test",
};
writeJson(saasConfig, {
  name: `${prefix}-saas`,
  main: resolve(saas, "src/server-entry.ts"),
  compatibility_date: "2025-09-02",
  compatibility_flags: ["nodejs_compat"],
  hyperdrive:
    database.provider === "postgres"
      ? [{ binding: "HYPERDRIVE", id: resources.hyperdriveId }]
      : undefined,
  d1_databases:
    database.provider === "d1"
      ? [
          {
            binding: "DB",
            database_name: `${prefix}-saas`,
            database_id: resources.databaseId,
            migrations_dir: resolve(saas, "drizzle"),
          },
        ]
      : undefined,
  ai: process.argv.includes("--ai") ? { binding: "AI" } : undefined,
  queues: jobsConfig(`${prefix}-saas`),
  triggers: { crons: ["*/5 * * * *"] },

  ratelimits: rateLimitBindings(`${prefix}-saas`),
  r2_buckets: [{ binding: "BUCKET", bucket_name: resources.bucket }],
  kv_namespaces: [{ binding: "KV", id: resources.kvId }],
  vars,
  observability: {
    enabled: true,
    redact_query_string: true,
    logs: { enabled: true, persist: true, head_sampling_rate: 1, invocation_logs: false },
    traces: { enabled: false },
  },
});
writeJson(contentConfig, {
  name: `${prefix}-content`,
  compatibility_date: "2025-09-02",
  compatibility_flags: ["nodejs_compat"],
  kv_namespaces: [{ binding: "SESSION", id: resources.kvId }],
  observability: { enabled: true },
});

async function migrate() {
  run(["db:migrate:remote", "--config", saasConfig], {
    env: {
      ...process.env,
      DATABASE_PROVIDER: database.provider,
      DATABASE_MIGRATION_URL: database.migrationUrl ?? "",
    },
  });
}
if (command === "migrate") await migrate();
if (command === "secrets") {
  if (env.STAGING_BETTER_AUTH_SECRET === env.BETTER_AUTH_SECRET)
    throw new Error("Use separate auth secrets");
  const secrets = {
    BETTER_AUTH_SECRET: env.STAGING_BETTER_AUTH_SECRET,
    STRIPE_SECRET_KEY: env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: env.STAGING_STRIPE_WEBHOOK_SECRET,
    STRIPE_PRICE_ID: env.STRIPE_PRICE_ID,
    STRIPE_CREDIT_PACK_PRICE_ID: env.STRIPE_CREDIT_PACK_PRICE_ID,
  };
  if (!Object.values(secrets).every(Boolean)) throw new Error("Staging secrets are incomplete");
  if (!/^(sk|rk)_test_/.test(secrets.STRIPE_SECRET_KEY))
    throw new Error("Staging requires Stripe test mode");
  if (env.STAGING_OPS_TOKEN) {
    if (env.STAGING_OPS_TOKEN.length < 32)
      throw new Error("STAGING_OPS_TOKEN must contain 32 or more characters");
    Object.assign(secrets, { OPS_TOKEN: env.STAGING_OPS_TOKEN });
  }
  if (emailAcceptance)
    Object.assign(secrets, {
      RESEND_API_KEY: env.STAGING_RESEND_API_KEY,
      EMAIL_FROM: env.STAGING_EMAIL_FROM,
      EMAIL_TEST_RECIPIENT: env.STAGING_EMAIL_TEST_RECIPIENT,
    });
  if (googleAcceptance)
    Object.assign(secrets, {
      GOOGLE_CLIENT_ID: env.STAGING_GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: env.STAGING_GOOGLE_CLIENT_SECRET,
    });
  const acceptanceKeys = [
    "RESEND_API_KEY",
    "EMAIL_FROM",
    "EMAIL_TEST_RECIPIENT",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
  ];
  const existing = listWorkerSecrets(saasConfig, `${prefix}-saas`);
  for (const item of existing) {
    if (acceptanceKeys.includes(item.name) && !(item.name in secrets)) {
      wrangler(["secret", "delete", item.name, "--config", saasConfig], {
        input: "y\n",
        stdio: ["pipe", "inherit", "inherit"],
      });
    }
  }
  wrangler(["secret", "bulk", "--config", saasConfig], {
    input: JSON.stringify(secrets),
    stdio: ["pipe", "inherit", "inherit"],
  });
  console.log("Staging Worker secrets synchronized (values omitted).");
}
if (command === "deploy") {
  const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: checkout, encoding: "utf8" })
    .split("\n")
    .filter((line) => line && !line.endsWith(" apps/saas/src/data/commits.json"));
  if (dirty.length)
    throw new Error("Commit source changes before deploying an identifiable acceptance revision");
  await migrate();
  const buildEnv = { ...process.env, SEXTANT_WRANGLER_CONFIG: saasConfig };
  run(["build:saas"], { env: buildEnv });
  wrangler(["deploy", "--config", resolve(saas, "dist/server/wrangler.json")]);
  run(["build:content"], {
    env: {
      ...process.env,
      SEXTANT_WRANGLER_CONFIG: contentConfig,
      PUBLIC_SITE_URL: contentUrl,
      PUBLIC_SAAS_SITE_URL: saasUrl,
      PUBLIC_NO_INDEX: "true",
      PUBLIC_APP_REVISION: revision(),
    },
  });
  run([
    "--filter",
    "@sextant/content",
    "exec",
    "wrangler",
    "deploy",
    "--config",
    resolve(checkout, "apps/content/dist/client/wrangler.json"),
  ]);
  writeJson(resolve(directory, "deployment.json"), {
    revision: revision(),
    saasUrl,
    contentUrl,
    deployedAt: new Date().toISOString(),
  });
}
if (command === "check" || command === "deploy") {
  const health = await fetch(`${saasUrl}/api/health`).then((response) => response.json());
  const robots = await fetch(`${contentUrl}/robots.txt`).then((response) => response.text());
  const page = await fetch(contentUrl).then((response) => response.text());
  if (
    health.environment !== "staging" ||
    health.revision !== revision() ||
    !robots.includes("Disallow: /") ||
    !page.includes(`${contentUrl}/`)
  ) {
    throw new Error("Staging identity or indexing check failed");
  }
  console.log(JSON.stringify({ ...health, contentNoIndex: true }));
}
