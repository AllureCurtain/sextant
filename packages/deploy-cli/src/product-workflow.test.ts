import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { productWorkflow } from "./product-workflow.js";

test("product workflow retains deployment gates and runs configured contracts on both databases", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "../../../.github/workflows/ci.yml"),
    "utf8",
  );
  const output = productWorkflow(source);
  expect(output.slice(output.indexOf("  deploy:\n"))).toBe(
    source.slice(source.indexOf("  deploy:\n")),
  );
  expect(output.match(/pnpm check:boundaries/g)).toHaveLength(2);
  expect(output.match(/pnpm check:schema/g)).toHaveLength(2);
  expect(output.match(/pnpm check:design/g)).toHaveLength(2);
  expect(output).toContain("pnpm test:integration --suite capabilities");
  expect(output).toContain("pnpm test:postgres --suite capabilities");
  expect(output).toContain("pnpm test:capabilities --postgres");
  expect(output).toContain("pnpm test:auth:email");
  expect(output).toContain("pnpm test:postgres:email");
  expect(productWorkflow(output)).toBe(output);
});
