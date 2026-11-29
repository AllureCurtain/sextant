import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { creationProgress } from "./create-project.ts";

/** Local evidence is self-reported, never a verified customer count or browser attribution. */
export function adoptionReport(target: string) {
  const root = resolve(target);
  const progress = creationProgress(root);
  const receiptPath = resolve(root, ".sextant.local/adoption-deployment.json");
  let deployment: { recorded: boolean; verifiedAt: string | null; database: string | null } = {
    recorded: progress.completed.includes("deploy"),
    verifiedAt: null,
    database: null,
  };
  if (existsSync(receiptPath)) {
    const receipt = JSON.parse(readFileSync(receiptPath, "utf8"));
    if (
      receipt.version !== 1 ||
      receipt.projectId !== progress.id ||
      !["d1", "postgres"].includes(receipt.database) ||
      typeof receipt.verifiedAt !== "string" ||
      !Number.isFinite(Date.parse(receipt.verifiedAt)) ||
      new Date(receipt.verifiedAt).toISOString() !== receipt.verifiedAt ||
      Date.parse(receipt.verifiedAt) > Date.now()
    )
      throw new Error("Invalid or unrelated local deployment receipt.");
    deployment = { recorded: true, verifiedAt: receipt.verifiedAt, database: receipt.database };
  }
  return {
    version: 1,
    evidence: "local-self-report",
    templateRevision: progress.templateRevision,
    preset: progress.preset,
    milestones: {
      exported: true,
      dependenciesInstalled: progress.completed.includes("install"),
      localDatabaseMigrated: progress.completed.includes("migrate"),
      deployment,
    },
    limits:
      "Recorded CLI completions only; false means no recorded evidence. No current health check, unique adopter count, browser attribution or network submission.",
  };
}
