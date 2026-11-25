import { createServer } from "node:http";
import { expect, test } from "vitest";
import { assertPortsAvailable, waitForTestServer } from "./test-server.mjs";
async function server(body: unknown) {
  const instance = createServer((_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(body));
  });
  await new Promise<void>((resolve) => instance.listen(0, "127.0.0.1", resolve));
  const address = instance.address();
  if (typeof address !== "object" || !address) throw new Error("Missing address");
  return {
    instance,
    port: address.port,
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        instance.close((error) => (error ? reject(error) : resolve())),
      ),
  };
}
test("occupied test ports fail without stopping the unrelated server", async () => {
  const current = await server({ ok: true });
  try {
    await expect(assertPortsAvailable([current.port])).rejects.toThrow("unavailable");
    expect((await fetch(current.url)).status).toBe(200);
  } finally {
    await current.close();
  }
  await expect(assertPortsAvailable([current.port])).resolves.toBeUndefined();
});
test("readiness requires the current run even when a stale server returns 200", async () => {
  const current = await server({ environment: "test", revision: "previous-run" });
  try {
    await expect(
      waitForTestServer(current.url, { revision: "this-run", attempts: 1 }),
    ).rejects.toThrow("different runtime");
    await expect(
      waitForTestServer(current.url, { revision: "previous-run", attempts: 1 }),
    ).resolves.toBeUndefined();
  } finally {
    await current.close();
  }
});
test("a production response or exited child cannot pass test readiness", async () => {
  const current = await server({ environment: "production", revision: "this-run" });
  try {
    await expect(
      waitForTestServer(current.url, { revision: "this-run", attempts: 1 }),
    ).rejects.toThrow("different runtime");
    await expect(
      waitForTestServer(current.url, { child: { exitCode: 1, signalCode: null }, attempts: 1 }),
    ).rejects.toThrow("exited");
  } finally {
    await current.close();
  }
});
