import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { auditDeployment } from "./deployed-audit.ts";

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { output: { type: "string" }, help: { type: "boolean" } },
  });
  if (values.help || !positionals.length) {
    console.log(
      "Usage: pnpm audit:discovery <public-https-url> [url ...] [--output private/report.json]\nUp to 6 pages across 2 origins. Homepages are probed with synthetic crawler UAs. Exit 0: passed/review, 1: failed checks, 2: invalid invocation. No indexing or real bot verification is implied.",
    );
    process.exitCode = values.help ? 0 : 2;
  } else {
    const report = await auditDeployment(positionals);
    if (values.output) {
      await mkdir(dirname(values.output), { recursive: true });
      await writeFile(values.output, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
    }
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === "failed" ? 1 : 0;
  }
} catch {
  console.error(
    "Audit could not start or save its report. Use explicit public HTTPS URLs without credentials, query strings or fragments; check the output path and --help.",
  );
  process.exitCode = 2;
}
