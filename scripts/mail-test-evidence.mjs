import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const timeoutFile = "mailbox-timeouts.jsonl";
const mailKinds = new Set(["welcome", "verification", "reset", "other"]);
const jobStates = new Set(["pending", "processing", "sent", "failed", "expired"]);

function httpStatus(value) {
  return Number.isInteger(value) && value >= 100 && value <= 599;
}

function timeoutEvidence(item) {
  if (!mailKinds.has(item?.kind) || !Array.isArray(item.outbox)) return;
  const outbox = [];
  for (const job of item.outbox) {
    if (!jobStates.has(job?.status)) continue;
    if (!Number.isInteger(job.attempts) || job.attempts < 0 || job.attempts > 6) continue;
    if (!Number.isSafeInteger(job.ageMs) || job.ageMs < 0) continue;
    outbox.push({ status: job.status, attempts: job.attempts, ageMs: job.ageMs });
  }
  return {
    kind: item.kind,
    requestStatus: httpStatus(item.requestStatus) ? item.requestStatus : null,
    outbox,
  };
}

// Vitest and Playwright run in separate processes from the Worker and the summary writer.
export function recordMailboxTimeout(runDirectory, item) {
  const evidence = timeoutEvidence(item);
  if (!evidence) return;
  console.log(JSON.stringify({ event: "mailbox_timeout", ...evidence }));
  appendFileSync(resolve(runDirectory, timeoutFile), JSON.stringify(evidence) + "\n", {
    mode: 0o600,
  });
}

export function mailRunEvidence(runDirectory) {
  const worker = resolve(runDirectory, "worker.log");
  const summary = mailTestEvidence(existsSync(worker) ? readFileSync(worker, "utf8") : "");
  const path = resolve(runDirectory, timeoutFile);
  if (!existsSync(path)) return summary;
  const timeouts = [];
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line) continue;
    try {
      const evidence = timeoutEvidence(JSON.parse(line));
      if (evidence) timeouts.push(evidence);
    } catch {
      // A terminated test process can leave a partial record.
    }
  }
  return { ...summary, timeouts };
}

/** Only fixed event names and numeric statuses may enter public CI summaries. */
export function mailTestEvidence(log) {
  const events = {};
  const statuses = {};
  const allowed = new Set([
    "email_enqueue_failed",
    "job_publish_failed",
    "jobs_binding_unavailable",
    "job_delivered",
    "job_retry",
    "job_failed",
    "job_processing_unavailable",
    "job_delivery_failed",
    "job_invalid_message",
  ]);
  for (const line of log.split("\n")) {
    try {
      const item = JSON.parse(line);
      if (allowed.has(item.event)) events[item.event] = (events[item.event] ?? 0) + 1;
      if (item.path === "/api/auth/*" && httpStatus(item.status))
        statuses[item.status] = (statuses[item.status] ?? 0) + 1;
    } catch {
      /* Raw logs and non-JSON output are never copied. */
    }
  }
  return { events, statuses };
}
