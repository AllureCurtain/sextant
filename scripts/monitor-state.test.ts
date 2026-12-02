import { expect, test } from "vitest";
import { advanceMonitor, deliverMonitorAlert, initialMonitorState } from "./monitor-state.mjs";

const start = Date.parse("2026-11-25T08:00:00Z");
function failure() {
  let state = initialMonitorState();
  for (let i = 0; i < 3; i++) state = advanceMonitor(state, false, start + i, "staging", true);
  return state;
}
test("requires three failures, recovers once and bounds messages under flapping", async () => {
  let state = initialMonitorState();
  state = advanceMonitor(state, false, start, "staging", true);
  expect(state.pending).toBeNull();
  state = advanceMonitor(state, true, start + 1, "staging", true);
  expect(state.failures).toBe(0);
  state = failure();
  expect(state.pending?.kind).toBe("failure");
  const calls: { headers: Record<string, string>; body: string }[] = [];
  const transport = async (_url: string, options: (typeof calls)[number]) => {
    calls.push(options);
    return new Response(JSON.stringify({ id: "fixture" }));
  };
  const config = {
    apiKey: "fixture",
    from: "test@example.test",
    to: "owner@example.test",
    test: true,
  };
  await deliverMonitorAlert(state, config, transport);
  state = advanceMonitor(state, false, start + 3, "staging", true);
  expect(state.pending).toBeNull();
  state = advanceMonitor(state, true, start + 4, "staging", true);
  await deliverMonitorAlert(state, config, transport);
  for (let i = 0; i < 12; i++)
    state = advanceMonitor(state, i % 4 === 3, start + 5 + i, "staging", true);
  expect(state.pending).toBeNull();
  expect(calls).toHaveLength(2);
  expect(calls.map((entry) => JSON.parse(entry.body).subject)).toEqual([
    "[Sextant staging monitor] Failure test",
    "[Sextant staging monitor] Recovery test",
  ]);
  expect(JSON.parse(calls[0].body).text).toMatch(/^Status: failure\nTime: .+\n$/);
});
test("retries ambiguous delivery with the identical provider idempotency key and body", async () => {
  const state = failure();
  const calls: { headers: Record<string, string>; body: string }[] = [];
  const transport = async (_url: string, options: (typeof calls)[number]) => {
    calls.push(options);
    if (calls.length === 1) throw new Error("timeout");
    return new Response(JSON.stringify({ id: "fixture" }));
  };
  const config = { apiKey: "fixture", from: "fixture", to: "fixture" };
  await expect(deliverMonitorAlert(state, config, transport)).rejects.toThrow();
  expect(state.pending).not.toBeNull();
  await deliverMonitorAlert(state, config, transport);
  expect(calls[0].body).toBe(calls[1].body);
  expect(calls[0].headers["Idempotency-Key"]).toBe(calls[1].headers["Idempotency-Key"]);
  expect(state.sent).toHaveLength(1);
});
test("disabled alerts and obsolete pending failure cannot send unexpected messages", () => {
  let state = initialMonitorState();
  for (let i = 0; i < 3; i++) state = advanceMonitor(state, false, start + i, "staging", false);
  expect(state.pending).toBeNull();
  state = advanceMonitor(state, true, start + 4, "staging", false);
  expect(state.pending).toBeNull();
});

test("ambiguous sends reserve the rolling budget before delivery and recovery cannot bypass it", async () => {
  let state = failure();
  const config = { apiKey: "fixture", from: "fixture", to: "fixture" };
  const persisted: unknown[] = [];
  const ambiguous = async () => {
    expect(persisted.length).toBeGreaterThan(0);
    throw new Error("accepted remotely but response lost");
  };
  const save = () => persisted.push(structuredClone(state));
  await expect(deliverMonitorAlert(state, config, ambiguous, save)).rejects.toThrow();
  expect(state.sent).toHaveLength(0);
  expect(state.attempted).toHaveLength(1);
  state = advanceMonitor(state, true, Date.now(), "staging", true);
  await expect(deliverMonitorAlert(state, config, ambiguous, save)).rejects.toThrow();
  expect(state.attempted).toHaveLength(2);
  for (let i = 0; i < 3; i++) state = advanceMonitor(state, false, Date.now(), "staging", true);
  expect(state.pending).toBeNull();
});

test("async durable reservation completes before an alert can reach its provider", async () => {
  const state = failure();
  let release!: () => void;
  let called = false;
  const reservation = new Promise<void>((resolve) => {
    release = resolve;
  });
  const result = deliverMonitorAlert(
    state,
    { apiKey: "fixture", from: "fixture", to: "fixture" },
    async () => {
      called = true;
      return Response.json({ id: "fixture" });
    },
    () => reservation,
  );
  await Promise.resolve();
  expect(called).toBe(false);
  release();
  expect(await result).toBe(true);
  expect(called).toBe(true);
});
