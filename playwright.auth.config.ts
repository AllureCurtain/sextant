import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

export default defineConfig({
  testDir: "./tests/auth",
  testMatch: `${process.env.SEXTANT_AUTH_TEST}.spec.ts`,
  outputDir: resolve(process.env.SEXTANT_TEST_RUN ?? "test-results", "playwright"),
  timeout: 30_000,
  workers: 1,
  retries: 0,
  use: {
    baseURL: process.env.SAAS_SITE_URL ?? "http://localhost:3100",
    channel: process.env.PLAYWRIGHT_CHANNEL,
    // Auth URLs and cookies must never enter traces or failure screenshots.
    trace: "off",
    screenshot: "off",
    video: "off",
  },
});
