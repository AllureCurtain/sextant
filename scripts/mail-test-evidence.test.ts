import { expect, test } from "vitest";
import { mailTestEvidence } from "./mail-test-evidence.mjs";

test("mail evidence retains fixed delivery stages but excludes private log content", () => {
  const lines = [
    JSON.stringify({
      event: "job_delivered",
      to: "private@example.test",
      url: "https://app.test/reset?token=secret",
    }),
    JSON.stringify({ event: "job_retry", body: "private" }),
    JSON.stringify({ event: "email_enqueue_failed", error: "secret" }),
    JSON.stringify({ event: "private@example.test", status: 200 }),
    JSON.stringify({ path: "/api/auth/*", status: 429, cookie: "secret" }),
    JSON.stringify({ path: "/api/auth/reset/secret", status: 400 }),
    "private raw log",
  ].join("\n");
  expect(mailTestEvidence(lines)).toEqual({
    events: { job_delivered: 1, job_retry: 1, email_enqueue_failed: 1 },
    statuses: { 429: 1 },
  });
  expect(JSON.stringify(mailTestEvidence(lines))).not.toMatch(/private|secret|token|cookie/);
});
