#!/usr/bin/env node
import { parseArgs } from "node:util";
import { adoptionReport } from "./adoption-report.ts";
const { values } = parseArgs({
  options: { target: { type: "string" }, help: { type: "boolean", short: "h" } },
});
if (values.help) {
  console.log(
    "Usage: pnpm project:adoption [--target PATH]\nRead local creation/deployment evidence as sanitized JSON. Defaults to this directory. No network requests or writes; share only after review.",
  );
} else {
  try {
    console.log(JSON.stringify(adoptionReport(values.target ?? process.cwd()), null, 2));
  } catch {
    console.error(
      "Cannot read valid local adoption evidence. Use the original generated project with its creation state and matching manifest; do not fabricate missing records.",
    );
    process.exitCode = 1;
  }
}
