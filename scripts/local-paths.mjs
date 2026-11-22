import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseEnv } from "node:util";

export const checkout = resolve(import.meta.dirname, "..");
export const primary = dirname(
  execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
    cwd: checkout,
    encoding: "utf8",
  }).trim(),
);
export const local = resolve(primary, ".sextant.local");
export const state = process.env.SEXTANT_STATE_DIR ?? resolve(local, "worker-state");
export const saas = resolve(checkout, "apps/saas");

export function run(args, options = {}) {
  const pnpmScript = process.env.npm_execpath;
  if (process.platform === "win32" && !pnpmScript) {
    throw new Error("Run this command through its pnpm script on Windows");
  }
  const result = spawnSync(
    pnpmScript ? process.execPath : "pnpm",
    pnpmScript ? [pnpmScript, ...args] : args,
    {
      cwd: checkout,
      encoding: "utf8",
      stdio: "inherit",
      ...options,
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Command failed: pnpm ${args.join(" ")}`);
  return result.stdout;
}

export function wrangler(args, options = {}) {
  return run(["--filter", "@sextant/saas", "exec", "wrangler", ...args], options);
}

export function rootEnv() {
  return parseEnv(readFileSync(resolve(primary, ".env"), "utf8"));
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
  return execFileSync("git", ["rev-parse", "HEAD"], { cwd: checkout, encoding: "utf8" }).trim();
}
