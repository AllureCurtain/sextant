import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { productWorkflow } from "./product-workflow.js";

const source = readFileSync(
  resolve(import.meta.dirname, "../../../.github/workflows/ci.yml"),
  "utf8",
);

test("product workflow retains deployment gates and runs configured contracts on both databases", () => {
  const expectedTail = source
    .slice(source.indexOf("  deploy:\n"))
    .replace(/^(\s+)needs:\s*\[[^\]]*\]/gm, "$1needs: [checks, postgres]");
  for (const output of [productWorkflow(source), productWorkflow(source, "postgres")]) {
    expect(output.slice(output.indexOf("  deploy:\n"))).toBe(expectedTail);
    expect(output.match(/needs: \[checks, postgres\]/g)).toHaveLength(2);
    expect(output).not.toContain("d1-integration");
    expect(output).not.toContain("d1-e2e");
    expect(output.match(/pnpm check:boundaries/g)).toHaveLength(2);
    expect(output.match(/pnpm check:schema/g)).toHaveLength(2);
    expect(output.match(/pnpm check:design/g)).toHaveLength(2);
    expect(output).toContain("pnpm test:integration --suite capabilities");
    expect(output).toContain("pnpm test:postgres --suite capabilities");
    expect(output).toContain("pnpm test:capabilities --postgres");
    expect(output).toContain("pnpm test:auth:email");
    expect(output).toContain("pnpm test:postgres:email");
    expect(productWorkflow(output)).toBe(output);
    expect(productWorkflow(output, "postgres")).toBe(output);
  }
});

test("product workflow omits postgres job and narrows deploy needs for d1 projects", () => {
  const output = productWorkflow(source, "d1");
  const expectedTail = source
    .slice(source.indexOf("  deploy:\n"))
    .replace(/^(\s+)needs:\s*\[[^\]]*\]/gm, "$1needs: [checks]");
  expect(output.slice(output.indexOf("  deploy:\n"))).toBe(expectedTail);
  expect(output.match(/needs: \[checks\]/g)).toHaveLength(2);
  expect(output).not.toContain("  postgres:\n");
  expect(output).not.toContain("postgres:17-alpine");
  expect(output).not.toContain("pnpm test:postgres");
  expect(output).not.toContain("d1-integration");
  expect(output).not.toContain("d1-e2e");
  expect(output.match(/pnpm check:boundaries/g)).toHaveLength(1);
  expect(output.match(/pnpm check:schema/g)).toHaveLength(1);
  expect(output.match(/pnpm check:design/g)).toHaveLength(1);
  expect(output).toContain("pnpm test:integration --suite capabilities");
  expect(output).toContain("pnpm test:capabilities");
  expect(output).toContain("pnpm test:auth:email");
  expect(productWorkflow(output, "d1")).toBe(output);
});
