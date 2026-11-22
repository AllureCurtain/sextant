import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { checkout, local } from "./local-paths.mjs";
import { authLogRecords, jsonEvents } from "./auth-log-filter.mjs";

const args = process.argv.slice(2);
let config = resolve(checkout, "apps/saas/wrangler.jsonc");
let reference;
for (let index = 0; index < args.length; index++) {
  if (args[index] === "--staging") config = resolve(local, "staging/saas.json");
  else if (args[index] === "--config" && args[index + 1]) config = resolve(args[++index]);
  else if (args[index] === "--reference" && args[index + 1]) {
    reference = args[++index];
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reference))
      throw new Error("Use the UUID reference shown on the sign-in error page");
  } else throw new Error("Usage: pnpm auth:logs [--staging | --config path] [--reference UUID]");
}

const child = spawn(
  process.platform === "win32" ? "pnpm.cmd" : "pnpm",
  ["--filter", "@sextant/saas", "exec", "wrangler", "tail", "--config", config, "--format", "json"],
  { cwd: checkout, stdio: ["ignore", "pipe", "pipe"] },
);
child.stdout.setEncoding("utf8");
child.stdout.on(
  "data",
  jsonEvents((envelope) => {
    for (const entry of authLogRecords(envelope, reference)) {
      console.log(JSON.stringify(entry));
    }
  }),
);
// Raw tail envelopes and stderr may include URLs/identifiers. Keep them private.
child.stderr.resume();
child.once("error", () => {
  console.error("Could not start Wrangler tail; check pnpm installation and Worker configuration.");
  process.exitCode = 1;
});
child.once("exit", (code) => {
  if (code) console.error("Wrangler tail failed; check Cloudflare login and Worker permissions.");
  process.exitCode = code ?? 0;
});
process.on("SIGINT", () => child.kill("SIGTERM"));
process.on("SIGTERM", () => child.kill("SIGTERM"));
