import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, expect, test } from "vitest";
import { inspectWorkspace, parseDotEnv } from "./doctor.mjs";

const roots: string[] = [];
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function createWorkspace(devVarsText: string) {
  const root = mkdtempSync(resolve(tmpdir(), "sextant-doctor-"));
  roots.push(root);
  mkdirSync(resolve(root, "packages/site-config/src"), { recursive: true });
  mkdirSync(resolve(root, "apps/saas/src/content/blog"), { recursive: true });
  writeFileSync(
    resolve(root, "packages/site-config/src/site.ts"),
    'export const siteConfig = { homepage: "product" };\n',
  );
  writeFileSync(
    resolve(root, "apps/saas/wrangler.jsonc"),
    '// comment\n{"name":"acme-saas","vars":{"APP_ENV":"development","DATABASE_PROVIDER":"d1"}}\n',
  );
  writeFileSync(resolve(root, "apps/saas/.dev.vars"), devVarsText);
  return root;
}

test("doctor passes cleanly for configured Creem sandbox workspace", () => {
  const root = createWorkspace(
    [
      "BETTER_AUTH_SECRET=" + "a".repeat(44),
      "PAYMENT_PROVIDER=creem",
      "CREEM_MODE=test",
      "CREEM_API_KEY=creem_test_123456789",
      "CREEM_WEBHOOK_SECRET=whsec_creem_1234567890abcdef",
      "CREEM_PRO_PRODUCT_ID=prod_pro_monthly",
    ].join("\n"),
  );
  const report = inspectWorkspace(root);
  expect(report.ok).toBe(true);
  expect(report.checks.some((c) => c.area === "billing" && c.status === "ok")).toBe(true);
});

test("doctor flags mismatched Creem live key in test mode and weak auth secret", () => {
  const root = createWorkspace(
    [
      "BETTER_AUTH_SECRET=short",
      "PAYMENT_PROVIDER=creem",
      "CREEM_MODE=test",
      "CREEM_API_KEY=creem_live_oops",
      "CREEM_WEBHOOK_SECRET=whsec_creem_1234567890abcdef",
    ].join("\n"),
  );
  const report = inspectWorkspace(root);
  expect(report.ok).toBe(false);
  expect(report.checks.some((c) => c.area === "auth" && c.status === "error")).toBe(true);
  expect(report.checks.some((c) => c.area === "billing" && c.status === "error")).toBe(true);
});

test("parseDotEnv delegates to Node parseEnv and returns a plain object", () => {
  const parsed = parseDotEnv(
    ["# comment line", "", "PLAIN=value", 'DOUBLE="hello world"', "SINGLE='quoted'"].join("\n"),
  );
  expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
  expect(parsed).toEqual({
    PLAIN: "value",
    DOUBLE: "hello world",
    SINGLE: "quoted",
  });
});
