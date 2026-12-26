import { beforeEach, expect, test, vi } from "vitest";

const { env, store, provider } = vi.hoisted(() => {
  const env: Record<string, string> = {};
  return {
    env,
    store: vi.fn(),
    provider: vi.fn(),
  };
});
vi.mock("../env", () => ({ getEnv: () => env }));
vi.mock("../data", () => ({ getStore: store }));
vi.mock("./index", () => ({ getProvider: provider }));
vi.mock("./catalog", () => ({ getCatalog: vi.fn() }));
vi.mock("../entitlements", () => ({ getOrCreateEntitlement: vi.fn() }));
import { createOrderCheckout } from "./orders";

beforeEach(() => {
  vi.resetAllMocks();
  for (const key of Object.keys(env)) delete env[key];
  Object.assign(env, {
    APP_ENV: "production",
    STRIPE_MODE: "test",
    STRIPE_SECRET_KEY: "sk_test_fixture",
    STRIPE_WEBHOOK_SECRET: "whsec_fixture",
    PUBLIC_SITE_URL: "https://app.example.test",
  });
});

test.each([
  { STRIPE_WEBHOOK_SECRET: "" },
  { STRIPE_SECRET_KEY: "" },
  { STRIPE_SECRET_KEY: "sk_live_fixture" },
  { PAYMENT_PROVIDER: "none" },
  { PAYMENT_PROVIDER: "unknown" },
])("incomplete configuration cannot create an order or contact a provider: %j", async (patch) => {
  Object.assign(env, patch);
  await expect(
    createOrderCheckout(
      { id: "owner", name: "Fixture", email: "fixture@example.test" },
      "credit-pack",
      crypto.randomUUID(),
      "request",
    ),
  ).rejects.toThrow("Checkout configuration unavailable");
  expect(store).not.toHaveBeenCalled();
  expect(provider).not.toHaveBeenCalled();
});
