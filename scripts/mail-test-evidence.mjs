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
      if (
        item.path === "/api/auth/*" &&
        Number.isInteger(item.status) &&
        item.status >= 100 &&
        item.status <= 599
      )
        statuses[item.status] = (statuses[item.status] ?? 0) + 1;
    } catch {
      /* Raw logs and non-JSON output are never copied. */
    }
  }
  return { events, statuses };
}
