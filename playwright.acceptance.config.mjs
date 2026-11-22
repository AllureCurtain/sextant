import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";
import { rootEnv } from "./scripts/local-paths.mjs";
const env = rootEnv();
if (!/^https:\/\/sextant-staging-saas\./.test(env.STAGING_SAAS_SITE_URL ?? ""))
  throw new Error("Dedicated staging URL required");
export default defineConfig({
  testDir: "./tests/acceptance",
  timeout: 600_000,
  expect: { timeout: 120_000 },
  retries: 0,
  workers: 1,
  outputDir: resolve(process.env.SEXTANT_ACCEPTANCE_RUN, "browser"),
  use: {
    baseURL: env.STAGING_SAAS_SITE_URL,
    locale: "en-US",
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1280, height: 900 },
    trace: "off",
    screenshot: "only-on-failure",
  },
});
