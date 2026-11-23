import { getEnv, type Env } from "./env";

export type RateLimitResult = { status: 429 | 503; retryAfter: number } | null;
const memoryStore = new Map<string, { hits: number[]; expires: number }>();
const MAX_LOCAL_KEYS = 10_000;

export function localRateLimits(env: Pick<Env, "APP_ENV" | "PUBLIC_SITE_URL">): boolean {
  if (env.APP_ENV !== "test" && env.APP_ENV !== "development") return false;
  try {
    const url = new URL(env.PUBLIC_SITE_URL);
    return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
}

/** Forwarded IPs are accepted only by the loopback development/test harness. */
export function clientIp(request: Request, env = getEnv()): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    (localRateLimits(env)
      ? (request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local")
      : "unknown")
  );
}

function memoryCheck(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  // Bound memory without evicting live counters (which would let an attacker reset them).
  if (memoryStore.size >= MAX_LOCAL_KEYS) {
    for (const [id, value] of memoryStore) if (value.expires <= now) memoryStore.delete(id);
    if (!memoryStore.has(key) && memoryStore.size >= MAX_LOCAL_KEYS)
      return { status: 503, retryAfter: 60 };
  }
  const counter = memoryStore.get(key) ?? { hits: [], expires: now + windowMs };
  counter.hits = counter.hits.filter((hit) => hit > now - windowMs);
  if (counter.hits.length >= limit)
    return {
      status: 429,
      retryAfter: Math.max(1, Math.ceil((counter.hits[0]! + windowMs - now) / 1000)),
    };
  counter.hits.push(now);
  counter.expires = now + windowMs;
  memoryStore.set(key, counter);
  return null;
}

/** Cloudflare limits are approximate per location, never billing or storage quotas. */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs = 60_000,
): Promise<RateLimitResult> {
  const env = getEnv();
  if (localRateLimits(env)) return memoryCheck(key, limit, windowMs);
  const binding = (
    {
      10: env.RATE_LIMIT_10,
      20: env.RATE_LIMIT_20,
      30: env.RATE_LIMIT_30,
      120: env.RATE_LIMIT_120,
    } as Record<number, RateLimit | undefined>
  )[limit];
  try {
    if (!binding || windowMs !== 60_000) throw new Error();
    return (await binding.limit({ key })).success ? null : { status: 429, retryAfter: 60 };
  } catch {
    // Neither identities nor provider exceptions belong in logs.
    console.error(JSON.stringify({ event: "rate_limiter_unavailable" }));
    return { status: 503, retryAfter: 60 };
  }
}
