import type * as SiteConfigModule from "@sextant/site-config";
import { expect, test, vi } from "vitest";
import { PLAN_ENTITLEMENTS, planLimits, SIGNUP_CREDITS } from "./entitlements";
import { buildPlans } from "./pricing";

test("only known active/trialing plans grant paid allocations", () => {
  for (const status of ["active", "trialing"])
    expect(planLimits({ plan: "pro", status })).toEqual(PLAN_ENTITLEMENTS.pro);
  for (const status of ["free", "past_due", "canceled", "unpaid", "incomplete", "paused"])
    expect(planLimits({ plan: "pro", status })).toEqual(PLAN_ENTITLEMENTS.free);
  expect(planLimits({ plan: "unknown", status: "active" })).toEqual(PLAN_ENTITLEMENTS.free);
  expect(planLimits()).toEqual(PLAN_ENTITLEMENTS.free);
});
test("published quotas share the enforceable plan policy", () => {
  const plans = buildPlans({ pro: null, creditPack: null });
  for (const [id, limits] of Object.entries(PLAN_ENTITLEMENTS)) {
    const plan = plans.find((item) => item.id === id)!;
    expect(plan.limits.apiKeys).toBe(limits.apiKeys);
    expect(plan.limits.fileStorageMb * 1024 * 1024).toBe(limits.storageBytes);
  }
  expect(plans[0].limits.credits).toBe(SIGNUP_CREDITS);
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
