import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { pathToFileURL } from "node:url";
import { pnpmCommand } from "./pnpm-command.mjs";
import { jobsConfig } from "./jobs-config.mjs";

export function ensureJobQueues(workerName, configPath, execute = spawnSync) {
  const config = jobsConfig(workerName);
  const run = (args) => {
    const command = pnpmCommand([
      "--filter",
      "@sextant/saas",
      "exec",
      "wrangler",
      ...args,
      "--config",
      configPath,
    ]);
    return execute(command.executable, command.args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  };
  // Provision the dead-letter destination before its producer queue.
  for (const name of [config.consumers[0].dead_letter_queue, config.producers[0].queue]) {
    let info = run(["queues", "info", name]);
    if (info.error) throw new Error("Queue lookup failed (provider details omitted)");
    if (info.status !== 0) {
      const error = stripVTControlCharacters(String(info.stderr));
      if (info.status !== 1 || !error.includes(`Queue "${name}" does not exist.`))
        throw new Error("Queue lookup failed (provider details omitted)");
      const created = run(["queues", "create", name, "--message-retention-period-secs", "86400"]);
      if (created.error || created.status !== 0)
        throw new Error("Queue creation failed (provider details omitted)");
      info = run(["queues", "info", name]);
    }
    if (
      info.error ||
      info.status !== 0 ||
      !stripVTControlCharacters(String(info.stdout)).split(/\r?\n/).includes(`Queue Name: ${name}`)
    )
      throw new Error("Queue verification failed (provider details omitted)");
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { values } = parseArgs({
      options: { worker: { type: "string" }, config: { type: "string" } },
    });
    const configPath = resolve(
      values.config ?? process.env.SEXTANT_WRANGLER_CONFIG ?? "apps/saas/wrangler.jsonc",
    );
    const { parse } = createRequire(
      resolve(import.meta.dirname, "../packages/deploy-cli/package.json"),
    )("jsonc-parser");
    const errors = [];
    const config = parse(readFileSync(configPath, "utf8"), errors, { allowTrailingComma: true });
    if (errors.length) throw new Error("Invalid queue configuration");
    ensureJobQueues(values.worker ?? config.name, configPath);
    console.log("Dedicated job queues are ready");
  } catch {
    console.error("Job queue setup failed; verify destination and Queues permissions");
    process.exitCode = 1;
  }
}
