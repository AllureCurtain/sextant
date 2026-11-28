import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { pnpmCommand } from "./pnpm-command.mjs";
import { licenseFailures } from "./license-policy.mjs";

const root = resolve(import.meta.dirname, "..");
const { exceptions } = JSON.parse(
  await readFile(resolve(root, "docs/license-exceptions.json"), "utf8"),
);
for (const entry of exceptions) {
  const file = resolve(root, entry.notice);
  if (!file.startsWith(resolve(root, "docs/licenses") + sep))
    throw new Error("Invalid notice path");
  if (!(await readFile(file, "utf8")).trim()) throw new Error(`Empty notice: ${entry.notice}`);
}
const command = pnpmCommand(["-r", "licenses", "list", "--json"]);
const report = JSON.parse(
  execFileSync(command.executable, command.args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  }),
);
const failures = licenseFailures(report, exceptions);
if (failures.length) throw new Error(`Unreviewed dependency licenses:\n${failures.join("\n")}`);
const count = Object.values(report).reduce((sum, entries) => sum + entries.length, 0);
console.log(
  `License declarations passed: ${count} installed workspace packages; exceptions are exact package/version/license matches.`,
);
