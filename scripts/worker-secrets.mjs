import { spawnSync } from "node:child_process";
import { stripVTControlCharacters } from "node:util";
import { checkout } from "./local-paths.mjs";
import { pnpmCommand } from "./pnpm-command.mjs";

export function listWorkerSecrets(configPath, workerName, execute = spawnSync) {
  const command = pnpmCommand([
    "--filter",
    "@sextant/saas",
    "exec",
    "wrangler",
    "secret",
    "list",
    "--config",
    configPath,
  ]);
  const result = execute(command.executable, command.args, {
    cwd: checkout,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stderr = stripVTControlCharacters(String(result.stderr ?? ""));
  if (
    !result.error &&
    result.status === 1 &&
    stderr.includes(`Worker "${workerName}" not found.`) &&
    stderr.includes("If this is a new Worker, run `wrangler deploy` first to create it.")
  )
    return [];
  if (result.error || result.status !== 0)
    throw new Error("Could not list staging Worker secrets (provider details omitted)");
  try {
    const output = stripVTControlCharacters(String(result.stdout));
    const begin = output.search(/^\[/m);
    const secrets = JSON.parse(begin < 0 ? output : output.slice(begin));
    if (
      !Array.isArray(secrets) ||
      !secrets.every((secret) => secret && typeof secret.name === "string")
    )
      throw new Error();
    return secrets;
  } catch {
    throw new Error("Invalid staging Worker secret list (provider details omitted)");
  }
}
