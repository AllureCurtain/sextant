import { expect, test, vi } from "vitest";
import { authLog } from "./auth-log";

test("auth diagnostics discard messages and provider payloads containing credentials", () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  authLog("error", "private-token", { state: "private-state", email: "private@example.test" });
  expect(log.mock.calls).toEqual([
    [JSON.stringify({ component: "auth", level: "error", event: "diagnostic" })],
  ]);
  log.mockRestore();
});
