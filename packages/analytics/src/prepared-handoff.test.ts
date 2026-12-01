import { afterEach, expect, test, vi } from "vitest";
import { preparedHandoffs, withinClickBudget } from "./prepared-handoff";

afterEach(() => vi.useRealTimers());

test("a slow consented preparation is reused without extending the click budget", async () => {
  vi.useFakeTimers();
  const create = vi.fn(
    () => new Promise<string>((resolve) => setTimeout(() => resolve("token"), 2000)),
  );
  const cache = preparedHandoffs(create);
  const preparation = cache.get("visitor", "guide");
  await vi.advanceTimersByTimeAsync(2100);
  expect(await withinClickBudget(cache.get("visitor", "guide"))).toBe("token");
  expect(await preparation).toBe("token");
  expect(create).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

test("an unfinished preparation cannot delay navigation beyond 1500ms", async () => {
  vi.useFakeTimers();
  const result = withinClickBudget(new Promise(() => {}));
  await vi.advanceTimersByTimeAsync(1500);
  expect(await result).toBeNull();
});

test("expiry and identity changes require fresh tokens", async () => {
  let now = 0;
  const create = vi.fn(async (id: string) => id);
  const cache = preparedHandoffs(create, () => now);
  expect(await cache.get("first", "guide")).toBe("first");
  now = 240_000;
  expect(await cache.get("first", "guide")).toBe("first");
  expect(await cache.get("second", "guide")).toBe("second");
  expect(create).toHaveBeenCalledTimes(3);
});

test("revocation aborts and discards a late result and permits a new consented identity", async () => {
  let resolve!: (value: string) => void;
  let signal!: AbortSignal;
  const create = vi.fn((_id: string, _campaign: string, pending: AbortSignal) => {
    signal = pending;
    return new Promise<string>((done) => {
      resolve = done;
    });
  });
  const cache = preparedHandoffs(create);
  const token = cache.get("first", "guide");
  cache.clear();
  expect(signal.aborted).toBe(true);
  resolve("stale-token");
  expect(await token).toBeNull();
  const fresh = cache.get("second", "guide");
  resolve("fresh-token");
  expect(await fresh).toBe("fresh-token");
});

test("failed preparations retry only on a subsequent action", async () => {
  const create = vi.fn().mockRejectedValueOnce(new Error("unavailable")).mockResolvedValue("token");
  const cache = preparedHandoffs(create);
  expect(await cache.get("visitor", "guide")).toBeNull();
  expect(create).toHaveBeenCalledTimes(1);
  expect(await cache.get("visitor", "guide")).toBe("token");
});
