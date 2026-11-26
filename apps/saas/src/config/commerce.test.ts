import type * as SiteConfigModule from "@sextant/site-config";
import { expect, test, vi } from "vitest";
import { commerceSchema } from "./commerce-schema";
import { alternateCommerce } from "../../../../tests/fixtures/commerce";
import { commerce } from "./commerce";
import { buildPlans, formatPlanPrice } from "./pricing";

test("alternate plans, billing intervals, zero-grant subscriptions and multiple packs are valid", () => {
  expect(commerceSchema.parse(alternateCommerce).products).toHaveLength(4);
});
test("invalid commercial units, duplicate identifiers and inconsistent entitlement mappings fail early", () => {
  const bad = (patch: object) => ({
    ...commerce,
    products: [{ ...commerce.products[0], ...patch }],
  });
  for (const patch of [
    { amountCents: 1.5 },
    { credits: -1 },
    { amountCents: Number.MAX_SAFE_INTEGER + 1 },
    { planId: "absent" },
    { interval: null },
    { interval: "week" },
    { currency: "jpy" },
    { priceEnv: "BETTER_AUTH_SECRET" },
    { mode: "payment" },
    { code: "free" },
  ])
    expect(commerceSchema.safeParse(bad(patch)).success).toBe(false);
  expect(
    commerceSchema.safeParse({
      ...commerce,
      products: [commerce.products[0], commerce.products[0]],
    }).success,
  ).toBe(false);
  expect(commerceSchema.safeParse({ ...commerce, plans: {} }).success).toBe(false);
});
test("pricing follows configured yearly terms and currency minor units", () => {
  const yearly = buildPlans({ "pro-yearly": "price_year" }).find((p) => p.id === "pro-yearly")!;
  expect(yearly).toMatchObject({
    interval: "year",
    priceCents: 19000,
    stripePriceId: "price_year",
  });
  expect(yearly.features[0]).toBe("12,000 credits per year");
  expect(formatPlanPrice({ ...yearly, priceCents: 1950, currency: "eur" })).toBe("€19.50");
});

vi.mock("./commerce", async () => ({
  commerce: (await import("../../../../tests/fixtures/template-commerce")).templateCommerce,
}));
vi.mock("@sextant/site-config", async (original) => ({
  ...(await original<typeof SiteConfigModule>()),
  capabilities: (
    await import("../../../../packages/site-config/src/capability-schema")
  ).presetCapabilities("full"),
}));
