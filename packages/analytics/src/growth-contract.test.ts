import { expect, it } from "vitest";
import { growthProperties, growthUuid, posthogOrigin } from "./growth-contract";
it("drops unknown fields, private URLs and unsafe dimensions", () => {
  expect(
    growthProperties({
      path: "/reset?token=secret",
      campaign: "person@example.org",
      amount_cents: 0.5,
      currency: "USD",
      ...{ prompt: "private", email: "private" },
    }),
  ).toEqual({ contract_version: 1, $geoip_disable: true, currency: "USD" });
  expect(
    growthProperties({
      path: "/pricing",
      amount_cents: 900,
      product: "pro",
      campaign: "guide-one",
    }),
  ).toMatchObject({ path: "/pricing", amount_cents: 900, product: "pro", campaign: "guide-one" });
  expect(() => posthogOrigin("https://u:p@posthog.example.org")).toThrow();
  expect(() => posthogOrigin("http://posthog.example.org")).toThrow();
});
it("uses a deterministic UUID for duplicate settlement delivery", async () => {
  expect(await growthUuid("payment:pi_one")).toBe(await growthUuid("payment:pi_one"));
  expect(await growthUuid("payment:pi_two")).not.toBe(await growthUuid("payment:pi_one"));
});

it("only accepts bare site origins for production and acceptance separation", () => {
  expect(growthProperties({ site_origin: "https://guides.example.org" })).toMatchObject({
    site_origin: "https://guides.example.org",
  });
  for (const site_origin of [
    "https://example.org/?token=private",
    "https://name:secret@example.org",
    "data:text/plain,private",
    "https://example.org/#private",
  ])
    expect(growthProperties({ site_origin })).not.toHaveProperty("site_origin");
});
