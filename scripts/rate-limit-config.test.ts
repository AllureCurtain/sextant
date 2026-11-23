import { expect, test } from "vitest";
import { rateLimitBindings } from "./rate-limit-config.mjs";
test("namespaces are stable, positive integer ids and isolated by deployment and policy", () => {
  const normal = rateLimitBindings("sample-saas") as {
    namespace_id: string;
    simple: { limit: number };
  }[];
  const staging = rateLimitBindings("sample-staging-saas") as typeof normal;
  expect(normal).toEqual(rateLimitBindings("sample-saas"));
  expect(new Set([...normal, ...staging].map((row) => row.namespace_id)).size).toBe(8);
  expect(normal.every((row) => /^[1-9]\d*$/.test(row.namespace_id))).toBe(true);
  expect(normal.map((row) => row.simple.limit)).toEqual([10, 20, 30, 120]);
});
test("configuration refresh preserves unrelated policies and replaces managed bindings", () => {
  const custom = { name: "CUSTOM", namespace_id: "99" };
  const result = rateLimitBindings("sample-saas", [
    custom,
    { name: "RATE_LIMITER" },
    ...rateLimitBindings("old-saas"),
  ]);
  expect(result).toEqual([custom, ...rateLimitBindings("sample-saas")]);
});
