import { createHash } from "node:crypto";

/** Stable, positive, account-scoped namespaces; unrelated bindings are preserved. */
export function rateLimitBindings(workerName, existing = []) {
  if (!/^[a-z0-9-]{1,63}$/.test(workerName) || !Array.isArray(existing))
    throw new Error("Invalid rate limiting configuration");
  const limits = [10, 20, 30, 120];
  const managed = new Set(["RATE_LIMITER", ...limits.map((limit) => `RATE_LIMIT_${limit}`)]);
  return [
    ...existing.filter((binding) => !managed.has(binding.name)),
    ...limits.map((limit) => ({
      name: `RATE_LIMIT_${limit}`,
      namespace_id: String(
        Number.parseInt(
          createHash("sha256").update(`${workerName}:rate:v1:${limit}`).digest("hex").slice(0, 12),
          16,
        ) || 1,
      ),
      simple: { limit, period: 60 },
    })),
  ];
}
