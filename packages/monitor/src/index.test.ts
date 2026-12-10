import { afterEach, expect, test, vi } from "vitest";
import worker, { INTERVAL_MS, Monitor, summarizeMonitorCadence } from "./index";
import { probeMonitor } from "../../../scripts/monitor-probe.mjs";
vi.mock("../../../scripts/monitor-probe.mjs", () => ({
  monitorConfig: vi.fn(() => ({})),
  probeMonitor: vi.fn(async () => ({
    healthy: true,
    elapsedMs: 3,
    checks: { readiness: "ok", signIn: "ok", entitlement: "ok", files: "ok", logout: "ok" },
  })),
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});
function fixture() {
  const values = new Map<string, unknown>();
  let alarm: number | null = null;
  const storage = {
    get: vi.fn(async (key: string) => structuredClone(values.get(key))),
    put: vi.fn(async (key: string, value: unknown) => {
      values.set(key, structuredClone(value));
    }),
    getAlarm: vi.fn(async () => alarm),
    setAlarm: vi.fn(async (value: number) => {
      alarm = value;
    }),
    deleteAlarm: vi.fn(async () => {
      alarm = null;
    }),
  };
  const state = { storage } as unknown as DurableObjectState;
  const env = {
    MONITOR_CONTROL_TOKEN: "c".repeat(32),
    OPS_MONITOR_URL: "https://staging.example.test",
    OPS_ALERTS_ENABLED: "false",
  } as unknown as ConstructorParameters<typeof Monitor>[1];
  return { values, storage, env, state, monitor: new Monitor(state, env) };
}
test("unauthorized and unknown control routes never touch monitor state", async () => {
  const { env } = fixture();
  expect((await worker.fetch(new Request("https://monitor.test/status"), env)).status).toBe(404);
  expect(
    (
      await worker.fetch(
        new Request("https://monitor.test/other", {
          headers: { Authorization: `Bearer ${env.MONITOR_CONTROL_TOKEN}` },
        }),
        env,
      )
    ).status,
  ).toBe(404);
});
test("start is idempotent; real alarms schedule ahead and do not duplicate a slot across restarts", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(100 * INTERVAL_MS + 5000);
  const { monitor, state, env, storage, values } = fixture();
  await monitor.fetch(new Request("https://monitor.test/start", { method: "POST" }));
  await monitor.fetch(new Request("https://monitor.test/start", { method: "POST" }));
  expect(storage.setAlarm).toHaveBeenCalledTimes(1);
  const before = vi.mocked(probeMonitor).mock.calls.length;
  await monitor.alarm();
  await new Monitor(state, env).alarm();
  expect(vi.mocked(probeMonitor).mock.calls.length - before).toBe(1);
  expect(await storage.getAlarm()).toBe(101 * INTERVAL_MS);
  vi.setSystemTime(101 * INTERVAL_MS);
  await monitor.alarm();
  expect(values.get("history")).toHaveLength(2);
  expect(await storage.getAlarm()).toBe(102 * INTERVAL_MS);
});
test("probe failure retains a future alarm and a sanitized failure receipt", async () => {
  const { monitor, storage, values } = fixture();
  values.set("enabled", true);
  vi.mocked(probeMonitor).mockRejectedValueOnce(new Error("private-password"));
  await monitor.alarm();
  expect(await storage.getAlarm()).toBeGreaterThan(Date.now());
  expect(values.get("history")).toEqual([
    expect.objectContaining({ healthy: false, trigger: "alarm" }),
  ]);
  expect(JSON.stringify([...values])).not.toContain("private-password");
});
test("stop survives an already dispatched alarm and history stays bounded", async () => {
  const { monitor, storage, values } = fixture();
  values.set("enabled", true);
  values.set(
    "history",
    Array.from({ length: 96 }, () => ({ at: 1 })),
  );
  await monitor.alarm();
  expect(values.get("history")).toHaveLength(96);
  await monitor.fetch(new Request("https://monitor.test/stop", { method: "POST" }));
  await monitor.alarm();
  expect(await storage.getAlarm()).toBeNull();
  expect(values.get("enabled")).toBe(false);
});

test("manual checks do not create scheduled receipts or advance failure counters", async () => {
  const { monitor, values } = fixture();
  const response = await monitor.fetch(
    new Request("https://monitor.test/check", { method: "POST" }),
  );
  expect(await response.json()).toMatchObject({ trigger: "manual", healthy: true });
  expect(values.size).toBe(0);
});

test("start heals a stale past-due alarm and status reports #217 three-receipt cadence closure", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(200 * INTERVAL_MS + 1000);
  const { monitor, storage } = fixture();
  await storage.setAlarm(195 * INTERVAL_MS);
  await monitor.fetch(new Request("https://monitor.test/start", { method: "POST" }));
  expect(await storage.getAlarm()).toBe(201 * INTERVAL_MS);

  for (const slot of [201, 202, 203]) {
    vi.setSystemTime(slot * INTERVAL_MS + 500);
    await monitor.alarm();
  }
  const statusRes = await monitor.fetch(new Request("https://monitor.test/status"));
  const statusJson = (await statusRes.json()) as {
    cadence: ReturnType<typeof summarizeMonitorCadence>;
  };
  expect(statusJson.cadence).toMatchObject({
    receipts: 3,
    missedSlots: 0,
    consecutiveHealthySlots: 3,
    cadenceTargetMet: true,
  });

  // A multi-hour gap resets consecutiveHealthySlots and records missedSlots.
  const gapped = summarizeMonitorCadence([
    { at: 10 * INTERVAL_MS, healthy: true },
    { at: 11 * INTERVAL_MS, healthy: true },
    { at: 20 * INTERVAL_MS, healthy: true },
  ]);
  expect(gapped.missedSlots).toBe(8);
  expect(gapped.consecutiveHealthySlots).toBe(1);
  expect(gapped.cadenceTargetMet).toBe(false);
});
