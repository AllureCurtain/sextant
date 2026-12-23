import { expect, test } from "vitest";
import { presetCapabilities } from "@sextant/site-config";
import { operatorReports, visibleReports } from "./admin-contract";

test("report discovery applies capability and profile ceilings to sessions and keys", () => {
  const off = presetCapabilities("free-tool");
  expect(visibleReports(off, ["orders", "ledger", "jobs", "audit"])).toEqual(["jobs"]);
  expect(operatorReports("admin,billing_ops", off)).toEqual([]);
  expect(operatorReports("support", off)).toEqual([]);
  const full = presetCapabilities("full");
  expect(operatorReports("admin,billing_ops", full)).toContain("revenue");
  expect(operatorReports("admin,support", full)).not.toContain("revenue");
  expect(operatorReports("admin,readonly_admin", full)).not.toContain("audit");
  expect(operatorReports("admin", full)).toContain("audit");
});
