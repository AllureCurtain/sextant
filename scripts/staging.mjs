import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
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

const directory = resolve(local, "staging");
const manifestPath = resolve(directory, "resources.json");
const saasConfig = resolve(directory, "saas.json");
const contentConfig = resolve(directory, "content.json");
const command = process.argv[2] ?? "check";
const prefix = "sextant-staging";

function jsonCommand(args) {
  const text = wrangler(args, { stdio: ["ignore", "pipe", "inherit"] });
  const begin = text.search(/^(?:\[|\{)/m);
  if (begin < 0) throw new Error("Expected Wrangler JSON output");
  return JSON.parse(text.slice(begin));
}

if (command === "setup") {
  const databases = jsonCommand(["d1", "list", "--json"]);
  let database = databases.find((item) => item.name === `${prefix}-saas`);
  if (!database) {
    wrangler(["d1", "create", `${prefix}-saas`]);
    database = jsonCommand(["d1", "list", "--json"]).find((item) => item.name === `${prefix}-saas`);
  }
  let namespace = jsonCommand(["kv", "namespace", "list"]).find(
    (item) => item.title === `${prefix}-kv`,
  );
  if (!namespace) {
    wrangler(["kv", "namespace", "create", `${prefix}-kv`]);
    namespace = jsonCommand(["kv", "namespace", "list"]).find(
      (item) => item.title === `${prefix}-kv`,
    );
  }
  const buckets = wrangler(["r2", "bucket", "list"], { stdio: ["ignore", "pipe", "inherit"] });
  if (!buckets.includes(`${prefix}-files`)) wrangler(["r2", "bucket", "create", `${prefix}-files`]);
  if (!database?.uuid || !namespace?.id) throw new Error("Staging provisioning incomplete");
  writeJson(manifestPath, {
    databaseId: database.uuid,
    kvId: namespace.id,
    bucket: `${prefix}-files`,
  });
  console.log("Independent staging resources are ready.");
}

if (!existsSync(manifestPath)) throw new Error("Run pnpm staging:setup first");
const resources = JSON.parse(readFileSync(manifestPath, "utf8"));
const env = rootEnv();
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
if (
  emailAcceptance &&
  (!env.STAGING_RESEND_API_KEY ||
    !env.STAGING_EMAIL_FROM ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.STAGING_EMAIL_TEST_RECIPIENT ?? ""))
) {
  throw new Error(
    "Set STAGING_RESEND_API_KEY, STAGING_EMAIL_FROM and STAGING_EMAIL_TEST_RECIPIENT in the ignored primary .env",
  );
}
if (command === "email-check") {
  const response = await fetch("https://api.resend.com/domains", {
    headers: { Authorization: `Bearer ${env.STAGING_RESEND_API_KEY}` },
  });
  if (!response.ok) throw new Error("Resend domain preflight failed; values omitted");
  const result = await response.json();
  const senderDomain = env.STAGING_EMAIL_FROM.match(/@([^>\s]+)/)?.[1]?.toLowerCase();
  if (
    !result.data?.some(
      (domain) => domain.name.toLowerCase() === senderDomain && domain.status === "verified",
    )
  ) {
    throw new Error("The staging sender domain must be verified in Resend");
  }
  console.log("Staging sender domain verified; designated inbox configured (values omitted).");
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
const vars = {
  APP_ENV: "staging",
  APP_REVISION: revision(),
  NO_INDEX: "true",
  PUBLIC_SITE_URL: saasUrl,
  EMAIL_PROVIDER: emailAcceptance ? "resend" : "test",
  REQUIRE_EMAIL_VERIFICATION: emailAcceptance ? "true" : "false",
  PAYMENT_PROVIDER: "stripe",
};
writeJson(saasConfig, {
  name: `${prefix}-saas`,
  main: resolve(saas, "src/server-entry.ts"),
  compatibility_date: "2025-09-02",
  compatibility_flags: ["nodejs_compat"],
  d1_databases: [
    {
      binding: "DB",
      database_name: `${prefix}-saas`,
      database_id: resources.databaseId,
      migrations_dir: resolve(saas, "drizzle"),
    },
  ],
  r2_buckets: [{ binding: "BUCKET", bucket_name: resources.bucket }],
  kv_namespaces: [{ binding: "KV", id: resources.kvId }],
  vars,
  observability: { enabled: true },
});
writeJson(contentConfig, {
  name: `${prefix}-content`,
  compatibility_date: "2025-09-02",
  compatibility_flags: ["nodejs_compat"],
  kv_namespaces: [{ binding: "SESSION", id: resources.kvId }],
  observability: { enabled: true },
});

if (command === "migrate")
  wrangler(["d1", "migrations", "apply", "DB", "--remote", "--config", saasConfig]);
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
  const existing = jsonCommand(["secret", "list", "--config", saasConfig]);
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
