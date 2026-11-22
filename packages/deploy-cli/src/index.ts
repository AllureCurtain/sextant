#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { isMissingWorkerError, projectSettings, runSetup, type RunOptions } from "./setup.js";

const root = resolve(import.meta.dirname, "../../..");
const { values } = parseArgs({
  options: {
    name: { type: "string" },
    subdomain: { type: "string" },
    "account-id": { type: "string" },
    "dry-run": { type: "boolean" },
    "setup-only": { type: "boolean" },
    yes: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.log(
    "Usage: sextant-deploy [--name project] [--subdomain account] [--account-id id] [--dry-run] [--setup-only] [--yes]",
  );
  process.exit(0);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
let closed = false;
rl.once("close", () => {
  closed = true;
});
async function ask(question: string, fallback = "") {
  if (closed || !process.stdin.isTTY) return fallback;
  const answer = await Promise.race([
    rl.question(`${question}${fallback ? ` [${fallback}]` : ""}: `),
    new Promise<string>((done) => rl.once("close", () => done(""))),
  ]);
  return answer.trim() || fallback;
}

function run(args: string[], options: RunOptions = {}) {
  console.log(`$ pnpm ${args.join(" ")}`);
  const pnpmScript = process.env.npm_execpath;
  if (process.platform === "win32" && !pnpmScript) {
    throw new Error("Run this CLI through pnpm deploy:setup on Windows");
  }
  try {
    return execFileSync(
      pnpmScript ? process.execPath : "pnpm",
      pnpmScript ? [pnpmScript, ...args] : args,
      {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, ...options.env },
        input: options.input,
        stdio:
          options.private || options.missingWorker
            ? ["pipe", "pipe", "pipe"]
            : options.capture
              ? ["inherit", "pipe", "inherit"]
              : "inherit",
      },
    );
  } catch (error) {
    if (options.missingWorker && isMissingWorkerError(error, options.missingWorker)) return "[]";
    throw new Error(`Command failed: pnpm ${args.join(" ")} (provider values omitted)`);
  }
}

try {
  const dryRun = values["dry-run"] ?? false;
  const name =
    values.name ??
    (values.yes || dryRun ? basename(root) : await ask("Project name", basename(root)));
  const subdomain =
    values.subdomain ??
    (dryRun ? "your-subdomain" : values.yes ? "" : await ask("Cloudflare workers.dev subdomain"));
  const settings = projectSettings(name, subdomain);
  const deploy =
    !values["setup-only"] &&
    (values.yes || dryRun || (await ask("Deploy now? (y/N)")).toLowerCase() === "y");
  runSetup({
    root,
    settings,
    accountId: values["account-id"] ?? process.env.CLOUDFLARE_ACCOUNT_ID,
    dryRun,
    deploy,
    read: (path) => readFileSync(path, "utf8"),
    write: (path, text) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text, { mode: 0o600 });
    },
    run,
    log: console.log,
  });
  console.log(`SaaS: ${settings.saasUrl}\nContent: ${settings.contentUrl}`);
  if (!deploy && !dryRun) {
    console.log(
      "To deploy, rerun setup with --yes; remote migrations and the auth secret are handled before deploy.",
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Deployment setup failed");
  process.exitCode = 1;
} finally {
  rl.close();
}
