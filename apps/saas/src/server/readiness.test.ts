import { expect, test, vi } from "vitest";
vi.mock("./env", () => ({ getEnv: () => ({}) }));
vi.mock("./data", () => ({ getStore: () => ({}) }));
vi.mock("./data/context", () => ({ deferDataWork: vi.fn() }));
import { authorizedMonitor, checkDependency } from "./readiness";
test("readiness distinguishes rejection and timeout without returning provider errors", async () => {
  expect(await checkDependency(async () => 1)).toBe("ok");
  expect(
    await checkDependency(async () => {
      throw new Error("private-connection");
    }),
  ).toBe("failed");
  expect(await checkDependency(() => new Promise(() => {}), 5)).toBe("timeout");
});
test("monitoring requires an exact bearer credential", () => {
  const token = "a".repeat(40);
  expect(
    authorizedMonitor(
      new Request("https://app.example.test", { headers: { Authorization: `Bearer ${token}` } }),
      token,
    ),
  ).toBe(true);
  for (const value of ["", `Bearer ${token}x`, `bearer ${token}`, `Bearer ${"b".repeat(40)}`])
    expect(
      authorizedMonitor(
        new Request("https://app.example.test", { headers: { Authorization: value } }),
        token,
      ),
    ).toBe(false);
});
