import type * as SiteConfigModule from "@sextant/site-config";
import { expect, test, vi } from "vitest";
import { PRODUCTS, refundCredits } from "./products";
import { checkoutRequestSchema } from "../server/api";

test("catalogue uses USD integer minor units with the advertised credit grants", () => {
  expect(PRODUCTS.pro).toMatchObject({ amountCents: 1900, credits: 1000, mode: "subscription" });
  expect(PRODUCTS["credit-pack"]).toMatchObject({
    amountCents: 900,
    credits: 100,
    mode: "payment",
  });
  expect(
    Object.values(PRODUCTS).every(
      (item) => Number.isSafeInteger(item.amountCents) && Number.isSafeInteger(item.credits),
    ),
  ).toBe(true);
});
test.each([
  [0, 0],
  [1, 0],
  [9, 1],
  [450, 50],
  [899, 99],
  [900, 100],
])("cumulative refund of %i cents reverses %i credits", (cents, credits) => {
  expect(refundCredits(100, cents, 900)).toBe(credits);
});
test("refund arithmetic rejects invalid integer units", () => {
  for (const amount of [-1, 0.5, 901, Infinity])
    expect(() => refundCredits(100, amount, 900)).toThrow();
});
test("checkout accepts only known product codes; client price, amount and mode cannot override policy", () => {
  expect(checkoutRequestSchema.safeParse({ productCode: "credit-pack" }).success).toBe(true);
  for (const body of [
    { priceId: "price_arbitrary" },
    { productCode: "unknown" },
    { productCode: "pro", amount: 1 },
    { productCode: "pro", mode: "payment" },
  ])
    expect(checkoutRequestSchema.safeParse(body).success).toBe(false);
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
