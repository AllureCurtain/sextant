#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import manifest from "./package.json" with { type: "json" };

const revision = manifest.templateRevision;
if (process.argv[2] === "--version" || process.argv[2] === "-v") {
  console.log(`create-sextant ${manifest.version} (template ${revision})`);
  process.exit(0);
}
const upstream = "https://github.com/AllureCurtain/sextant.git";
const [target, ...options] = process.argv.slice(2);
if (!target || ["--help", "-h"].includes(target)) {
  console.log(
    "Usage: pnpm create sextant DIRECTORY [creator options]\nExamples: --preset subscription-saas --payment creem|alipay|wechat, --preset free-tool, --brand NAME, --yes, --resume\nRequires Git, Node 22.23.4+ and pnpm 12.16.1. Downloads the release template from GitHub.\nSee https://github.com/AllureCurtain/sextant/blob/" +
      revision +
      "/docs/PROJECT-CREATION.md",
  );
  process.exit(target ? 0 : 1);
}
if (target.startsWith("-") || options.some((arg) => /^--(ref|target)(=|$)/.test(arg))) {
  console.error(
    "Provide the destination as the first argument. Each launcher release pins its template revision.",
  );
  process.exit(1);
}

const directory = mkdtempSync(join(tmpdir(), "create-sextant-"));
try {
  execFileSync("git", ["init", "--quiet"], { cwd: directory });
  execFileSync("git", ["fetch", "--quiet", "--depth=1", upstream, revision], {
    cwd: directory,
    stdio: "inherit",
  });
  const fetched = execFileSync("git", ["rev-parse", "FETCH_HEAD"], {
    cwd: directory,
    encoding: "utf8",
  }).trim();
  if (fetched !== revision)
    throw new Error("Fetched template revision does not match this release.");
  execFileSync("git", ["checkout", "--quiet", "--detach", revision], { cwd: directory });
  // pnpm create exposes its native executable or JavaScript entry on every platform.
  const entry = process.env.npm_execpath;
  const pnpmEntry =
    entry && /pnpm(?:-native)?(?:\.(?:[cm]?js|exe))?$/i.test(entry) ? entry : undefined;
  const executable =
    pnpmEntry && /\.[cm]?js$/i.test(pnpmEntry) ? process.execPath : (pnpmEntry ?? "pnpm");
  const prefix = executable === process.execPath ? [pnpmEntry] : [];
  execFileSync(
    executable,
    [
      ...prefix,
      "--filter",
      "sextant",
      "--filter",
      "@sextant/deploy-cli",
      "install",
      "--frozen-lockfile",
      "--ignore-scripts",
    ],
    { cwd: directory, stdio: "inherit" },
  );
  const result = spawnSync(
    executable,
    [...prefix, "project:create", "--target", resolve(target), ...options],
    { cwd: directory, stdio: "inherit" },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
