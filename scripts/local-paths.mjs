import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseEnv } from "node:util";
import { pnpmCommand } from "./pnpm-command.mjs";

export const checkout = resolve(import.meta.dirname, "..");
export const primary = existsSync(resolve(checkout, ".git"))
  ? dirname(
      execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
        cwd: checkout,
        encoding: "utf8",
      }).trim(),
    )
  : checkout;
export const local = resolve(primary, ".sextant.local");
export const state = process.env.SEXTANT_STATE_DIR ?? resolve(local, "worker-state");
export const saas = resolve(checkout, "apps/saas");

export function run(args, options = {}) {
  const command = pnpmCommand(args);
  const result = spawnSync(command.executable, command.args, {
    cwd: checkout,
    encoding: "utf8",
    stdio: "inherit",
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Command failed: pnpm ${args.join(" ")}`);
  return result.stdout;
}

export function wrangler(args, options = {}) {
  return run(["--filter", "@sextant/saas", "exec", "wrangler", ...args], options);
}

export function rootEnv() {
  const path = resolve(primary, ".env");
  return existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
}

export function saveRootEnv(patch) {
  const path = resolve(primary, ".env");
  let content = readFileSync(path, "utf8");
  for (const [key, value] of Object.entries(patch)) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(key) || /[\r\n"\\]/.test(value)) {
      throw new Error("Invalid environment entry");
    }
    const line = `${key}="${value}"`;
    const pattern = new RegExp(`^${key}=.*$`, "m");
    content = pattern.test(content)
      ? content.replace(pattern, () => line)
      : content + `\n${line}\n`;
  }
  writeFileSync(path, content, { mode: 0o600 });
}

export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
}

export function revision() {
  if (!existsSync(resolve(checkout, ".git"))) {
    try {
      return JSON.parse(readFileSync(resolve(checkout, "sextant.project.json"), "utf8"))
        .templateRevision;
    } catch {
      return "unversioned";
    }
  }
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: checkout,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch {
    return "unversioned";
  }
}
