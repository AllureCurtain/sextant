import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { checkout, run } from "./local-paths.mjs";
const path = resolve(checkout, "packages/site-config/src/site.ts");
const original = readFileSync(path, "utf8");
if (!original.includes("enabled: true")) throw new Error("Expected enabled blog fixture");
if (!original.includes('homepage: "template"'))
  throw new Error("Expected template homepage fixture");
try {
  run(["exec", "node", "scripts/test-runtime.mjs", "e2e", "--seo-public"]);
  writeFileSync(path, original.replace("blog: { enabled: true", "blog: { enabled: false"));
  run(["exec", "node", "scripts/test-runtime.mjs", "e2e", "--seo-public"]);
  writeFileSync(path, original.replace('homepage: "template"', 'homepage: "product"'));
  run(["exec", "node", "scripts/test-runtime.mjs", "e2e", "--seo-public"]);
} finally {
  writeFileSync(path, original);
}
