import { spawnSync } from "node:child_process";
for (const mode of ["none", "missing"]) {
  const child = spawnSync(
    process.execPath,
    [
      "scripts/test-runtime.mjs",
      "integration",
      "--payment-alerts-config",
      mode,
      ...process.argv.slice(2),
    ],
    { stdio: "inherit" },
  );
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
}
