import { parseArgs } from "node:util";
import { performance } from "node:perf_hooks";
try {
  const { values } = parseArgs({
    options: {
      url: { type: "string" },
      ready: { type: "boolean" },
      requests: { type: "string", default: "20" },
      concurrency: { type: "string", default: "2" },
    },
  });
  const origin = new URL(values.url);
  if (
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/" ||
    !(
      origin.protocol === "https:" ||
      (origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))
    )
  )
    throw new Error();
  const count = Number(values.requests),
    concurrency = Number(values.concurrency);
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 100 ||
    !Number.isInteger(concurrency) ||
    concurrency < 1 ||
    concurrency > 5
  )
    throw new Error();
  if (values.ready && (!process.env.OPS_TOKEN || process.env.OPS_TOKEN.length < 32))
    throw new Error();
  const latencies = [],
    statuses = {};
  let next = 0,
    failures = 0;
  const start = performance.now();
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next++ < count) {
        const began = performance.now();
        try {
          const response = await fetch(
            new URL(values.ready ? "/api/ready" : "/api/health", origin),
            {
              redirect: "error",
              signal: AbortSignal.timeout(5000),
              headers: values.ready ? { Authorization: `Bearer ${process.env.OPS_TOKEN}` } : {},
            },
          );
          statuses[response.status] = (statuses[response.status] ?? 0) + 1;
          const data = await response.json();
          if (
            !response.ok ||
            (values.ready ? data.ready !== true : typeof data.revision !== "string")
          )
            failures++;
        } catch {
          failures++;
          statuses.network = (statuses.network ?? 0) + 1;
        }
        latencies.push(Math.round(performance.now() - began));
      }
    }),
  );
  latencies.sort((a, b) => a - b);
  console.log(
    JSON.stringify(
      {
        origin: origin.origin,
        probe: values.ready ? "readiness" : "liveness",
        requests: count,
        concurrency,
        failures,
        statuses,
        elapsedMs: Math.round(performance.now() - start),
        p50Ms: latencies[Math.ceil(count * 0.5) - 1],
        p95Ms: latencies[Math.ceil(count * 0.95) - 1],
        maxMs: latencies.at(-1),
      },
      null,
      2,
    ),
  );
  if (failures) process.exitCode = 1;
} catch {
  console.error(
    "Probe failed: provide an HTTPS origin, 1–100 requests, 1–5 concurrency and OPS_TOKEN for readiness. Details omitted.",
  );
  process.exitCode = 1;
}
