import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

/**
 * Playwright smoke tests run against the already-running dev/preview servers.
 * Start the apps first (pnpm dev:content / pnpm dev:saas) or use the URLs
 * below via env vars for CI.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: resolve(process.env.SEXTANT_TEST_RUN ?? "test-results", "playwright"),
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "analytics",
      use: { baseURL: process.env.SAAS_SITE_URL ?? "http://localhost:3100" },
      testMatch: /(?:analytics|growth|posthog-live)\.spec\.ts/,
    },
    {
      name: "business",
      use: { baseURL: process.env.SAAS_SITE_URL ?? "http://localhost:3100" },
      testMatch:
        /(?:signup-navigation|business|admin|redemptions|api-docs|chat|chatwoot-local|site-config|api-keys|auth-methods|dashboard-shortcuts|capabilities|checkout-config)\.spec\.ts/,
    },
    {
      name: "content",
      use: { baseURL: process.env.CONTENT_SITE_URL ?? "http://localhost:4321" },
      testMatch: /content\.spec\.ts/,
    },
    {
      name: "saas",
      use: { baseURL: process.env.SAAS_SITE_URL ?? "http://localhost:3000" },
      testMatch: /(?:saas|public-pages)\.spec\.ts/,
    },
  ],
});
