import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const { env } = vi.hoisted(() => {
  const env: Record<string, string> = {};
  return { env };
});
vi.mock("./env", () => ({ getEnv: () => env }));
import { getProvider } from "./payments";
import { mailProvider } from "./email-delivery";
import { newsletterConfig, synchronizeNewsletter } from "./newsletter/providers";
import { getAnalytics } from "./analytics";
import { paymentAlertConfig } from "./payment-alerts/providers";

beforeEach(() => {
  for (const key of Object.keys(env)) delete env[key];
  Object.assign(
    env,
    parseEnv(readFileSync(new URL("../../.dev.vars.example", import.meta.url), "utf8")),
  );
});
afterEach(() => vi.restoreAllMocks());

test("copying the environment example selects the documented providers without a remote newsletter call", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(getProvider().name).toBe("stripe");
  expect(mailProvider()).toBe("resend");
  const newsletter = await newsletterConfig(env);
  expect(newsletter).toEqual({ provider: "local", target: "local" });
  const fetcher = vi.fn();
  expect(await synchronizeNewsletter(newsletter, "fixture@example.test", true, fetcher)).toBe(
    "saved",
  );
  expect(fetcher).not.toHaveBeenCalled();
  expect(getAnalytics()).toBe(getAnalytics("cloudflare"));
  expect(warn).not.toHaveBeenCalled();
  env.PAYMENT_ALERT_PROVIDER = "";
  expect(paymentAlertConfig(env)).toBeNull();
});

test("explicit disabling and unsupported state-changing providers never select another service", async () => {
  for (const value of ["none", "unknown", " "]) {
    env.PAYMENT_PROVIDER = value;
    expect(() => getProvider()).toThrow("Unknown payment provider");
  }
  for (const value of ["test", "cloudflare", "resend"]) {
    env.EMAIL_PROVIDER = value;
    expect(mailProvider()).toBe(value);
  }
  env.EMAIL_PROVIDER = "unknown";
  expect(() => mailProvider()).toThrow("Invalid email provider");
  await expect(newsletterConfig({ NEWSLETTER_PROVIDER: "unknown" })).rejects.toThrow();
  expect(() => paymentAlertConfig({ PAYMENT_ALERT_PROVIDER: "unknown" })).toThrow();
});
