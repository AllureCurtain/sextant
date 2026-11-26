import { expect, test } from "vitest";
import { assertStripeMode, stripeConfigured, stripeMode } from "./config";
const base = { STRIPE_SECRET_KEY: "sk_test_fixture", PUBLIC_SITE_URL: "https://app.example.test" };

test("test remains default and live keys cannot opt a deployment into billing", () => {
  expect(stripeMode(base)).toBe("test");
  expect(stripeMode({ ...base, STRIPE_SECRET_KEY: "rk_test_fixture" })).toBe("test");
  expect(stripeConfigured({ ...base, STRIPE_SECRET_KEY: "sk_live_fixture" })).toBe(false);
  expect(stripeConfigured({ ...base, STRIPE_MODE: "invalid" })).toBe(false);
  expect(stripeConfigured({ ...base, STRIPE_SECRET_KEY: "" })).toBe(false);
});
test("live requires explicit production mode and matched credentials", () => {
  const live = {
    ...base,
    APP_ENV: "production",
    STRIPE_MODE: "live",
    STRIPE_SECRET_KEY: "sk_live_fixture",
  };
  expect(stripeMode(live)).toBe("live");
  expect(stripeMode({ ...live, STRIPE_SECRET_KEY: "rk_live_fixture" })).toBe("live");
  for (const APP_ENV of [undefined, "test", "development", "staging"])
    expect(() => stripeMode({ ...live, APP_ENV })).toThrow();
  for (const PUBLIC_SITE_URL of ["http://app.example.test", "https://localhost", "invalid"])
    expect(() => stripeMode({ ...live, PUBLIC_SITE_URL })).toThrow();
  expect(() => stripeMode({ ...live, STRIPE_API_BASE_URL: "http://127.0.0.1:3400" })).toThrow();
  expect(() => stripeMode({ ...live, STRIPE_SECRET_KEY: "sk_test_fixture" })).toThrow();
  expect(() => assertStripeMode({ livemode: false }, live)).toThrow();
  expect(() => assertStripeMode({ livemode: true }, live)).not.toThrow();
  expect(() => assertStripeMode({ livemode: true }, base)).toThrow();
});

test("disabled payment deployment does not reactivate preserved Stripe credentials", () => {
  expect(stripeConfigured({ ...base, PAYMENT_PROVIDER: "none" })).toBe(false);
});
