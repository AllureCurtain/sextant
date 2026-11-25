#!/usr/bin/env node
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { prepareUpdate, verifyUpdateBundle } from "./update-project.ts";

const { values } = parseArgs({
  options: {
    source: { type: "string" },
    target: { type: "string" },
    ref: { type: "string" },
    output: { type: "string" },
    "dry-run": { type: "boolean" },
    verify: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.log(`Usage: pnpm project:update --target PATH --ref REVISION [options]
  --source PATH   Local template Git root (default this command's checkout)
  --target PATH   Clean independent product Git root with sextant.project.json
  --ref REVISION  Explicit local template commit/tag/ref; must descend from baseline
  --output PATH   New review directory outside the product; never overwritten
  --dry-run       Read-only preview; --output is optional
  --verify        Verify an existing --output bundle; no other options allowed

Prepares source.patch, protected.patch, REVIEW.md and a completion manifest.
Does not apply patches, fetch, commit, push, install, migrate or deploy.
See docs/TEMPLATE-UPDATES.md before using the generated review bundle.`);
} else {
  try {
    if (values.verify) {
      if (!values.output || values.target || values.source || values.ref || values["dry-run"])
        throw new Error("Verification requires only --verify and --output.");
      const bundle = verifyUpdateBundle(values.output);
      console.log(
        `Bundle checksums match: ${bundle.from} → ${bundle.to}. Review contents and product HEAD before applying.`,
      );
    } else {
      if (!values.target || !values.ref) throw new Error("Provide --target and an explicit --ref.");
      prepareUpdate({
        source: values.source ?? resolve(import.meta.dirname, "../../.."),
        target: values.target,
        ref: values.ref,
        output: values.output,
        dryRun: values["dry-run"] ?? false,
      });
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Update preparation failed.");
    process.exitCode = 1;
  }
}
