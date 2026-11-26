import { validateProfileCapabilities } from "./capabilities.mjs";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { commerce } from "../apps/saas/src/config/commerce.ts";
import {
  deploymentProfile,
  profileVariables,
  profileSecrets,
  legacyControls,
} from "./deployment-profile.mjs";
import { jobsConfig } from "./jobs-config.mjs";
import { ensureJobQueues } from "./jobs-setup.mjs";
import { rateLimitBindings } from "./rate-limit-config.mjs";
import { stagingDatabase, hyperdriveId, postgresUrl } from "./database-config.mjs";
import { preflightPostgres } from "./database.mjs";
import { checkStagingEmail } from "./staging-email.mjs";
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

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    profile: { type: "string" },
    "dry-run": { type: "boolean" },
    email: { type: "boolean" },
    google: { type: "boolean" },
    ai: { type: "boolean" },
    "no-email": { type: "boolean" },
    "no-google": { type: "boolean" },
    "no-ai": { type: "boolean" },
    "no-cron": { type: "boolean" },
    cron: { type: "string" },
  },
});
const command = positionals[0] ?? "plan";
if (
  ![
    "plan",
    "setup",
    "migrate",
    "secrets",
    "deploy",
    "check",
    "email-check",
    "google-check",
  ].includes(command) ||
  positionals.length > 1
)
  throw new Error("Unknown environment command");
const env = { ...rootEnv(), ...process.env };
const readJson = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : undefined);
let directory, profile, database;
if (values.profile) {
  if (Object.keys(values).some((key) => !["profile", "dry-run"].includes(key)))
    throw new Error("Edit the selected profile instead of combining legacy service flags");
  profile = deploymentProfile(readJson(resolve(values.profile)));
  directory = resolve(local, "environments", profile.name, profile.environment);
  database = {
    provider: profile.database,
    hyperdriveId: env.DEPLOY_HYPERDRIVE_ID,
    migrationUrl: env.DEPLOY_DATABASE_MIGRATION_URL,
  };
  if (profile.database === "postgres") {
    hyperdriveId(database.hyperdriveId);
    postgresUrl(database.migrationUrl);
  }
} else {
  database = stagingDatabase(env);
  directory = resolve(local, database.directory);
  const saved = readJson(resolve(directory, "profile.json"));
  const prior = readJson(resolve(directory, "saas.json"));
  const controls = legacyControls(prior);
  const base = saved ?? {
    version: 1,
    name: database.prefix,
    environment: "staging",
    database: database.provider,
    origins: { saas: env.STAGING_SAAS_SITE_URL, content: env.STAGING_CONTENT_SITE_URL || null },
    services: {
      payments: prior?.vars?.PAYMENT_PROVIDER !== "none",
      email: prior?.vars?.EMAIL_PROVIDER ?? "test",
      google: controls.google,
    },
    resources: {
      files: prior ? Boolean(prior.r2_buckets?.length) : true,
      kv: prior ? Boolean(prior.kv_namespaces?.length) : true,
      jobs: prior ? Boolean(prior.queues) : true,
      ai: Boolean(prior?.ai),
    },
    cron: controls.cron,
    secretEnv: {
      BETTER_AUTH_SECRET: "STAGING_BETTER_AUTH_SECRET",
      STRIPE_WEBHOOK_SECRET: "STAGING_STRIPE_WEBHOOK_SECRET",
      RESEND_API_KEY: "STAGING_RESEND_API_KEY",
      EMAIL_FROM: "STAGING_EMAIL_FROM",
      EMAIL_TEST_RECIPIENT: "STAGING_EMAIL_TEST_RECIPIENT",
      GOOGLE_CLIENT_ID: "STAGING_GOOGLE_CLIENT_ID",
      GOOGLE_CLIENT_SECRET: "STAGING_GOOGLE_CLIENT_SECRET",
      OPS_TOKEN: "STAGING_OPS_TOKEN",
    },
  };
  for (const name of ["email", "google", "ai"])
    if (values[name] && values[`no-${name}`]) throw new Error(`Conflicting ${name} flags`);
  if (values.cron && values["no-cron"]) throw new Error("Conflicting Cron flags");
  if (values.email) base.services.email = "resend";
  if (values["no-email"]) base.services.email = "test";
  if (values.google) base.services.google = true;
  if (values["no-google"]) base.services.google = false;
  if (values.ai) base.resources.ai = true;
  if (values["no-ai"]) base.resources.ai = false;
  if (values["no-cron"]) base.cron.enabled = false;
  if (values.cron) base.cron = { enabled: true, schedule: values.cron };
  profile = deploymentProfile(base);
  if (profile.database !== database.provider)
    throw new Error("Saved staging database differs; select the correct environment");
  if (env.STAGING_BETTER_AUTH_SECRET && env.STAGING_BETTER_AUTH_SECRET === env.BETTER_AUTH_SECRET)
    throw new Error("Use a separate staging auth secret");
  if (
    profile.services.google === true &&
    ((env.STAGING_GOOGLE_CLIENT_ID && env.STAGING_GOOGLE_CLIENT_ID === env.GOOGLE_CLIENT_ID) ||
      (env.STAGING_GOOGLE_CLIENT_SECRET &&
        env.STAGING_GOOGLE_CLIENT_SECRET === env.GOOGLE_CLIENT_SECRET))
  )
    throw new Error("Use a dedicated staging Google client");
}
validateProfileCapabilities(profile);
const prefix = profile.name,
  worker = `${prefix}-saas`;
const saasUrl = profile.origins.saas,
  contentUrl = profile.origins.content;
const saasConfig = resolve(directory, "saas.json"),
  contentConfig = resolve(directory, "content.json"),
  manifestPath = resolve(directory, "resources.json");
const priceVariables = commerce.products.filter((p) => p.active).map((p) => p.priceEnv);
const allowedSecrets = new Set([
  "BETTER_AUTH_SECRET",
  "OPS_TOKEN",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "EMAIL_FROM",
  "RESEND_API_KEY",
  "EMAIL_TEST_RECIPIENT",
  ...priceVariables,
]);
if (Object.keys(profile.secretEnv).some((key) => !allowedSecrets.has(key)))
  throw new Error("Unknown profile secret mapping");
if (command === "plan" || values["dry-run"]) {
  console.log(
    JSON.stringify(
      {
        profile,
        worker,
        directory,
        priceVariables: profile.services.payments ? priceVariables : [],
        effect: "Read-only plan; no provider calls or writes",
      },
      null,
      2,
    ),
  );
  process.exit(0);
}
if (command === "email-check") {
  const selected = Object.fromEntries(
    ["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_TEST_RECIPIENT"].map((key) => [
      `STAGING_${key}`,
      env[profile.secretEnv[key] ?? key],
    ]),
  );
  console.log((await checkStagingEmail(selected)).message);
  process.exit(0);
}
if (command === "google-check") {
  const client = env[profile.secretEnv.GOOGLE_CLIENT_ID ?? "GOOGLE_CLIENT_ID"];
  const secret = env[profile.secretEnv.GOOGLE_CLIENT_SECRET ?? "GOOGLE_CLIENT_SECRET"];
  if (!profile.services.google || !client?.endsWith(".apps.googleusercontent.com") || !secret)
    throw new Error("Enable Google and configure the selected dedicated credentials");
  console.log(
    `Register the exact callback: ${saasUrl}/api/auth/callback/google. Hosted consent remains a separate owner-run check.`,
  );
  process.exit(0);
}
if (command === "deploy") {
  const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: checkout, encoding: "utf8" })
    .split("\n")
    .filter((line) => line && !line.endsWith(" apps/saas/src/data/commits.json"));
  if (dirty.length)
    throw new Error("Commit source changes before deploying an identifiable revision");
}
let resources = readJson(manifestPath);
if (
  resources &&
  ((resources.provider ?? "d1") !== database.provider ||
    (database.provider === "postgres" && resources.hyperdriveId !== database.hyperdriveId))
)
  throw new Error("Environment database changed; review its resources before proceeding");
if (database.provider === "postgres" && !["check", "secrets"].includes(command))
  await preflightPostgres(database.hyperdriveId, database.migrationUrl);
const provisionConfig = resolve(directory, "provision.json");
function jsonCommand(args) {
  const output = wrangler([...args, "--config", provisionConfig], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  const begin = output.search(/^(?:\[|\{)/m);
  if (begin < 0) throw new Error("Expected Wrangler JSON output");
  return JSON.parse(output.slice(begin));
}
if (command === "setup") {
  writeJson(provisionConfig, {
    name: worker,
    account_id: env.CLOUDFLARE_ACCOUNT_ID,
    compatibility_date: "2025-09-02",
  });
  resources = { ...resources, provider: database.provider, hyperdriveId: database.hyperdriveId };
  if (database.provider === "d1") {
    let db = jsonCommand(["d1", "list", "--json"]).find((item) => item.name === worker);
    if (!db) {
      wrangler(["d1", "create", worker, "--no-update-config", "--config", provisionConfig]);
      db = jsonCommand(["d1", "list", "--json"]).find((item) => item.name === worker);
    }
    if (!db?.uuid) throw new Error("D1 provisioning incomplete");
    resources.databaseId = db.uuid;
  }
  if (profile.resources.kv) {
    let kv = jsonCommand(["kv", "namespace", "list"]).find((item) => item.title === `${prefix}-kv`);
    if (!kv) {
      wrangler([
        "kv",
        "namespace",
        "create",
        `${prefix}-kv`,
        "--no-update-config",
        "--config",
        provisionConfig,
      ]);
      kv = jsonCommand(["kv", "namespace", "list"]).find((item) => item.title === `${prefix}-kv`);
    }
    if (!kv?.id) throw new Error("KV provisioning incomplete");
    resources.kvId = kv.id;
  }
  if (profile.resources.files) {
    const buckets = wrangler(["r2", "bucket", "list", "--config", provisionConfig], {
      stdio: ["ignore", "pipe", "inherit"],
    });
    const names = [...buckets.matchAll(/^\s*name:\s*([^\r\n]+)$/gm)].map((m) => m[1].trim());
    if (!names.length && !buckets.includes("Listing buckets..."))
      throw new Error("Cannot parse bucket inventory");
    if (!names.includes(`${prefix}-files`))
      wrangler([
        "r2",
        "bucket",
        "create",
        `${prefix}-files`,
        "--no-update-config",
        "--config",
        provisionConfig,
      ]);
    resources.bucket = `${prefix}-files`;
  }
  if (profile.resources.jobs) ensureJobQueues(worker, provisionConfig);
  writeJson(manifestPath, resources);
}
if (!resources) throw new Error("Run environment setup first");
if ((profile.resources.kv && !resources.kvId) || (profile.resources.files && !resources.bucket))
  throw new Error("Selected resources are missing; run setup first");
const config = {
  name: worker,
  account_id: env.CLOUDFLARE_ACCOUNT_ID,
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
            database_name: worker,
            database_id: resources.databaseId,
            migrations_dir: resolve(saas, "drizzle"),
          },
        ]
      : undefined,
  ai: profile.resources.ai ? { binding: "AI" } : undefined,
  queues: profile.resources.jobs ? jobsConfig(worker) : undefined,
  triggers: { crons: profile.cron.enabled ? [profile.cron.schedule] : [] },
  ratelimits: rateLimitBindings(worker),
  r2_buckets: profile.resources.files
    ? [{ binding: "BUCKET", bucket_name: resources.bucket }]
    : undefined,
  kv_namespaces: profile.resources.kv ? [{ binding: "KV", id: resources.kvId }] : undefined,
  send_email: profile.services.email === "cloudflare" ? [{ name: "SEND_EMAIL" }] : undefined,
  vars: { ...profileVariables(profile), APP_REVISION: revision() },
  observability: {
    enabled: true,
    redact_query_string: true,
    logs: { enabled: true, persist: true, head_sampling_rate: 1, invocation_logs: false },
    traces: { enabled: false },
  },
};
// List existing credentials through the selected identity without changing any deployed value.
let secrets;
if (["secrets", "deploy"].includes(command)) {
  writeJson(provisionConfig, {
    name: worker,
    account_id: env.CLOUDFLARE_ACCOUNT_ID,
    compatibility_date: "2025-09-02",
  });
  const existing = listWorkerSecrets(provisionConfig, worker).map((s) => s.name);
  secrets = profileSecrets(profile, env, existing, priceVariables);
  if (command === "deploy" && Object.keys(secrets).some((key) => !existing.includes(key)))
    throw new Error(
      "Run environment secrets before deploy to install missing selected credentials",
    );
}
if (command !== "check") {
  writeJson(saasConfig, config);
  if (contentUrl)
    writeJson(contentConfig, {
      name: `${prefix}-content`,
      account_id: env.CLOUDFLARE_ACCOUNT_ID,
      compatibility_date: "2025-09-02",
      compatibility_flags: ["nodejs_compat"],
      kv_namespaces: profile.resources.kv
        ? [{ binding: "SESSION", id: resources.kvId }]
        : undefined,
      observability: { enabled: true },
    });
  writeJson(resolve(directory, "profile.json"), profile);
}
const migrate = () =>
  run(["db:migrate:remote", "--config", saasConfig], {
    env: {
      ...process.env,
      DATABASE_PROVIDER: database.provider,
      DATABASE_MIGRATION_URL: database.migrationUrl ?? "",
    },
  });
if (command === "migrate") migrate();
if (command === "secrets" && Object.keys(secrets).length) {
  wrangler(["secret", "bulk", "--config", saasConfig], {
    input: JSON.stringify(secrets),
    stdio: ["pipe", "inherit", "inherit"],
  });
  console.log(
    "Selected environment secrets updated; omitted and disabled-service secrets preserved.",
  );
}
if (command === "deploy") {
  migrate();
  run(["build:saas"], { env: { ...process.env, SEXTANT_WRANGLER_CONFIG: saasConfig } });
  wrangler(["deploy", "--config", resolve(saas, "dist/server/wrangler.json")]);
  if (contentUrl) {
    run(["build:content"], {
      env: {
        ...process.env,
        SEXTANT_WRANGLER_CONFIG: contentConfig,
        PUBLIC_SITE_URL: contentUrl,
        PUBLIC_SAAS_SITE_URL: saasUrl,
        PUBLIC_NO_INDEX: String(profile.environment !== "production"),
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
  }
  writeJson(resolve(directory, "deployment.json"), {
    revision: revision(),
    saasUrl,
    contentUrl,
    deployedAt: new Date().toISOString(),
  });
}
if (["check", "deploy"].includes(command)) {
  const health = await fetch(`${saasUrl}/api/health`).then((r) => r.json());
  if (health.environment !== profile.environment || health.revision !== revision())
    throw new Error("Environment identity check failed");
  if (contentUrl) {
    const robots = await fetch(`${contentUrl}/robots.txt`).then((r) => r.text());
    if (profile.environment !== "production" && !robots.includes("Disallow: /"))
      throw new Error("Content indexing policy mismatch");
  }
  console.log(JSON.stringify(health));
}
