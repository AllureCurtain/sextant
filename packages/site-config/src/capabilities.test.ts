import { expect, test } from "vitest";
import {
  apiCapability,
  defineCapabilities,
  presetCapabilities,
  requiredResources,
} from "./capability-schema";
import { defineSiteConfig, navigationVisible, siteConfig } from "./index";

test("presets make modules explicit while retaining core account-mail infrastructure", () => {
  expect(presetCapabilities("free-tool")).toMatchObject({
    billing: false,
    credits: false,
    ai: false,
    files: false,
  });
  expect(presetCapabilities("subscription-saas")).toMatchObject({
    billing: true,
    credits: false,
    ai: false,
  });
  expect(requiredResources(presetCapabilities("free-tool"))).toEqual({
    files: true,
    jobs: true,
    kv: true,
    ai: false,
  });
  expect(() => defineCapabilities({ ...presetCapabilities("free-tool"), ai: true })).toThrow();
  for (const [path, module] of [
    ["/api/checkout", "billing"],
    ["/api/webhooks/stripe", "billing"],
    ["/api/webhooks/creem", "billing"],
    ["/api/webhooks/alipay", "billing"],
    ["/api/webhooks/wechat", "billing"],
    ["/api/account/avatar/image", "files"],
    ["/api/admin/newsletter/x/retry", "newsletter"],
    ["/api/admin/redemption-codes", "credits"],
    ["/api/admin/redemption-codes/revoke", "credits"],
    ["/api/ai/tasks", "ai"],
  ])
    expect(apiCapability(path)).toBe(module);
  expect(apiCapability("/api/account/delete")).toBeNull();
});
test("business navigation extends app/account destinations without overriding builtin guards", () => {
  const config = structuredClone(siteConfig);
  config.navigation.app = [];
  config.navigation.account = [];
  config.navigation.app.push({ key: "business:projects", to: "/tools", label: "Projects" });
  config.navigation.account.push({
    key: "business:usage",
    to: "/settings?tab=usage",
    label: "Usage",
    requires: "credits",
  });
  expect(defineSiteConfig(config)).toBe(config);
  expect(
    navigationVisible(
      { key: "business:ops", label: "Ops", to: "/admin", audience: "authenticated" },
      false,
    ),
  ).toBe(false);
  expect(
    navigationVisible(
      { key: "business:ops", label: "Ops", to: "/tools", audience: "admin" },
      false,
    ),
  ).toBe(false);
  expect(
    navigationVisible({ key: "business:ops", label: "Ops", to: "/tools", audience: "admin" }, true),
  ).toBe(true);
  for (const to of ["//outside.test", "javascript:alert(1)", "/\\outside.test"]) {
    config.navigation.app = [{ key: "business:bad", to, label: "Bad" }];
    expect(() => defineSiteConfig(config)).toThrow();
  }
});
