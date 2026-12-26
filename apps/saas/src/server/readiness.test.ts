import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const env: Record<string, unknown> = {};
  return {
    env,
    health: vi.fn(),
  };
});

vi.mock("./env", () => ({ getEnv: () => mocks.env }));
vi.mock("./data", () => ({ getStore: () => ({ health: mocks.health }) }));
vi.mock("./data/context", () => ({ deferDataWork: vi.fn() }));

import { authorizedMonitor, checkDependency, readiness } from "./readiness";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.health.mockResolvedValue(undefined);
  mocks.env = {
    BUCKET: { head: vi.fn().mockResolvedValue(null) },
    KV: { get: vi.fn().mockResolvedValue(null) },
    JOBS: {},
  };
});

test("readiness distinguishes rejection and timeout without returning provider errors", async () => {
  expect(await checkDependency(async () => 1)).toBe("ok");
  expect(
    await checkDependency(async () => {
      throw new Error("private-connection");
    }),
  ).toBe("failed");
  expect(await checkDependency(() => new Promise(() => {}), 5)).toBe("timeout");
});

test("monitoring requires an exact bearer credential", () => {
  const token = "a".repeat(40);
  expect(
    authorizedMonitor(
      new Request("https://app.example.test", { headers: { Authorization: `Bearer ${token}` } }),
      token,
    ),
  ).toBe(true);
  for (const value of ["", `Bearer ${token}x`, `bearer ${token}`, `Bearer ${"b".repeat(40)}`])
    expect(
      authorizedMonitor(
        new Request("https://app.example.test", { headers: { Authorization: value } }),
        token,
      ),
    ).toBe(false);
});

test("readiness reports billing configured for both Stripe and Creem MoR deployments", async () => {
  Object.assign(mocks.env, {
    PAYMENT_PROVIDER: "creem",
    CREEM_MODE: "test",
    CREEM_API_KEY: "creem_test_1234567890",
    CREEM_WEBHOOK_SECRET: "whsec_creem_1234567890abcdef",
  });
  const creemReport = await readiness();
  expect(creemReport.ready).toBe(true);
  expect(creemReport.features.billing).toBe("configured");

  Object.assign(mocks.env, {
    PAYMENT_PROVIDER: "stripe",
    STRIPE_MODE: "test",
    STRIPE_SECRET_KEY: "sk_test_1234567890",
    STRIPE_WEBHOOK_SECRET: "whsec_1234567890abcdef",
  });
  const stripeReport = await readiness();
  expect(stripeReport.features.billing).toBe("configured");
});
