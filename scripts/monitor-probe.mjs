import { performance } from "node:perf_hooks";

export function monitorConfig(env) {
  const url = new URL(env.OPS_MONITOR_URL);
  if (
    url.protocol !== "https:" ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error("Use an HTTPS monitor origin");
  if (
    !env.OPS_TOKEN ||
    env.OPS_TOKEN.length < 32 ||
    !env.OPS_SYNTHETIC_EMAIL ||
    !env.OPS_SYNTHETIC_PASSWORD
  )
    throw new Error("Missing monitor credentials");
  return {
    origin: url.origin,
    token: env.OPS_TOKEN,
    email: env.OPS_SYNTHETIC_EMAIL,
    password: env.OPS_SYNTHETIC_PASSWORD,
  };
}

/** Read-only business probe; synthetic account creation is a separate setup action. */
export async function probeMonitor(config, fetcher = fetch) {
  const checks = {
    readiness: "failed",
    signIn: "failed",
    entitlement: "failed",
    files: "failed",
    logout: "failed",
  };
  const started = performance.now();
  const responses = {};
  let cookie;
  const request = async (path, options = {}) => {
    try {
      const response = await fetcher(new URL(path, config.origin), {
        ...options,
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
        headers: {
          Origin: config.origin,
          "Content-Type": "application/json",
          ...(cookie ? { Cookie: cookie } : {}),
          ...options.headers,
        },
      });
      responses[path] = response.status;
      if ([301, 302, 303, 307, 308].includes(response.status))
        throw new Error("Unexpected monitor redirect");
      return response;
    } catch {
      responses[path] = "transport-failed";
      throw new Error("Monitor transport unavailable");
    }
  };
  try {
    const response = await request("/api/ready", {
      headers: { Authorization: `Bearer ${config.token}` },
    });
    if (response.ok && (await response.json()).ready === true) checks.readiness = "ok";
  } catch {
    /* Fixed labels only. */
  }
  try {
    const response = await request("/api/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify({ email: config.email, password: config.password }),
    });
    if (!response.ok || !(await response.json()).user?.id) throw new Error();
    cookie = response.headers
      .getSetCookie()
      .map((entry) => entry.split(";")[0])
      .join("; ");
    if (!cookie) throw new Error();
    checks.signIn = "ok";
    await Promise.allSettled([
      (async () => {
        const result = await request("/api/entitlement");
        const data = await result.json();
        if (
          result.ok &&
          Number.isSafeInteger(data.credits) &&
          Number.isSafeInteger(data.creditDebt)
        )
          checks.entitlement = "ok";
      })(),
      (async () => {
        const result = await request("/api/files");
        if (result.ok && Array.isArray((await result.json()).files)) checks.files = "ok";
      })(),
    ]);
  } catch {
    /* Never log response bodies, credentials or cookies. */
  } finally {
    if (cookie) {
      try {
        if ((await request("/api/auth/sign-out", { method: "POST", body: "{}" })).ok)
          checks.logout = "ok";
      } catch {
        /* Report failed logout without exposing the session. */
      }
    }
  }
  return {
    healthy: Object.values(checks).every((value) => value === "ok"),
    checks,
    responses,
    elapsedMs: Math.round(performance.now() - started),
  };
}
