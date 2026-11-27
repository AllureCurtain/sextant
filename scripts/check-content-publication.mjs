import { execFileSync } from "node:child_process";
if (process.argv.includes("--head")) {
  const remote = execFileSync("git", ["ls-remote", "origin", "refs/heads/main"], {
    encoding: "utf8",
  })
    .trim()
    .split(/\s+/)[0];
  const current = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  if (!remote || current !== remote)
    throw new Error(
      "Main advanced; publish from its current revision instead of an older queued build",
    );
} else {
  const source = process.env.CONTENT_SOURCE || "local";
  if (!["local", "ghost", "both"].includes(source)) throw new Error("Invalid CONTENT_SOURCE");
  if ((process.env.GHOST_CONTENT_ENABLED === "true") !== (source !== "local"))
    throw new Error(
      "GHOST_CONTENT_ENABLED must agree with CONTENT_SOURCE; refusing an accidental content-source change",
    );
}
