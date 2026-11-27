import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createHmac, randomBytes } from "node:crypto";
import { createWriteStream, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { checkout, local, revision, writeJson } from "./local-paths.mjs";
import { pnpmCommand } from "./pnpm-command.mjs";
import { assertPortsAvailable } from "./test-server.mjs";

const port = 8789;
const receiverPort = 8790;
await assertPortsAvailable([port, receiverPort]);
const directory = resolve(local, "trigger-runs", `${Date.now()}-${randomBytes(3).toString("hex")}`);
await mkdir(directory, { recursive: true });
const config = resolve(directory, "wrangler.json");
const secret = randomBytes(32).toString("hex");
const configuration = {
  name: "sextant-trigger-test",
  main: resolve(checkout, "packages/content-trigger/src/index.ts"),
  compatibility_date: /compatibility_date\s*=\s*"([^"\n]+)"/.exec(
    readFileSync(resolve(checkout, "packages/content-trigger/wrangler.toml"), "utf8"),
  )[1],
  durable_objects: { bindings: [{ name: "REBUILD", class_name: "ContentRebuild" }] },
  migrations: [{ tag: "v1", new_sqlite_classes: ["ContentRebuild"] }],
};
writeJson(config, configuration);
// Deliberately omit GitHub dispatch configuration: no external mutation is possible.
await writeFile(resolve(directory, ".dev.vars"), `GHOST_WEBHOOK_SECRET=${secret}\n`, {
  mode: 0o600,
});
const origin = `http://127.0.0.1:${port}`;
let child,
  receiver,
  passed = false;
const deliveries = [];
async function start() {
  const command = pnpmCommand([
    "--filter",
    "@sextant/content-trigger",
    "exec",
    "wrangler",
    "dev",
    "--config",
    config,
    "--port",
    String(port),
    "--ip",
    "127.0.0.1",
    "--inspector-port",
    "0",
    "--persist-to",
    resolve(directory, "state"),
  ]);
  child = spawn(command.executable, command.args, {
    cwd: checkout,
    env: process.env,
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const log = createWriteStream(resolve(directory, "worker.log"), { flags: "a", mode: 0o600 });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  // Read authenticated state to prove the actual Durable Object is available.
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error("Trigger exited before readiness");
    try {
      if ((await status()).status === 200) return;
    } catch {
      /* Starting. */
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error("Trigger did not become ready");
}
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((done) => child.once("exit", done));
  process.kill(process.platform === "win32" ? child.pid : -child.pid, "SIGTERM");
  await exited;
}
function status(authorized = true) {
  return fetch(origin + "/status", {
    headers: authorized ? { Authorization: `Bearer ${secret}` } : {},
    signal: AbortSignal.timeout(2000),
  });
}
function send(body, valid = true) {
  const at = String(Date.now());
  const hash = createHmac("sha256", valid ? secret : "wrong-secret")
    .update(body + at)
    .digest("hex");
  return fetch(origin + "/webhook", {
    method: "POST",
    headers: { "X-Ghost-Signature": `sha256=${hash}, t=${at}` },
    body,
    signal: AbortSignal.timeout(2000),
  });
}
try {
  await start();
  assert.equal((await status(false)).status, 401);
  const body = JSON.stringify({ event: "post.published", post: { current: { id: "test-post" } } });
  assert.equal((await send(body, false)).status, 401);
  assert.equal((await send(JSON.stringify({ event: "member.added" }))).status, 200);
  assert.equal((await send(body)).status, 202);
  assert.deepEqual(await (await send(body)).json(), { accepted: true, duplicate: true });
  assert.equal((await (await status()).json()).pending, true);
  await stop();
  await start();
  assert.deepEqual(await (await send(body)).json(), { accepted: true, duplicate: true });
  // Real workerd storage and alarm delivery must survive the process restart.
  let result;
  for (let i = 0; i < 160; i++) {
    result = await (await status()).json();
    if (!result.pending) break;
    await new Promise((done) => setTimeout(done, 250));
  }
  assert.deepEqual(result, { pending: false, attempts: 0, lastDispatch: null, failed: true });
  await stop();
  receiver = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    deliveries.push({ method: request.method, path: request.url, body: JSON.parse(body) });
    response.writeHead(204);
    response.end();
  });
  await new Promise((done) => receiver.listen(receiverPort, "127.0.0.1", done));
  const entry = resolve(directory, "dispatch-entry.ts");
  await writeFile(
    entry,
    `
import handler, { ContentRebuild } from ${JSON.stringify(resolve(checkout, "packages/content-trigger/src/index.ts"))};
// Preserve native fetch receiver checks while redirecting only the fixture URL.
const nativeFetch = globalThis.fetch;
globalThis.fetch = new Proxy(nativeFetch, {
  apply(target, receiver, args) {
    if (args[0] !== "https://api.github.com/repos/example/content/actions/workflows/content-rebuild.yml/dispatches")
      throw new Error("Unexpected external request");
    return Reflect.apply(target, receiver, ["http://127.0.0.1:${receiverPort}/dispatch", args[1]]);
  }
});
export { ContentRebuild };
export default handler;
`,
  );
  writeJson(config, {
    ...configuration,
    main: entry,
    vars: {
      GITHUB_ACTIONS_TOKEN: "isolated-fixture-token",
      GITHUB_REPOSITORY: "example/content",
      GITHUB_REF: "main",
    },
  });
  await start();
  const dispatchBody = JSON.stringify({
    event: "post.published",
    post: { current: { id: "dispatch-post" } },
  });
  assert.equal((await send(dispatchBody)).status, 202);
  for (let i = 0; i < 160; i++) {
    result = await (await status()).json();
    if (!result.pending) break;
    await new Promise((done) => setTimeout(done, 250));
  }
  assert.equal(result.pending, false);
  assert.equal(result.failed, false);
  assert.equal(result.attempts, 1);
  assert.equal(typeof result.lastDispatch, "number");
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].method, "POST");
  assert.equal(deliveries[0].body.ref, "main");
  assert.match(deliveries[0].body.inputs.source_event, /^[a-f0-9]{64}$/);
  passed = true;
  console.log(
    "Real trigger runtime passed: authorization, signatures, deduplication, process restart, durable alarm, missing-configuration failure and native-fetch dispatch.",
  );
} finally {
  await stop();
  receiver?.closeAllConnections();
  receiver?.close();
  writeJson(resolve(directory, "result.json"), {
    revision: revision(),
    passed,
    completedAt: new Date().toISOString(),
    externalDispatch: false,
    nativeFetchDispatch: deliveries.length === 1,
  });
  console.log(`Trigger evidence: ${directory}`);
}
