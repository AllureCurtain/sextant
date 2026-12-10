#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDotEnv } from "./doctor.mjs";

/**
 * Validates Creem Merchant-of-Record product IDs (`CREEM_PRO_PRODUCT_ID`,
 * `CREEM_PRO_YEARLY_PRODUCT_ID`, `CREEM_CREDIT_PACK_PRODUCT_ID`) against the
 * Creem API (`pnpm creem:catalog`) so developers catch typos or test/live
 * mismatches before testing checkout.
 */

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const devVarsPath = resolve(root, "apps/saas/.dev.vars");
const fileVars = existsSync(devVarsPath) ? parseDotEnv(readFileSync(devVarsPath, "utf8")) : {};
const env = { ...fileVars, ...process.env };

const mode = env.CREEM_MODE || "test";
const apiKey = env.CREEM_API_KEY || "";
const expectedPrefix = mode === "live" ? "creem_live_" : "creem_test_";

if (!apiKey || !apiKey.startsWith(expectedPrefix)) {
  console.error(
    `Set CREEM_MODE=${mode} and a matching CREEM_API_KEY (${expectedPrefix}...) in apps/saas/.dev.vars before running pnpm creem:catalog.`,
  );
  process.exit(1);
}

const baseUrl = (
  env.CREEM_API_BASE_URL || (mode === "live" ? "https://api.creem.io" : "https://test-api.creem.io")
).replace(/\/+$/, "");

const slots = [
  ["CREEM_PRO_PRODUCT_ID", env.CREEM_PRO_PRODUCT_ID],
  ["CREEM_PRO_YEARLY_PRODUCT_ID", env.CREEM_PRO_YEARLY_PRODUCT_ID],
  ["CREEM_CREDIT_PACK_PRODUCT_ID", env.CREEM_CREDIT_PACK_PRODUCT_ID],
].filter(([, id]) => Boolean(id));

if (slots.length === 0) {
  console.error(
    "No Creem product IDs configured yet. Set CREEM_PRO_PRODUCT_ID (and optional CREEM_PRO_YEARLY_PRODUCT_ID / CREEM_CREDIT_PACK_PRODUCT_ID) in apps/saas/.dev.vars.",
  );
  process.exit(1);
}

console.log(`Verifying ${slots.length} Creem (${mode}) catalog entries against ${baseUrl}...`);
let failed = false;

for (const [varName, productId] of slots) {
  const url = `${baseUrl}/v1/products?product_id=${encodeURIComponent(productId)}`;
  const res = await fetch(url, {
    headers: { "x-api-key": apiKey, Accept: "application/json" },
  });
  if (!res.ok) {
    console.error(`  [FAIL] ${varName}=${productId} -> HTTP ${res.status}`);
    failed = true;
    continue;
  }
  const data = await res.json();
  console.log(
    `  [OK]   ${varName}=${productId} -> "${data.name ?? "Unnamed"}" (${data.billing_type ?? "product"}, ${data.price ?? "?"} ${data.currency ?? ""})`,
  );
}

if (failed) {
  process.exit(1);
}
console.log(
  "\nAll configured Creem catalog products verified. Webhook endpoint: /api/webhooks/creem",
);
