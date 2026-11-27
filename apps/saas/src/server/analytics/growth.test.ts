import { afterEach, beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  env: {
    POSTHOG_ENABLED: "true",
    POSTHOG_PROJECT_TOKEN: "phc_fixture_token",
    POSTHOG_HOST: "https://analytics.example.test",
  },
  deferred: [] as Promise<unknown>[],
  preference: { granted: true, updatedAt: Date.now(), campaign: "guide-one" },
}));
vi.mock("../env", () => ({ getEnv: () => state.env }));
vi.mock("../data", () => ({
  getStore: () => ({
    analytics: {
      preference: async () => state.preference,
      claimEvent: async () => true,
      setPreference: async () => {},
    },
  }),
}));
vi.mock("../data/context", () => ({
  deferDataWork: (work: Promise<unknown>) => {
    state.deferred.push(work);
  },
}));
import { recordGrowth, recordSignup, consentFromCookie } from "./growth";
beforeEach(() => {
  state.deferred = [];
  state.env.POSTHOG_ENABLED = "true";
  state.preference.granted = true;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("retries a failed receiver with identical IDs without throwing", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValue(new Response("ok"));
  vi.stubGlobal("fetch", fetcher);
  await recordGrowth("test-user", "payment.succeeded", "payment:pi_one", {
    amount_cents: 900,
    currency: "usd",
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
  const first = JSON.parse(fetcher.mock.calls[0][1].body);
  expect(first).toEqual(JSON.parse(fetcher.mock.calls[1][1].body));
  expect(first).toMatchObject({
    event: "payment.succeeded",
    distinct_id: "user:test-user",
    properties: { amount_cents: 900, campaign: "guide-one" },
  });
});
it("sends nothing when disabled, declined or revoked during retry", async () => {
  const fetcher = vi.fn().mockImplementation(async () => {
    state.preference.granted = false;
    return new Response("", { status: 503 });
  });
  vi.stubGlobal("fetch", fetcher);
  state.env.POSTHOG_ENABLED = "false";
  await recordGrowth("u", "user.signed_up", "signup:u");
  expect(fetcher).not.toHaveBeenCalled();
  state.env.POSTHOG_ENABLED = "true";
  state.preference.granted = false;
  await recordGrowth("u", "user.signed_up", "signup:u");
  expect(fetcher).not.toHaveBeenCalled();
  state.preference.granted = true;
  await recordGrowth("u", "user.signed_up", "signup:u");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("validates consent cookies without forwarding arbitrary values", () => {
  const id = crypto.randomUUID();
  const cookie = `sextant_growth=${encodeURIComponent(JSON.stringify({ granted: true, id, at: Date.now(), campaign: "guide-one", email: "private" }))}`;
  expect(consentFromCookie(cookie)).toEqual({ id, campaign: "guide-one" });
  expect(consentFromCookie("sextant_growth=invalid")).toBeNull();
  expect(
    consentFromCookie(
      `sextant_growth=${encodeURIComponent(JSON.stringify({ granted: true, id, at: 0 }))}`,
    ),
  ).toBeNull();
});

it("timestamps signup before a slow identity delivery so ordered funnels retain activation", async () => {
  const startedAt = Date.now();
  let now = startedAt;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  const fetcher = vi.fn().mockImplementation(async () => {
    now += 5000;
    return new Response("ok");
  });
  vi.stubGlobal("fetch", fetcher);
  const cookie = `sextant_growth=${encodeURIComponent(JSON.stringify({ granted: true, id: crypto.randomUUID(), at: startedAt }))}`;
  await recordSignup("new-user", cookie);
  await Promise.all(state.deferred);
  const payloads = fetcher.mock.calls.map((call) => JSON.parse(call[1].body));
  expect(payloads.map((payload) => payload.event)).toEqual(["$identify", "user.signed_up"]);
  expect(payloads[1].timestamp).toBe(new Date(startedAt).toISOString());
  expect(payloads[0].timestamp).toBe(payloads[1].timestamp);
});
