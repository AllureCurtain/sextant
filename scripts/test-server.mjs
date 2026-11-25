import { createServer } from "node:net";

/** Check both loopback families; never stop another process to acquire a test port. */
export async function assertPortsAvailable(ports) {
  for (const port of ports) {
    for (const host of ["127.0.0.1", "::1"]) {
      await new Promise((resolve, reject) => {
        const probe = createServer();
        probe.once("error", (error) => {
          if (host === "::1" && ["EAFNOSUPPORT", "EADDRNOTAVAIL"].includes(error.code)) resolve();
          else
            reject(
              new Error(
                `Test port ${port} is unavailable. Stop the previous preview or test run before retrying.`,
              ),
            );
        });
        probe.listen({ port, host, exclusive: true }, () =>
          probe.close((error) => (error ? reject(error) : resolve())),
        );
      });
    }
  }
}

/** A healthy old server must never stand in for the newly spawned test runtime. */
export async function waitForTestServer(
  url,
  { child, revision, attempts = 120, delayMs = 500 } = {},
) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (child && (child.exitCode !== null || child.signalCode !== null))
      throw new Error("Test server exited before readiness");
    let response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(2000) });
    } catch {
      /* Startup may not have bound the port. */
    }
    if (response?.ok) {
      if (revision) {
        let metadata;
        try {
          metadata = await response.json();
        } catch {
          throw new Error("Test readiness returned invalid metadata");
        }
        if (metadata.environment !== "test" || metadata.revision !== revision)
          throw new Error("Test readiness belongs to a different runtime");
      } else await response.body?.cancel();
      if (child && (child.exitCode !== null || child.signalCode !== null))
        throw new Error("Test server exited during readiness");
      return;
    }
    await response?.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw new Error("Test server did not become ready");
}
