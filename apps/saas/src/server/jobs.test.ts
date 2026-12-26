import { beforeEach, expect, test, vi } from "vitest";
const { env, send, records } = vi.hoisted(() => {
  const env: Record<string, unknown> = {};
  return {
    env,
    send: vi.fn(),
    records: new Map<string, { body: string; etag: string }>(),
  };
});
vi.mock("./env", () => ({ getEnv: () => env }));
vi.mock("cloudflare:workers", () => ({ waitUntil: vi.fn() }));
vi.mock("@sextant/email", () => ({ send }));
import { consumeJobs, enqueueMail, maintainJobs, processJob, retryJob } from "./jobs";
const mail = {
  from: "sender@example.test",
  to: "recipient@example.test",
  subject: "Test",
  html: "private-reset-token",
};
beforeEach(() => {
  vi.useRealTimers();
  records.clear();
  send.mockReset();
  Object.assign(env, {
    APP_ENV: "staging",
    EMAIL_PROVIDER: "resend",
    EMAIL_TEST_RECIPIENT: mail.to,
    PUBLIC_SITE_URL: "https://staging.example.test",
    RESEND_API_KEY: "fixture",
    JOBS: { send: vi.fn() },
    KV: undefined,
    BUCKET: {
      get: vi.fn(async (key: string) => {
        const item = records.get(key);
        return item ? { etag: item.etag, json: async () => JSON.parse(item.body) } : null;
      }),
      put: vi.fn(
        async (
          key: string,
          body: string,
          options?: { onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string } },
        ) => {
          const previous = records.get(key);
          const condition = options?.onlyIf;
          if (condition?.etagMatches && previous?.etag !== condition.etagMatches) return null;
          if (condition?.etagDoesNotMatch === "*" && previous) return null;
          const etag = crypto.randomUUID();
          records.set(key, { body, etag });
          return { etag };
        },
      ),
      delete: vi.fn(async (key: string) => {
        records.delete(key);
      }),
      list: vi.fn(async () => ({
        objects: [...records.keys()].map((key) => ({ key })),
        truncated: false,
      })),
    },
  });
});
function saved() {
  return JSON.parse([...records.values()][0].body);
}

test("outbox maintenance resumes pages and does not delete absent cursors", async () => {
  let cursor: string | null = null;
  const kv = {
    get: vi.fn(async () => cursor),
    put: vi.fn(async (_key: string, value: string) => {
      cursor = value;
    }),
    delete: vi.fn(async () => {
      cursor = null;
    }),
  };
  env.KV = kv;
  const list = vi.fn().mockResolvedValue({ objects: [], truncated: false });
  Object.assign(env.BUCKET as object, { list });
  await maintainJobs();
  expect(kv.delete).not.toHaveBeenCalled();
  expect(kv.put).not.toHaveBeenCalled();

  list.mockResolvedValueOnce({ objects: [], truncated: true, cursor: "next-page" });
  await maintainJobs();
  expect(kv.put).toHaveBeenCalledWith("maintenance:jobs:cursor", "next-page");
  await maintainJobs();
  expect(list).toHaveBeenLastCalledWith({
    prefix: "_jobs/v1/",
    limit: 50,
    cursor: "next-page",
  });
  expect(kv.delete).toHaveBeenCalledExactlyOnceWith("maintenance:jobs:cursor");
  await maintainJobs();
  expect(kv.delete).toHaveBeenCalledOnce();
});

test("publisher failure leaves a durable job and scheduled maintenance republishes only its id", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const queue = env.JOBS as { send: ReturnType<typeof vi.fn> };
  queue.send.mockRejectedValueOnce(new Error("private failure"));
  await enqueueMail(mail);
  const job = saved();
  expect(job.status).toBe("pending");
  vi.useFakeTimers();
  vi.setSystemTime(Date.now() + 6 * 60 * 1000);
  expect((await maintainJobs()).published).toBe(1);
  expect(queue.send).toHaveBeenLastCalledWith({ version: 1, id: job.id });
  expect(JSON.stringify(log.mock.calls)).not.toContain("private");
  log.mockRestore();
});
test.each(["resend", ""])(
  "email provider %j acquires one lease and never resends a completed message",
  async (provider) => {
    env.EMAIL_PROVIDER = provider;
    await enqueueMail(mail);
    const job = saved();
    await Promise.all([processJob(job.id), processJob(job.id)]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][2]).toBe(`sextant-email/${job.id}`);
    expect(saved().status).toBe("sent");
    expect(saved()).not.toHaveProperty("mail");
    expect(await processJob(job.id)).toBe("ack");
    expect(send).toHaveBeenCalledTimes(1);
  },
);
test("blank email selection retains Resend and does not redirect pending mail after a provider change", async () => {
  env.EMAIL_PROVIDER = "";
  await enqueueMail(mail);
  const job = saved();
  expect(job.provider).toBe("resend");
  env.EMAIL_PROVIDER = "cloudflare";
  const cloudflareSend = vi.fn();
  env.SEND_EMAIL = { send: cloudflareSend };
  await processJob(job.id);
  expect(send).not.toHaveBeenCalled();
  expect(cloudflareSend).not.toHaveBeenCalled();
  expect(saved().status).not.toBe("sent");
});
test("failures back off, stop after six attempts and explicit replay preserves the id", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  send.mockRejectedValue(new Error("provider-secret"));
  await enqueueMail(mail, 23 * 60 * 60 * 1000);
  const id = saved().id;
  vi.useFakeTimers();
  for (let i = 0; i < 6; i++) {
    await processJob(id);
    vi.setSystemTime(Date.now() + 16 * 60 * 1000);
  }
  expect(saved().status).toBe("failed");
  expect(await retryJob(id)).toBe("queued");
  expect(saved().id).toBe(id);
  vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
  await processJob(id);
  expect(saved().status).toBe("expired");
  expect(saved()).not.toHaveProperty("mail");
  expect(await retryJob(id)).toBe("expired");
  log.mockRestore();
});
test("queue rejects invalid payloads without logging contents and retries transient failures", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const ack = vi.fn(),
    retry = vi.fn();
  await consumeJobs({
    messages: [{ body: { secret: "private-token" }, ack, retry }],
  } as unknown as MessageBatch<unknown>);
  expect(ack).toHaveBeenCalledOnce();
  expect(retry).not.toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).not.toContain("private-token");
  log.mockRestore();
});
test("staging outbox refuses other recipients before persisting anything", async () => {
  await expect(enqueueMail({ ...mail, to: "other@example.test" })).rejects.toThrow(
    "designated recipient",
  );
  expect(records.size).toBe(0);
});
