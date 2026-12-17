import { expect, test, vi } from "vitest";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mailRunEvidence, mailTestEvidence, recordMailboxTimeout } from "./mail-test-evidence.mjs";
import { mailbox } from "../tests/auth/helpers";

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

test("mail run summaries retain bounded mailbox timeout evidence without private values", () => {
  const directory = mkdtempSync(join(tmpdir(), "sextant-mail-evidence-"));
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    writeFileSync(
      join(directory, "worker.log"),
      JSON.stringify({ event: "job_delivered", to: "private@example.test" }) + "\n",
      { mode: 0o600 },
    );
    recordMailboxTimeout(directory, {
      kind: "reset",
      requestStatus: 200,
      recipient: "private@example.test",
      outbox: [
        {
          status: "processing",
          attempts: 2,
          ageMs: 1500,
          url: "https://app.test/reset?token=secret",
        },
        { status: "unknown", attempts: 2, ageMs: 1500 },
        { status: "failed", attempts: 7, ageMs: 1500 },
      ],
    });
    recordMailboxTimeout(directory, {
      kind: "reset",
      requestStatus: 200,
      outbox: [],
      token: "secret",
    });
    recordMailboxTimeout(directory, {
      kind: "private@example.test",
      requestStatus: 200,
      outbox: [],
    });
    appendFileSync(join(directory, "mailbox-timeouts.jsonl"), "{partial record\n");

    const evidence = mailRunEvidence(directory);
    expect(evidence).toEqual({
      events: { job_delivered: 1 },
      statuses: {},
      timeouts: [
        {
          kind: "reset",
          requestStatus: 200,
          outbox: [{ status: "processing", attempts: 2, ageMs: 1500 }],
        },
        { kind: "reset", requestStatus: 200, outbox: [] },
      ],
    });
    expect(JSON.stringify(evidence)).not.toMatch(/private|secret|token|recipient|url/);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/private|secret|token|recipient|url/);
  } finally {
    log.mockRestore();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("mailbox timeouts follow matched jobs after payload removal", async () => {
  const runDirectory = mkdtempSync(join(tmpdir(), "sextant-mailbox-timeout-"));
  const blobs = join(runDirectory, "state/v3/r2/fixture/blobs");
  const jobId = "711c0d38-4916-4f5c-8a73-eae31f37811b";
  const unrelatedJobId = "7bc90ec5-62e2-44b6-86ee-0ebfc301f99a";
  const jobPath = join(blobs, `${jobId}.json`);
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  mkdirSync(blobs, { recursive: true });
  vi.stubEnv("SEXTANT_TEST_RUN", runDirectory);
  vi.stubEnv("SEXTANT_AUTH_TEST", "email");
  vi.useFakeTimers();
  vi.setSystemTime(10_000);
  try {
    writeFileSync(
      jobPath,
      JSON.stringify({
        id: jobId,
        status: "processing",
        attempts: 1,
        createdAt: 8_000,
        mail: { to: "private@example.test", subject: "Reset your password" },
      }),
    );
    writeFileSync(
      join(blobs, `${unrelatedJobId}.json`),
      JSON.stringify({
        id: unrelatedJobId,
        status: "pending",
        attempts: 0,
        createdAt: 9_000,
        mail: { to: "other@example.test", subject: "Reset your password" },
      }),
    );

    const timeout = expect(
      mailbox("private@example.test", "Reset your password", 200),
    ).rejects.toThrow("Expected private mailbox message was not written");
    setTimeout(() => {
      writeFileSync(
        jobPath,
        JSON.stringify({
          id: jobId,
          status: "sent",
          attempts: 1,
          createdAt: 8_000,
        }),
      );
    }, 50);

    await vi.advanceTimersByTimeAsync(10_000);
    await timeout;

    const evidence = mailRunEvidence(runDirectory);
    expect(evidence.timeouts).toEqual([
      {
        kind: "reset",
        requestStatus: 200,
        outbox: [{ status: "sent", attempts: 1, ageMs: 12_000 }],
      },
    ]);
    expect(JSON.stringify(evidence)).not.toMatch(/private|other@example|recipient|subject|url/);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(
      /private|other@example|recipient|subject|url/,
    );
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    log.mockRestore();
    rmSync(runDirectory, { recursive: true, force: true });
  }
});
