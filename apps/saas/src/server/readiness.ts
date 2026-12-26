import { localRateLimits } from "./rate-limit";
import { billingConfigured } from "./payments/config";
import { capabilities } from "@sextant/site-config";
import { timingSafeEqual } from "node:crypto";
import { getEnv } from "./env";
import { getStore } from "./data";
import { deferDataWork } from "./data/context";

export function authorizedMonitor(request: Request, token: string): boolean {
  const actual = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${token}`;
  const a = new TextEncoder().encode(actual),
    b = new TextEncoder().encode(expected);
  return a.byteLength === b.byteLength && timingSafeEqual(a, b);
}
export async function checkDependency(
  run: () => Promise<unknown>,
  timeoutMs = 2000,
): Promise<"ok" | "failed" | "timeout"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve()
        .then(run)
        .then(
          () => "ok" as const,
          () => "failed" as const,
        ),
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
export async function readiness() {
  const env = getEnv();
  const [database, files, cache] = await Promise.all([
    checkDependency(() => {
      const task = getStore().health();
      // A timed-out probe may still own a connection; close it after settlement.
      deferDataWork(task.catch(() => {}));
      return task;
    }),
    checkDependency(() => env.BUCKET.head("_ops/readiness")),
    checkDependency(() => {
      if (!env.KV) throw new Error();
      return env.KV.get("_ops/readiness");
    }),
  ]);
  const checks = {
    database,
    files,
    cache,
    jobs: env.JOBS || localRateLimits(env) ? ("ok" as const) : ("failed" as const),
  };
  const ready = Object.values(checks).every((value) => value === "ok");
  if (!ready) console.error(JSON.stringify({ event: "readiness_failed", checks }));
  return {
    ready,
    checks,
    capabilities,
    features: {
      ai: !capabilities.ai
        ? "disabled"
        : typeof env.AI?.run === "function" ||
            (env.APP_ENV === "test" &&
              localRateLimits(env) &&
              env.AI_TEST_BASE_URL === "http://127.0.0.1:3402")
          ? "configured"
          : "unconfigured",
      billing: !capabilities.billing
        ? "disabled"
        : billingConfigured(env)
          ? "configured"
          : "unconfigured",
    },
  };
}
