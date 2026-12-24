import { mailRunEvidence } from "./mail-test-evidence.mjs";
import { startGrowthDouble } from "./growth-double.mjs";
import { capabilities } from "./capabilities.mjs";
import { assertPortsAvailable, waitForTestServer } from "./test-server.mjs";
import { startPaymentAlertDouble } from "./payment-alert-double.mjs";
import { startNewsletterDouble } from "./newsletter-double.mjs";
import { startAiDouble } from "./ai-double.mjs";
import { jobsConfig } from "./jobs-config.mjs";
import { startTestPostgres } from "./postgres-test.mjs";
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { commerce } from "../apps/saas/src/config/commerce.ts";
import { startStripeDouble, testPriceId, TEST_WEBHOOK_SECRET } from "./stripe-double.mjs";
import {
  startGoogleDouble,
  GOOGLE_TEST_CLIENT_ID,
  GOOGLE_TEST_CLIENT_SECRET,
} from "./google-double.mjs";
import { checkout, local, revision, run, saas, writeJson } from "./local-paths.mjs";

const mode = process.argv[2] ?? "integration";
const suiteIndex = process.argv.indexOf("--suite");
const suite = suiteIndex >= 0 ? process.argv[suiteIndex + 1] : undefined;
if (
  suiteIndex >= 0 &&
  ![
    "catalog",
    "payments",
    "entitlements",
    "capabilities",
    "growth",
    "investigations",
    "credit-lots",
    "admin-control-plane",
    "user-api",
    "dual-mcp",
  ].includes(suite ?? "")
)
  throw new Error("Unknown focused suite");
const databaseProvider = process.argv.includes("--postgres") ? "postgres" : "d1";
const checkoutConfigIndex = process.argv.indexOf("--checkout-config");
const checkoutConfigMode =
  checkoutConfigIndex >= 0 ? process.argv[checkoutConfigIndex + 1] : undefined;
if (
  checkoutConfigIndex >= 0 &&
  !["missing-webhook", "unknown-provider", "configured"].includes(checkoutConfigMode)
)
  throw new Error("Choose a supported checkout configuration fixture");
const alertConfigIndex = process.argv.indexOf("--payment-alerts-config");
const alertConfigMode = alertConfigIndex >= 0 ? process.argv[alertConfigIndex + 1] : undefined;
if (alertConfigIndex >= 0 && !["none", "missing"].includes(alertConfigMode))
  throw new Error("Choose a supported payment alert configuration fixture");
const alertMode = process.argv.includes("--payment-alerts");
const storagePolicy = process.argv.includes("--storage-policy");

const authMethodsIndex = process.argv.indexOf("--auth-methods");
const authMethodsMode = authMethodsIndex >= 0 ? process.argv[authMethodsIndex + 1] : undefined;
if (authMethodsIndex >= 0 && !["none", "oauth"].includes(authMethodsMode))
  throw new Error("Choose a supported authentication fixture");
const googleFixture = mode === "auth-google" || authMethodsMode === "oauth";
const newsletterMode = process.argv.includes("--newsletter");
const capabilityMode = process.argv.includes("--capabilities");
const siteConfigMode = process.argv.includes("--site-config");
const analyticsIndex = process.argv.indexOf("--analytics");
const analyticsMode = analyticsIndex >= 0 ? process.argv[analyticsIndex + 1] : undefined;
if (
  analyticsIndex >= 0 &&
  !["none", "cloudflare", "google", "umami", "plausible", "clarity", "posthog"].includes(
    analyticsMode,
  )
) {
  throw new Error("Choose a supported browser analytics fixture provider");
}
const localChatFile = process.argv.includes("--chatwoot-local")
  ? process.env.SEXTANT_CHATWOOT_ACCEPTANCE_FILE ||
    resolve(local, "provider-acceptance/chat-private.json")
  : undefined;
const localChat = localChatFile ? JSON.parse(readFileSync(localChatFile, "utf8")) : undefined;
const livePosthogFile = process.argv.includes("--posthog-live")
  ? process.env.SEXTANT_POSTHOG_ACCEPTANCE_FILE
  : undefined;
if (
  process.argv.includes("--posthog-live") &&
  (!livePosthogFile || mode !== "e2e" || analyticsMode !== "posthog")
)
  throw new Error(
    "Live PostHog acceptance requires an explicit private fixture file and browser mode",
  );
const livePosthog = livePosthogFile ? JSON.parse(readFileSync(livePosthogFile, "utf8")) : undefined;
if (
  livePosthog &&
  (!/^phc_[a-zA-Z0-9_-]{8,200}$/.test(livePosthog.token ?? "") ||
    !["https://us.i.posthog.com", "https://eu.i.posthog.com"].includes(livePosthog.host) ||
    !Number.isSafeInteger(livePosthog.project_id))
)
  throw new Error("Invalid dedicated PostHog Cloud fixture");
const growthMode = suite === "growth" || analyticsMode === "posthog";
// Separate HTTPS browser origins exercise secure cookies and cross-origin consent.
// Playwright forwards these reserved test hosts to the actual local app servers.
const growthBrowser = mode === "e2e" && analyticsMode === "posthog";
const productOrigin = growthBrowser ? "https://product.example.test" : "http://localhost:3100";
const contentOrigin = growthBrowser ? "https://content.example.test" : "http://localhost:4322";
const analyticsEnv = Object.fromEntries(
  ["PUBLIC", "VITE"].flatMap((prefix) =>
    Object.entries({
      BROWSER_ANALYTICS_PROVIDER: analyticsMode ?? "none",
      ANALYTICS_IN_DEVELOPMENT: analyticsMode ? "true" : "false",
      CF_ANALYTICS_TOKEN: "a".repeat(32),
      GA_MEASUREMENT_ID: "G-TEST1234",
      UMAMI_WEBSITE_ID: "00000000-0000-4000-8000-000000000001",
      UMAMI_SCRIPT_URL: "https://analytics.example.test/umami.js",
      PLAUSIBLE_SCRIPT_URL: "https://analytics.example.test/pa-fixture.js",
      CLARITY_PROJECT_ID: "test1234",
      POSTHOG_PROJECT_TOKEN: livePosthog?.token ?? "phc_fixture_token",
      POSTHOG_HOST: livePosthog?.host ?? "https://analytics.example.test",
      POSTHOG_HANDOFF_ORIGIN: growthBrowser ? productOrigin : "",
    }).map(([key, value]) => [`${prefix}_${key}`, value]),
  ),
);
const authMode = mode.startsWith("auth-") ? mode.slice(5) : undefined;
if (process.argv.includes("--repeat-email")) {
  if (mode !== "auth-email") throw new Error("Email repetition requires auth-email mode");
  process.env.SEXTANT_EMAIL_REPEAT = "8";
}
if (!["integration", "e2e", "auth-email", "auth-google"].includes(mode))
  throw new Error("Unknown test mode");
const runDirectory = resolve(
  local,
  "test-runs",
  `${Date.now()}-${databaseProvider}-${mode}-${randomBytes(3).toString("hex")}`,
);
const testRevision = `${revision()}-test-${randomBytes(16).toString("hex")}`;
let postgres;
let stripeDouble;
let googleDouble;
let aiDouble;
let newsletterDouble;
let paymentAlertDouble;
let growthDouble;
let env;
let passed = false;
let contentStarted = false;
const children = [];
try {
  await assertPortsAvailable([
    3100,
    3400,
    3402,
    3404,
    ...(growthMode ? [3405] : []),
    ...(mode === "e2e" ? [4322] : []),
    ...(newsletterMode ? [3403] : []),
    ...(googleFixture ? [3401] : []),
  ]);
  postgres =
    databaseProvider === "postgres" ? await startTestPostgres({ migrate: false }) : undefined;
  mkdirSync(runDirectory, { recursive: true });
  const config = resolve(runDirectory, "wrangler.json");
  const state = resolve(runDirectory, "state");
  writeJson(config, {
    name: "sextant-test",
    main: resolve(saas, "src/server-entry.ts"),
    compatibility_date: "2025-09-02",
    compatibility_flags: ["nodejs_compat"],
    hyperdrive: postgres ? [{ binding: "HYPERDRIVE", id: "a".repeat(32) }] : [],
    d1_databases: postgres
      ? []
      : [
          {
            binding: "DB",
            database_name: "sextant-test",
            database_id: "00000000-0000-4000-8000-000000000001",
            migrations_dir: resolve(saas, "drizzle"),
          },
        ],
    queues: jobsConfig("sextant-test"),
    triggers: { crons: ["*/5 * * * *"] },
    r2_buckets: [{ binding: "BUCKET", bucket_name: "sextant-test-files" }],
    kv_namespaces: [{ binding: "KV", id: "00000000000000000000000000000001" }],
    vars: {
      APP_ENV: "test",
      ...(localChat
        ? {
            CHAT_PROVIDER: "chatwoot",
            CHATWOOT_BASE_URL: localChat.origin ?? "https://localhost:3343",
            CHATWOOT_WEBSITE_TOKEN: localChat.website_token,
            CHAT_EXCLUDE_PATHS: "/blog",
          }
        : {}),
      STRIPE_MODE: "test",
      // Match the blank optional selectors in the documented environment example.
      PAYMENT_PROVIDER: checkoutConfigMode === "unknown-provider" ? "unknown" : "",
      ANALYTICS_PROVIDER: "",
      ...(growthMode
        ? {
            POSTHOG_ENABLED: "true",
            POSTHOG_PROJECT_TOKEN: livePosthog?.token ?? "phc_fixture_token",
            ...(livePosthog
              ? { POSTHOG_HOST: livePosthog.host }
              : { POSTHOG_TEST_BASE_URL: "http://127.0.0.1:3405" }),
            POSTHOG_CONTENT_ORIGIN: contentOrigin,
          }
        : {}),
      NEWSLETTER_PROVIDER: "",
      ...(authMethodsMode
        ? {
            AUTH_CREDENTIALS_ENABLED: "false",
            AUTH_GOOGLE_ENABLED: authMethodsMode === "oauth" ? "true" : "false",
            AUTH_GITHUB_ENABLED: "false",
          }
        : {}),
      PAYMENT_ALERT_PROVIDER: alertConfigMode === "none" ? "none" : "discord",
      ...(alertConfigMode === "missing"
        ? {}
        : { DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/123/fixture" }),
      PAYMENT_ALERT_TEST_BASE_URL: "http://127.0.0.1:3404",
      ...(capabilities.ai && !process.argv.includes("--missing-ai")
        ? { AI_TEST_BASE_URL: "http://127.0.0.1:3402" }
        : {}),
      AI_SEARCH_GATEWAY_ID: "fixture",
      DATABASE_PROVIDER: databaseProvider,
      APP_REVISION: testRevision,
      NO_INDEX: process.argv.includes("--seo-public") ? "false" : "true",
      PUBLIC_SITE_URL: "http://localhost:3100",
      EMAIL_PROVIDER: "test",
      ...(newsletterMode
        ? { NEWSLETTER_PROVIDER: "resend", NEWSLETTER_TEST_BASE_URL: "http://127.0.0.1:3403" }
        : {}),
      ...(storagePolicy ? { FILE_MAX_BYTES: "16", FILE_ALLOWED_EXTENSIONS: "txt,png" } : {}),
      FILE_QUOTA_BYTES: "10737418241",
      FILE_QUOTA_COUNT: "5",
      REQUIRE_EMAIL_VERIFICATION: authMode === "email" ? "true" : "false",
    },
  });
  writeFileSync(
    resolve(runDirectory, ".dev.vars"),
    [
      ...(newsletterMode ? ['NEWSLETTER_RESEND_API_KEY="fixture-newsletter-key"'] : []),
      'OPS_TOKEN="isolated-test-monitor-token-738194720145"',
      'BETTER_AUTH_SECRET="test-only-signing-secret-never-for-deployment-123456"',
      'STRIPE_SECRET_KEY="sk_test_sextantlocalonly"',
      `STRIPE_WEBHOOK_SECRET="${checkoutConfigMode === "missing-webhook" ? "" : TEST_WEBHOOK_SECRET}"`,
      ...commerce.products.map((item) => `${item.priceEnv}="${testPriceId(item.code)}"`),
      'STRIPE_ALLOW_PROMOTION_CODES="true"',
      'STRIPE_API_BASE_URL="http://127.0.0.1:3400"',
      ...(googleFixture || authMethodsMode === "none"
        ? [
            `GOOGLE_CLIENT_ID="${GOOGLE_TEST_CLIENT_ID}"`,
            `GOOGLE_CLIENT_SECRET="${GOOGLE_TEST_CLIENT_SECRET}"`,
            ...(googleFixture ? ['GOOGLE_OAUTH_TEST_BASE_URL="http://127.0.0.1:3401"'] : []),
            'GITHUB_CLIENT_ID="fixture-github"',
            'GITHUB_CLIENT_SECRET="fixture-github-secret"',
          ]
        : []),
    ].join("\n") + "\n",
    { mode: 0o600 },
  );
  env = {
    ...process.env,
    ...analyticsEnv,
    VITE_CHAT_IN_DEVELOPMENT:
      process.argv.includes("--chat") || process.argv.includes("--chat-suite") || localChat
        ? "true"
        : "false",
    SEXTANT_CHATWOOT_ACCEPTANCE_FILE: localChatFile ?? "",
    SEXTANT_CHAT_TEST: process.argv.includes("--chat-suite") ? "true" : "",
    SEXTANT_ANALYTICS_TEST: analyticsMode ?? "",
    SEXTANT_GROWTH_TEST: growthMode ? "true" : "",
    SEXTANT_POSTHOG_ACCEPTANCE_FILE: livePosthogFile ?? "",
    DATABASE_PROVIDER: databaseProvider,
    DATABASE_MIGRATION_URL: postgres?.url ?? "",
    CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: postgres?.url ?? "",
    SEXTANT_WRANGLER_CONFIG: config,
    SEXTANT_STATE_DIR: state,
    SEXTANT_TEST_RUN: runDirectory,
    SEXTANT_BUSINESS_AUTH: process.argv.includes("--business-auth") ? "true" : "false",
    SEXTANT_TEST_DATABASE: databaseProvider,
    SEXTANT_TEST_DATABASE_URL: postgres?.url ?? "",
    SAAS_SITE_URL: productOrigin,
    CONTENT_SITE_URL: contentOrigin,
    PUBLIC_SITE_URL: contentOrigin,
    PUBLIC_SAAS_SITE_URL: productOrigin,
    PUBLIC_NO_INDEX: "true",
    SEXTANT_AUTH_TEST: authMode ?? "",
    SEXTANT_STORAGE_POLICY: storagePolicy ? "true" : "",

    SEXTANT_AUTH_METHODS_TEST: authMethodsMode ?? "",

    SEXTANT_CAPABILITY_TEST: capabilityMode ? "true" : "",
    SEXTANT_MISSING_AI: process.argv.includes("--missing-ai") ? "true" : "",
    SEXTANT_SEO_PUBLIC: process.argv.includes("--seo-public") ? "true" : "",
    SEXTANT_NEWSLETTER_TEST: newsletterMode ? "true" : "",
    SEXTANT_PAYMENT_ALERT_CONFIG: alertConfigMode ?? "",
    SEXTANT_CHECKOUT_CONFIG: checkoutConfigMode ?? "",
  };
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
  stripeDouble = await startStripeDouble("http://localhost:3100/api/webhooks/stripe", runDirectory);
  aiDouble = await startAiDouble();
  if (growthMode && !livePosthog) growthDouble = await startGrowthDouble();
  paymentAlertDouble = await startPaymentAlertDouble();
  newsletterDouble = newsletterMode ? await startNewsletterDouble() : undefined;
  googleDouble = googleFixture ? await startGoogleDouble() : undefined;
  function testCommand(args) {
    return new Promise((done, reject) => {
      const child = spawn(process.platform === "win32" ? "pnpm.cmd" : "pnpm", args, {
        cwd: checkout,
        env,
        stdio: "inherit",
      });
      child.once("error", reject);
      child.once("exit", (code) =>
        code === 0 ? done() : reject(new Error(`Regression command exited with ${code}`)),
      );
    });
  }
  run(["db:migrate:local", "--config", config], { env });
  const worker = start(
    ["--filter", "@sextant/saas", "exec", "vite", "dev", "--port", "3100", "--strictPort"],
    "worker.log",
  );
  await waitForTestServer("http://localhost:3100/api/health", {
    child: worker,
    revision: testRevision,
  });
  if (mode === "e2e") {
    // Astro manages its own background process; always stop this test instance.
    run(
      ["--filter", "@sextant/content", "exec", "astro", "dev", "--background", "--port", "4322"],
      { env: { ...env, SEXTANT_WRANGLER_CONFIG: "" } },
    );
    contentStarted = true;
    await waitForTestServer("http://localhost:4322");
  }
  await testCommand(
    authMode
      ? ["exec", "vitest", "run", "--config", "vitest.auth.config.ts"]
      : mode === "e2e"
        ? [
            "exec",
            "playwright",
            "test",
            ...(suite === "investigations" ? ["tests/e2e/admin.spec.ts", "--workers", "1"] : []),
            ...(process.argv.includes("--signup-navigation")
              ? ["tests/e2e/signup-navigation.spec.ts", "--workers", "1"]
              : []),
            ...(process.argv.includes("--business-auth")
              ? [
                  "tests/e2e/business.spec.ts",
                  "--grep",
                  "content entry, registration|cancelled checkout",
                  "--repeat-each",
                  "3",
                  "--workers",
                  "1",
                ]
              : []),
            ...(authMethodsMode ? ["tests/e2e/auth-methods.spec.ts"] : []),
            ...(capabilityMode ? ["tests/e2e/capabilities.spec.ts"] : []),
            ...(checkoutConfigMode ? ["tests/e2e/checkout-config.spec.ts"] : []),

            ...(process.argv.includes("--seo-public") ? ["tests/e2e/saas.spec.ts"] : []),
            ...(process.argv.includes("--chat-suite") ? ["tests/e2e/chat.spec.ts"] : []),
            ...(localChat ? ["tests/e2e/chatwoot-local.spec.ts"] : []),
            ...(siteConfigMode ? ["tests/e2e/site-config.spec.ts"] : []),
            ...(process.argv.includes("--api-docs") ? ["tests/e2e/api-docs.spec.ts"] : []),
            ...(process.argv.includes("--redemptions")
              ? ["tests/e2e/redemptions.spec.ts", "--workers", "1"]
              : []),
            ...(analyticsMode
              ? [
                  analyticsMode === "posthog"
                    ? livePosthog
                      ? "tests/e2e/posthog-live.spec.ts"
                      : "tests/e2e/growth.spec.ts"
                    : "tests/e2e/analytics.spec.ts",
                ]
              : []),
          ]
        : [
            "exec",
            "vitest",
            "run",
            "--config",
            "vitest.integration.config.ts",
            ...(suite ? [`tests/integration/${suite}.test.ts`] : []),
            ...(newsletterMode ? ["tests/integration/newsletter.test.ts"] : []),
            ...(alertMode ? ["tests/integration/payment-alerts.test.ts"] : []),
            ...(alertConfigMode ? ["tests/integration/payment-alert-config.test.ts"] : []),
            ...(checkoutConfigMode ? ["tests/integration/checkout-config.test.ts"] : []),
            ...(storagePolicy ? ["tests/integration/storage-policy.test.ts"] : []),
          ],
  );
  if (authMode) {
    await testCommand(["exec", "playwright", "test", "--config", "playwright.auth.config.ts"]);
  }
  passed = true;
} finally {
  growthDouble?.closeAllConnections();
  growthDouble?.close();
  paymentAlertDouble?.closeAllConnections();
  paymentAlertDouble?.close();
  newsletterDouble?.closeAllConnections();
  newsletterDouble?.close();
  aiDouble?.closeAllConnections();
  aiDouble?.close();
  stripeDouble?.closeAllConnections();
  stripeDouble?.close();
  googleDouble?.closeAllConnections();
  googleDouble?.close();
  if (contentStarted) {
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
  await postgres?.close();
  writeJson(resolve(runDirectory, "result.json"), {
    database: databaseProvider,
    mode,
    revision: revision(),
    passed,
    completedAt: new Date().toISOString(),
    ...(authMode === "email" ? { mail: mailRunEvidence(runDirectory) } : {}),
  });
  console.log(`Test evidence: ${runDirectory}`);
}
