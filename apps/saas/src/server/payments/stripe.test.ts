import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  retrieve: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  price: vi.fn(),
  env: {
    STRIPE_MODE: "test",
    APP_ENV: "production",
    STRIPE_SECRET_KEY: "sk_test_fixture",
    PUBLIC_SITE_URL: "https://app.example.test",
  },
}));
vi.mock("../env", () => ({
  getEnv: () => mocks.env,
}));
vi.mock("stripe", () => ({
  default: class {
    checkout = { sessions: mocks };
    prices = { retrieve: mocks.price };
  },
}));

import { stripeProvider } from "./stripe";

const request = { orderId: "order", userId: "owner", customerId: "cus_owner", sessionId: null };
const session = () => ({
  id: "cs_owned",
  livemode: false,
  status: "expired",
  url: null,
  customer: "cus_owner",
  metadata: {
    orderId: "order",
    userId: "owner",
    application: "sextant",
    origin: "https://app.example.test",
  },
});
beforeEach(() => {
  vi.resetAllMocks();
  mocks.env.STRIPE_MODE = "test";
  mocks.env.STRIPE_SECRET_KEY = "sk_test_fixture";
});

test("lost acknowledgement searches all pages until it finds the owned session", async () => {
  mocks.list
    .mockResolvedValueOnce({ data: [{ id: "cs_other", metadata: {} }], has_more: true })
    .mockResolvedValueOnce({ data: [session()], has_more: false });
  expect(await stripeProvider.inspectCheckout(request)).toEqual({ status: "expired", url: null });
  expect(mocks.list.mock.calls).toEqual([
    [{ customer: "cus_owner", limit: 100 }],
    [{ customer: "cus_owner", limit: 100, starting_after: "cs_other" }],
  ]);
});

test("only exhausted history can confirm that a checkout was never created", async () => {
  mocks.list.mockResolvedValue({ data: [], has_more: false });
  expect(await stripeProvider.inspectCheckout(request)).toBeNull();
  mocks.list.mockResolvedValue({ data: [], has_more: true });
  await expect(stripeProvider.inspectCheckout(request)).rejects.toThrow("reconciliation");
});

test("history is bounded and incomplete lookup never releases a reservation", async () => {
  mocks.list.mockResolvedValue({ data: [{ id: "cs_other", metadata: {} }], has_more: true });
  await expect(stripeProvider.inspectCheckout(request)).rejects.toThrow("reconciliation");
  expect(mocks.list).toHaveBeenCalledTimes(10);
});

test("provider lookup failures remain failures rather than absent sessions", async () => {
  mocks.list.mockRejectedValue(new Error("unavailable"));
  await expect(stripeProvider.inspectCheckout(request)).rejects.toThrow("unavailable");
  mocks.retrieve.mockRejectedValue(new Error("unavailable"));
  await expect(
    stripeProvider.inspectCheckout({ ...request, sessionId: "cs_owned" }),
  ).rejects.toThrow("unavailable");
});

test.each([
  { livemode: true },
  { customer: "cus_someone_else" },
  { metadata: { ...session().metadata, orderId: "other" } },
  { metadata: { ...session().metadata, userId: "other" } },
  { metadata: { ...session().metadata, origin: "https://other.example.test" } },
  { metadata: { ...session().metadata, application: "other" } },
  { status: null },
  { status: "unknown" },
])("rejects unsafe recovered checkout: %j", async (patch) => {
  mocks.retrieve.mockResolvedValue({ ...session(), ...patch });
  await expect(
    stripeProvider.inspectCheckout({ ...request, sessionId: "cs_owned" }),
  ).rejects.toThrow();
  expect(mocks.list).not.toHaveBeenCalled();
});

test.each(["open", "complete", "expired"])("accepts canonical %s state", async (status) => {
  mocks.retrieve.mockResolvedValue({ ...session(), status, customer: { id: "cus_owner" } });
  expect(await stripeProvider.inspectCheckout({ ...request, sessionId: "cs_owned" })).toEqual({
    status,
    url: null,
  });
});

test("new checkout pins expiry while legacy retries preserve original creation parameters", async () => {
  mocks.price.mockResolvedValue({
    livemode: false,
    active: true,
    currency: "usd",
    unit_amount: 1900,
    recurring: { interval: "month", interval_count: 1 },
  });
  mocks.create.mockResolvedValue({ ...session(), url: "https://checkout.example.test" });
  const params = {
    orderId: "order",
    userId: "owner",
    customerId: "cus_owner",
    priceId: "price_pro",
    mode: "subscription" as const,
    amountCents: 1900,
    currency: "usd",
    successUrl: "https://app.example.test/success",
    cancelUrl: "https://app.example.test/cancel",
  };
  await stripeProvider.createCheckout({ ...params, expiresAt: 1800000000 });
  expect(mocks.create.mock.calls[0][0].expires_at).toBe(1800000000);
  expect(mocks.create.mock.calls[0][1]).toEqual({ idempotencyKey: "checkout:order" });
  await stripeProvider.createCheckout(params);
  expect(mocks.create.mock.calls[1][0]).not.toHaveProperty("expires_at");
});

test("production live mode accepts matched canonical resources and rejects test resources", async () => {
  mocks.env.STRIPE_MODE = "live";
  mocks.env.STRIPE_SECRET_KEY = "sk_live_fixture";
  mocks.retrieve.mockResolvedValue({ ...session(), livemode: true });
  await expect(
    stripeProvider.inspectCheckout({ ...request, sessionId: "cs_owned" }),
  ).resolves.toMatchObject({ status: "expired" });
  mocks.retrieve.mockResolvedValue(session());
  await expect(
    stripeProvider.inspectCheckout({ ...request, sessionId: "cs_owned" }),
  ).rejects.toThrow("mode");
});

test("promotion codes and one-time invoice creation follow explicit environment flags", async () => {
  Object.assign(mocks.env, {
    STRIPE_ALLOW_PROMOTION_CODES: "true",
    STRIPE_INVOICE_CREATION: "true",
  });
  mocks.price.mockResolvedValue({
    livemode: false,
    active: true,
    currency: "usd",
    unit_amount: 900,
    recurring: null,
  });
  mocks.create.mockResolvedValue({ ...session(), url: "https://checkout.example.test" });
  await stripeProvider.createCheckout({
    orderId: "order_pack",
    userId: "owner",
    customerId: "cus_owner",
    priceId: "price_pack",
    mode: "payment",
    amountCents: 900,
    currency: "usd",
    successUrl: "https://app.example.test/success",
    cancelUrl: "https://app.example.test/cancel",
  });
  expect(mocks.create.mock.calls[0][0].allow_promotion_codes).toBe(true);
  expect(mocks.create.mock.calls[0][0].invoice_creation).toEqual({ enabled: true });
  delete (mocks.env as Record<string, unknown>).STRIPE_ALLOW_PROMOTION_CODES;
  delete (mocks.env as Record<string, unknown>).STRIPE_INVOICE_CREATION;
});
