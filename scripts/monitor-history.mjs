import { appendFileSync } from "node:fs";
// Select only this workflow's completed run on main. PR artifacts are untrusted.
const response = await fetch(
  `https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/monitor.yml/runs?branch=main&status=completed&per_page=10`,
  {
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
    },
    signal: AbortSignal.timeout(10000),
  },
);
if (!response.ok) throw new Error("Monitor history unavailable");
const { workflow_runs: runs } = await response.json();
for (const run of runs) {
  if (!["schedule", "workflow_dispatch"].includes(run.event)) continue;
  const result = await fetch(
    `https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/runs/${run.id}/artifacts`,
    {
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
      },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!result.ok) throw new Error("Monitor state unavailable");
  if ((await result.json()).artifacts.some((a) => a.name === "ops-monitor-state" && !a.expired)) {
    appendFileSync(process.env.GITHUB_OUTPUT, `run_id=${run.id}\n`);
    break;
  }
}
