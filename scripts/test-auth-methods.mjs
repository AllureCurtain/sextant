import { run } from "./local-paths.mjs";
for (const mode of ["none", "oauth"]) {
  run([
    "exec",
    "node",
    "scripts/test-runtime.mjs",
    "e2e",
    "--auth-methods",
    mode,
    ...(process.argv.includes("--postgres") ? ["--postgres"] : []),
  ]);
}
