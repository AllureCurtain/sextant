import { beforeEach, expect, test, vi } from "vitest";
import type { Env } from "./env";
const { runtime } = vi.hoisted(() => {
  const runtime: Partial<Env> = {};
  return { runtime };
});
vi.mock("./env", () => ({ getEnv: () => runtime }));
import { clientIp, rateLimit } from "./rate-limit";
beforeEach(() => {
  for (const key of Object.keys(runtime)) delete runtime[key as keyof Env];
  runtime.APP_ENV = "production";
  runtime.PUBLIC_SITE_URL = "https://app.example.test";
});
test("hosted requests fail closed for absent and rejected bindings without sensitive logging", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await rateLimit("private-user", 10)).toEqual({ status: 503, retryAfter: 60 });
  runtime.RATE_LIMIT_10 = {
    limit: vi.fn().mockRejectedValue(new Error("private-provider-payload")),
  };
  expect(await rateLimit("private-user", 10)).toEqual({ status: 503, retryAfter: 60 });
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/private/);
  log.mockRestore();
});
test("hosted policy uses its own binding and returns retry information", async () => {
  const limit = vi
    .fn()
    .mockResolvedValueOnce({ success: true })
    .mockResolvedValueOnce({ success: false });
  runtime.RATE_LIMIT_20 = { limit };
  expect(await rateLimit("user:ai:123", 20)).toBeNull();
  expect(await rateLimit("user:ai:123", 20)).toEqual({ status: 429, retryAfter: 60 });
  expect(limit.mock.calls).toEqual([[{ key: "user:ai:123" }], [{ key: "user:ai:123" }]]);
});
test("local counters enforce a window and expire it", async () => {
  runtime.APP_ENV = "test";
  runtime.PUBLIC_SITE_URL = "http://localhost:3100";
  vi.useFakeTimers();
  const key = crypto.randomUUID();
  expect(await rateLimit(key, 1)).toBeNull();
  expect(await rateLimit(key, 1)).toEqual({ status: 429, retryAfter: 60 });
  vi.advanceTimersByTime(60_000);
  expect(await rateLimit(key, 1)).toBeNull();
  vi.useRealTimers();
});
test("hosted development labels do not enable fallback and spoofed forwarded IPs are ignored", async () => {
  const request = new Request("https://app.example.test", {
    headers: { "x-forwarded-for": "spoofed" },
  });
  expect(clientIp(request, runtime as Env)).toBe("unknown");
  runtime.APP_ENV = "development";
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await rateLimit("x", 10)).toEqual({ status: 503, retryAfter: 60 });
  runtime.PUBLIC_SITE_URL = "http://localhost:3100";
  expect(clientIp(request, runtime as Env)).toBe("spoofed");
  log.mockRestore();
});
