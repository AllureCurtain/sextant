import { spawn } from "node:child_process";
import { createWriteStream, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { checkout, local, rootEnv, writeJson, revision } from "./local-paths.mjs";

const env = rootEnv();
const directory = resolve(local, "acceptance", `stripe-${Date.now()}`);
writeJson(resolve(directory, "run.json"), {
  revision: revision(),
  startedAt: new Date().toISOString(),
  saasUrl: env.STAGING_SAAS_SITE_URL,
  contentUrl: env.STAGING_CONTENT_SITE_URL,
});
const raw = resolve(directory, "private-playwright.log");
const log = createWriteStream(raw, { mode: 0o600 });
const child = spawn(
  process.platform === "win32" ? "pnpm.cmd" : "pnpm",
  [
    "exec",
    "playwright",
    "test",
    "--config",
    "playwright.acceptance.config.mjs",
    ...process.argv.slice(2).filter((item) => item !== "--"),
  ],
  {
    cwd: checkout,
    env: { ...process.env, SEXTANT_ACCEPTANCE_RUN: directory },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
child.stdout.pipe(log);
child.stderr.pipe(log);
const code = await new Promise((done) => child.once("exit", done));
await new Promise((done) => log.end(done));
let text = readFileSync(raw, "utf8");
for (const [name, value] of Object.entries(env))
  if (value && /SECRET|KEY|TOKEN/.test(name) && value.length > 8)
    text = text.replaceAll(value, "[REDACTED]");
text = text.replace(
  /https:\/\/(?:checkout|billing)\.stripe\.com\/[^\s"<>]+/g,
  "https://stripe.com/[REDACTED-CHECKOUT-OR-PORTAL]",
);
writeFileSync(resolve(directory, "playwright.log"), text, { mode: 0o600 });
writeJson(resolve(directory, "result.json"), {
  revision: revision(),
  passed: code === 0,
  completedAt: new Date().toISOString(),
});
console.log(
  `Stripe sandbox acceptance ${code === 0 ? "passed" : "needs investigation"}. Sanitized evidence: ${directory}`,
);
process.exitCode = code === 0 ? 0 : 1;
