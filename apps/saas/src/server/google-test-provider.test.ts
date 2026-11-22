import { expect, test } from "vitest";
import { googleTestPlugins } from "./google-test-provider";
import type { Env } from "./env";

const fixture = {
  APP_ENV: "test",
  PUBLIC_SITE_URL: "http://localhost:3100",
  GOOGLE_OAUTH_TEST_BASE_URL: "http://127.0.0.1:3401",
  GOOGLE_CLIENT_ID: "test-client",
  GOOGLE_CLIENT_SECRET: "test-secret",
} as Env;
test("default Google configuration adds no controlled provider", () => {
  expect(googleTestPlugins({ ...fixture, GOOGLE_OAUTH_TEST_BASE_URL: undefined })).toEqual([]);
});
test.each([
  { APP_ENV: "staging" },
  { APP_ENV: "production" },
  { PUBLIC_SITE_URL: "https://hosted.example" },
  { GOOGLE_OAUTH_TEST_BASE_URL: "https://foreign.example" },
  { GOOGLE_OAUTH_TEST_BASE_URL: "http://user:password@localhost:3401" },
])("controlled provider rejects a non-local test environment", (patch) => {
  expect(() => googleTestPlugins({ ...fixture, ...patch })).toThrow("loopback test environment");
});
