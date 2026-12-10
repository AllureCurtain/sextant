import type { z } from "zod";

const namespace = "server-cache:v1:";
const maxBytes = 65536;
const encoder = new TextEncoder();
export const CACHE_TTL = { publicConfig: 60, publicList: 300 } as const;
type CacheBinding = Pick<KVNamespace, "get" | "put" | "delete" | "list">;

/** Keys use scalar segments; no ambiguous concatenation or raw user-demo keys. */
export function createCacheKey(...parts: string[]): string {
  if (parts.length === 0 || parts.some((part) => !part))
    throw new Error("Cache key needs segments");
  const key = namespace + parts.map((part) => encodeURIComponent(part)).join(":") + ":";
  if (encoder.encode(key).length > 512) throw new Error("Cache key is too long");
  return key;
}
function validateKey(key: string) {
  if (
    !key.startsWith(namespace) ||
    key === namespace ||
    !key.endsWith(":") ||
    encoder.encode(key).length > 512
  )
    throw new Error("Use createCacheKey for server cache keys");
}
async function bounded<T>(operation: Promise<T>, milliseconds = 1000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Cache deadline exceeded")), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Cache failure never hides fetcher errors or supplies an unvalidated value. */
export async function getOrSetCache<T>(options: {
  kv?: CacheBinding;
  enabled?: boolean;
  key: string;
  ttlSeconds: number;
  schema: z.ZodType<T>;
  fetcher: () => Promise<T>;
}): Promise<T> {
  const { kv, key, ttlSeconds, schema, fetcher } = options;
  validateKey(key);
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 60 || ttlSeconds > 86400)
    throw new Error("Cache TTL must be an integer between 60 and 86400 seconds");
  if (options.enabled !== false && kv) {
    try {
      const value = await bounded(kv.get(key));
      if (value !== null && encoder.encode(value).length <= maxBytes) {
        const parsed = schema.safeParse(JSON.parse(value));
        if (parsed.success) return parsed.data;
      }
    } catch {
      /* The authoritative fetcher remains available. */
    }
  }
  const fresh = schema.parse(await fetcher());
  if (options.enabled !== false && kv) {
    try {
      const value = JSON.stringify(fresh);
      if (encoder.encode(value).length <= maxBytes)
        await bounded(kv.put(key, value, { expirationTtl: ttlSeconds }));
    } catch {
      /* A missed write does not fail the original read. */
    }
  }
  return fresh;
}

export async function deleteCache(kv: CacheBinding | undefined, key: string): Promise<boolean> {
  validateKey(key);
  if (!kv) return false;
  try {
    await bounded(kv.delete(key));
    return true;
  } catch {
    return false;
  }
}

/** A bounded best-effort sweep, not a strongly consistent deletion barrier. */
export async function deleteCacheByPrefix(
  kv: CacheBinding | undefined,
  prefix: string,
  options: {
    cursor?: string;
    maxPages?: number;
  } = {},
) {
  validateKey(prefix);
  const maxPages = options.maxPages ?? 3;
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 10)
    throw new Error("Invalid cache sweep budget");
  let cursor = options.cursor,
    deleted = 0,
    failed = 0;
  if (!kv) return { deleted, failed, complete: false, cursor };
  try {
    for (let page = 0; page < maxPages; page++) {
      const listing = await bounded(kv.list({ prefix, cursor, limit: 100 }));
      for (let offset = 0; offset < listing.keys.length; offset += 10) {
        await Promise.all(
          listing.keys.slice(offset, offset + 10).map(async ({ name }) => {
            // Never delete a provider-returned key outside the requested namespace.
            if (!name.startsWith(prefix)) {
              failed++;
              return;
            }
            if (await deleteCache(kv, name)) deleted++;
            else failed++;
          }),
        );
      }
      if (listing.list_complete)
        return { deleted, failed, complete: failed === 0, cursor: undefined };
      if (!listing.cursor || listing.cursor === cursor)
        return { deleted, failed, complete: false, cursor };
      cursor = listing.cursor;
    }
  } catch {
    return { deleted, failed, complete: false, cursor };
  }
  return { deleted, failed, complete: false, cursor };
}
