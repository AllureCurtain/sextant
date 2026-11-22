import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { checkout, local, revision, run, state, writeJson } from "./local-paths.mjs";

const directory = resolve(local, "acceptance", `persistence-${Date.now()}`);
const origin = "http://localhost:3000";
let child;
async function start(label) {
  const log = createWriteStream(resolve(directory, `${label}.log`), { mode: 0o600 });
  child = spawn(
    process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    ["--filter", "@sextant/saas", "exec", "vite", "dev", "--port", "3000", "--strictPort"],
    {
      cwd: checkout,
      env: { ...process.env, SEXTANT_STATE_DIR: state, SEXTANT_WRANGLER_CONFIG: "" },
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${origin}/api/health`)).ok) return;
    } catch {
      /* Starting. */
    }
    await new Promise((done) => setTimeout(done, 300));
  }
  throw new Error("Local Worker did not become ready");
}
async function stop() {
  if (!child) return;
  const current = child;
  child = undefined;
  const exited = new Promise((done) => current.once("exit", done));
  try {
    process.kill(process.platform === "win32" ? current.pid : -current.pid, "SIGTERM");
    await exited;
  } catch {
    /* Already stopped. */
  }
  await new Promise((done) => setTimeout(done, 500));
}
try {
  await fetch(`${origin}/api/health`);
  throw new Error("Port 3000 is in use; stop your existing local server before this check");
} catch (error) {
  if (error.message.startsWith("Port 3000")) throw error;
}
writeJson(resolve(directory, "started.json"), { revision: revision(), state });
run(["db:migrate:local"]);
try {
  await start("before-restart");
  const fixture = {
    name: "Local Persistence",
    email: `persistence-${Date.now()}@example.test`,
    password: randomBytes(18).toString("base64url"),
  };
  const response = await fetch(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(fixture),
  });
  if (!response.ok) throw new Error("Local registration failed");
  const cookie = response.headers
    .getSetCookie()
    .map((item) => item.split(";")[0])
    .join("; ");
  const headers = {
    Cookie: cookie,
    Origin: origin,
    "Content-Type": "application/json",
    "Idempotency-Key": crypto.randomUUID(),
  };
  const orderResponse = await fetch(`${origin}/api/checkout`, {
    method: "POST",
    headers,
    body: JSON.stringify({ productCode: "credit-pack" }),
  });
  if (!orderResponse.ok) throw new Error("Local Stripe test checkout creation failed");
  const { orderId } = await orderResponse.json();
  const consume = await fetch(`${origin}/api/credits/consume`, { method: "POST", headers });
  if (!consume.ok) throw new Error("Local consumption failed");
  writeJson(resolve(directory, "private-fixture.json"), { ...fixture, cookie });
  const inspect = async () => ({
    entitlement: await fetch(`${origin}/api/entitlement`, { headers }).then((result) =>
      result.json(),
    ),
    order: await fetch(`${origin}/api/orders/${orderId}`, { headers }).then((result) =>
      result.json(),
    ),
    ledger: await fetch(`${origin}/api/credits/ledger`, { headers }).then((result) =>
      result.json(),
    ),
  });
  const before = await inspect();
  await stop();
  await start("after-restart");
  const after = await inspect();
  if (
    JSON.stringify(before) !== JSON.stringify(after) ||
    after.entitlement.credits !== 9 ||
    after.order.order.id !== orderId
  )
    throw new Error("Persisted order/credit state differs after restart");
  writeJson(resolve(directory, "result.json"), {
    revision: revision(),
    passed: true,
    restartVerified: true,
    stateDirectory: state,
    before,
    after,
  });
  console.log(`Persistence verified after Worker restart. Evidence: ${directory}/result.json`);
} finally {
  await stop();
}
