import type * as SiteConfigModule from "@sextant/site-config";
import { expect, test, vi } from "vitest";
vi.mock("../env", () => ({ getEnv: () => ({}) }));
import { catalogPrices, getCatalog } from "./catalog";
test("price mapping validates configured names, unique IDs and unavailable products", async () => {
  expect(catalogPrices({ STRIPE_PRO_YEARLY_PRICE_ID: "price_annual" })["pro-yearly"]).toBe(
    "price_annual",
  );
  expect(() => catalogPrices({ STRIPE_PRICE_ID: "not_a_price" })).toThrow();
  expect(() =>
    catalogPrices({ STRIPE_PRICE_ID: "price_same", STRIPE_PRO_YEARLY_PRICE_ID: "price_same" }),
  ).toThrow();
  const products = await getCatalog();
  expect(products.every((p) => p.stripePriceId === null)).toBe(true);

  // Direct domestic providers (Alipay / WeChat Pay) disable subscription slots and only activate CNY credit packs.
  const alipayPrices = catalogPrices({ PAYMENT_PROVIDER: "alipay" });
  expect(alipayPrices.pro).toBeNull();
  expect(alipayPrices["pro-yearly"]).toBeNull();
  expect(alipayPrices["credit-pack"]).toBeNull(); // default fixture uses USD/EUR, not CNY
});

vi.mock("../../config/commerce", async () => ({
  commerce: (await import("../../../../../tests/fixtures/template-commerce")).templateCommerce,
}));
vi.mock("@sextant/site-config", async (original) => ({
  ...(await original<typeof SiteConfigModule>()),
  capabilities: (
    await import("../../../../../packages/site-config/src/capability-schema")
  ).presetCapabilities("full"),
}));
