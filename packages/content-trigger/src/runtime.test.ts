import { expect, it, vi } from "vitest";
import handler, { RebuildController, type Env } from "./runtime";
import { createHmac } from "node:crypto";
function fixture() {
  const data = new Map<string, unknown>();
  let alarm: number | null = null;
  const storage = {
    async get<T>(key: string) {
      return data.get(key) as T | undefined;
    },
    async put<T>(key: string, value: T) {
      data.set(key, structuredClone(value));
    },
    async getAlarm() {
      return alarm;
    },
    async setAlarm(time: number) {
      alarm = time;
    },
  };
  const dispatch = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
  const env = {
    GHOST_WEBHOOK_SECRET: "s".repeat(32),
    GITHUB_ACTIONS_TOKEN: "fixture",
    GITHUB_REPOSITORY: "example/content",
    GITHUB_REF: "main",
  } as Env;
  const controller = new RebuildController(
    { storage, blockConcurrencyWhile: async (fn) => fn() },
    env,
    dispatch,
  );
  env.REBUILD = {
    idFromName: () => "content",
    get: () => ({ fetch: (request: Request) => controller.fetch(request) }),
  } as unknown as DurableObjectNamespace;
  return { env, controller, dispatch, storage };
}
function request(
  env: Env,
  body = JSON.stringify({ event: "post.published", post: { id: "fixture" } }),
  at = Date.now(),
) {
  const signature = createHmac("sha256", env.GHOST_WEBHOOK_SECRET)
    .update(body + at)
    .digest("hex");
  return new Request("https://trigger.example.org/webhook", {
    method: "POST",
    body,
    headers: { "X-Ghost-Signature": `sha256=${signature}, t=${at}` },
  });
}
it("authenticates raw bodies and rejects stale, tampered and oversized requests before enqueue", async () => {
  const { env, dispatch, storage } = fixture();
  expect((await handler.fetch(request(env, undefined, Date.now() - 600_000), env)).status).toBe(
    401,
  );
  const bad = request(env);
  bad.headers.set("X-Ghost-Signature", "invalid");
  expect((await handler.fetch(bad, env)).status).toBe(401);
  expect((await handler.fetch(request(env, "x".repeat(1_000_001)), env)).status).toBe(413);
  expect(
    (await handler.fetch(request(env, JSON.stringify({ event: "member.added" })), env)).status,
  ).toBe(200);
  expect(await storage.get("state")).toBeUndefined();
  expect(dispatch).not.toHaveBeenCalled();
});
it("coalesces signed events and deduplicates redelivery across reconstructed controllers", async () => {
  const { env, controller, dispatch, storage } = fixture();
  expect((await handler.fetch(request(env), env)).status).toBe(202);
  const firstAlarm = await storage.getAlarm();
  expect(await (await handler.fetch(request(env), env)).json()).toMatchObject({ duplicate: true });
  await handler.fetch(
    request(env, JSON.stringify({ event: "post.unpublished", post: { id: "fixture" } })),
    env,
  );
  expect(await storage.getAlarm()).toBe(firstAlarm);
  const recovered = new RebuildController(
    { storage, blockConcurrencyWhile: async (fn) => fn() },
    env,
    dispatch,
  );
  await recovered.alarm();
  await controller.alarm();
  expect(dispatch).toHaveBeenCalledTimes(1);
  const body = dispatch.mock.calls[0][1]?.body;
  if (typeof body !== "string") throw new Error("Expected string request body");
  const payload = JSON.parse(body);
  expect(payload.ref).toBe("main");
  expect(payload.inputs.source_event).toMatch(/^[a-f0-9]{64}$/);
  expect(JSON.stringify(payload)).not.toContain("fixture");
});
it("bounds dispatch retries and exposes only authenticated sanitized status", async () => {
  const { env, controller, dispatch } = fixture();
  dispatch.mockRejectedValue(new Error("private provider response"));
  await handler.fetch(request(env), env);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    for (let i = 0; i < 6; i++) await controller.alarm();
  } finally {
    warn.mockRestore();
  }
  expect(dispatch).toHaveBeenCalledTimes(5);
  expect((await handler.fetch(new Request("https://trigger.example.org/status"), env)).status).toBe(
    401,
  );
  const status = await handler.fetch(
    new Request("https://trigger.example.org/status", {
      headers: { Authorization: `Bearer ${env.GHOST_WEBHOOK_SECRET}` },
    }),
    env,
  );
  expect(await status.json()).toEqual({
    pending: false,
    attempts: 5,
    lastDispatch: null,
    failed: true,
  });
});

it("uses the platform fetch without a controller receiver", async () => {
  const { env, storage } = fixture();
  const platformFetch = vi.fn(function (this: unknown) {
    if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  vi.stubGlobal("fetch", platformFetch);
  try {
    const controller = new RebuildController(
      { storage, blockConcurrencyWhile: async (fn) => fn() },
      env,
    );
    await controller.fetch(
      new Request("https://internal/event", { method: "POST", body: "event-id" }),
    );
    await controller.alarm();
    expect(platformFetch).toHaveBeenCalledTimes(1);
    expect(await storage.get("state")).toMatchObject({
      pending: false,
      attempts: 1,
      failed: false,
      lastDispatch: expect.any(Number),
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
