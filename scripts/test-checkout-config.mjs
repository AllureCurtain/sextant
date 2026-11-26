import { spawnSync } from "node:child_process";
for (const mode of ["missing-webhook", "unknown-provider", "configured"]) {
  const child = spawnSync(
    process.execPath,
    [
      "scripts/test-runtime.mjs",
      "integration",
      "--checkout-config",
      mode,
      ...process.argv.slice(2),
    ],
    { stdio: "inherit" },
  );
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
}
