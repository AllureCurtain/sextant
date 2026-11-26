import { expect, test, vi } from "vitest";
import { saveMaintenanceCursor } from "./maintenance-cursor";

test("idle scans and unchanged progress do not mutate KV", async () => {
  const kv = { put: vi.fn(), delete: vi.fn() };
  for (let scan = 0; scan < 288; scan++) {
    await saveMaintenanceCursor(kv, "files", undefined, undefined);
    await saveMaintenanceCursor(kv, "jobs", undefined, undefined);
  }
  await saveMaintenanceCursor(kv, "files", "page-2", "page-2");
  expect(kv.put).not.toHaveBeenCalled();
  expect(kv.delete).not.toHaveBeenCalled();
});

test("paginated scans save progress and clear only an existing cursor", async () => {
  const kv = { put: vi.fn(), delete: vi.fn() };
  await saveMaintenanceCursor(kv, "files", undefined, "page-2");
  await saveMaintenanceCursor(kv, "files", "page-2", "page-3");
  await saveMaintenanceCursor(kv, "files", "page-3", undefined);
  await saveMaintenanceCursor(kv, "files", undefined, undefined);
  expect(kv.put.mock.calls).toEqual([
    ["files", "page-2"],
    ["files", "page-3"],
  ]);
  expect(kv.delete.mock.calls).toEqual([["files"]]);
});

test("missing optional KV is harmless and persistence failures reach the caller", async () => {
  await saveMaintenanceCursor(undefined, "files", undefined, "page-2");
  const failure = new Error("KV unavailable");
  const kv = {
    put: vi.fn().mockRejectedValue(failure),
    delete: vi.fn().mockRejectedValue(failure),
  };
  await expect(saveMaintenanceCursor(kv, "files", undefined, "page-2")).rejects.toThrow(failure);
  await expect(saveMaintenanceCursor(kv, "files", "page-2", undefined)).rejects.toThrow(failure);
});
