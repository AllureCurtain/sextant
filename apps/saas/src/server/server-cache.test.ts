import { expect, test, vi } from "vitest";
import { z } from "zod";
import { createCacheKey, getOrSetCache, deleteCache, deleteCacheByPrefix } from "./server-cache";
const schema = z.object({ name: z.string() });
function fixture() {
  const data = new Map<string, string>();
  const kv = {
    get: vi.fn(async (key: string) => data.get(key) ?? null),
    put: vi.fn(async (key: string, value: string) => {
      data.set(key, value);
    }),
    delete: vi.fn(async (key: string) => {
      data.delete(key);
    }),
    list: vi.fn(),
  };
  return { kv: kv as unknown as KVNamespace, mocks: kv, data };
}
test("stable segments separate user demo and similarly named groups", () => {
  expect(createCacheKey("a:b", "c")).not.toBe(createCacheKey("a", "b:c"));
  expect(createCacheKey("product")).not.toBe(createCacheKey("products"));
  expect(createCacheKey("products", "one").startsWith(createCacheKey("products"))).toBe(true);
  expect(() => createCacheKey()).toThrow();
  expect(() => createCacheKey("x".repeat(512))).toThrow();
});
test("hit, miss and malformed values use validated data with a bounded TTL", async () => {
  const { kv, mocks, data } = fixture(),
    key = createCacheKey("public", "list");
  const fetcher = vi.fn(async () => ({ name: "fresh" }));
  const read = () => getOrSetCache({ kv, key, ttlSeconds: 60, schema, fetcher });
  expect(await read()).toEqual({ name: "fresh" });
  expect(mocks.put).toHaveBeenLastCalledWith(key, '{"name":"fresh"}', { expirationTtl: 60 });
  await read();
  expect(fetcher).toHaveBeenCalledTimes(1);
  for (const bad of ["not json", '{"name":42}', "x".repeat(65537)]) {
    data.set(key, bad);
    expect(await read()).toEqual({ name: "fresh" });
  }
  expect(fetcher).toHaveBeenCalledTimes(4);
});
test("disabled, missing and unavailable KV use the fetcher, while fetcher errors propagate", async () => {
  const { kv, mocks } = fixture(),
    key = createCacheKey("config");
  const fetcher = vi.fn(async () => ({ name: "ok" }));
  await getOrSetCache({ kv, enabled: false, key, ttlSeconds: 60, schema, fetcher });
  expect(mocks.get).not.toHaveBeenCalled();
  await getOrSetCache({ key, ttlSeconds: 60, schema, fetcher });
  mocks.get.mockRejectedValue(new Error("unavailable"));
  mocks.put.mockRejectedValue(new Error("unavailable"));
  expect(await getOrSetCache({ kv, key, ttlSeconds: 60, schema, fetcher })).toEqual({ name: "ok" });
  await expect(
    getOrSetCache({
      kv,
      key,
      ttlSeconds: 60,
      schema,
      fetcher: async () => {
        throw new Error("origin failure");
      },
    }),
  ).rejects.toThrow("origin failure");
  for (const ttlSeconds of [0, 59, 61.5, 86401])
    await expect(getOrSetCache({ key, ttlSeconds, schema, fetcher })).rejects.toThrow("TTL");
  await expect(
    getOrSetCache({ key: "user-cache:v1:someone:key", ttlSeconds: 60, schema, fetcher }),
  ).rejects.toThrow();
});
test("a stalled cache read falls back after the deadline", async () => {
  vi.useFakeTimers();
  try {
    const { kv, mocks } = fixture();
    mocks.get.mockReturnValue(new Promise(() => {}));
    const promise = getOrSetCache({
      kv,
      key: createCacheKey("slow"),
      ttlSeconds: 60,
      schema,
      fetcher: async () => ({ name: "fresh" }),
    });
    await vi.advanceTimersByTimeAsync(1001);
    expect(await promise).toEqual({ name: "fresh" });
  } finally {
    vi.useRealTimers();
  }
});
test("exact and bounded prefix invalidation preserve unrelated keys and report continuation", async () => {
  const { kv, mocks } = fixture(),
    prefix = createCacheKey("products");
  mocks.list
    .mockResolvedValueOnce({
      keys: [{ name: createCacheKey("products", "one") }, { name: "config:private" }],
      list_complete: false,
      cursor: "next",
    })
    .mockResolvedValueOnce({
      keys: [{ name: createCacheKey("products", "two") }],
      list_complete: true,
    });
  expect(await deleteCacheByPrefix(kv, prefix, { maxPages: 1 })).toEqual({
    deleted: 1,
    failed: 1,
    complete: false,
    cursor: "next",
  });
  expect(mocks.delete).not.toHaveBeenCalledWith("config:private");
  expect(await deleteCacheByPrefix(kv, prefix, { cursor: "next" })).toEqual({
    deleted: 1,
    failed: 0,
    complete: true,
    cursor: undefined,
  });
  mocks.delete.mockRejectedValue(new Error("unavailable"));
  expect(await deleteCache(kv, createCacheKey("products", "one"))).toBe(false);
  expect(await deleteCache(undefined, prefix)).toBe(false);
  await expect(deleteCacheByPrefix(kv, prefix, { maxPages: 11 })).rejects.toThrow();
});
