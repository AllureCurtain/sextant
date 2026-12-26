import { createHash } from "node:crypto";

export function initialMonitorState() {
  return { version: 1, failures: 0, unhealthy: false, sent: [], attempted: [], pending: null };
}
export function validMonitorState(value) {
  return (
    value?.version === 1 &&
    Number.isSafeInteger(value.failures) &&
    value.failures >= 0 &&
    typeof value.unhealthy === "boolean" &&
    Array.isArray(value.sent) &&
    value.sent.length <= 2 &&
    value.sent.every(
      (entry) => Number.isSafeInteger(entry.at) && /^[a-f0-9]{64}$/.test(entry.key),
    ) &&
    (value.attempted === undefined ||
      (Array.isArray(value.attempted) &&
        value.attempted.length <= 2 &&
        value.attempted.every(
          (entry) => Number.isSafeInteger(entry.at) && /^[a-f0-9]{64}$/.test(entry.key),
        ))) &&
    (value.pending === null ||
      (["failure", "recovery"].includes(value.pending.kind) &&
        Number.isSafeInteger(value.pending.at) &&
        /^[a-f0-9]{64}$/.test(value.pending.key)))
  );
}
/** One failure after three checks, one recovery, at most two messages per rolling day. */
export function advanceMonitor(previous, healthy, now, identity, alertsEnabled) {
  if (!validMonitorState(previous)) throw new Error("Invalid monitor state");
  const state = structuredClone(previous);
  state.sent = state.sent.filter((entry) => now - entry.at < 86400000);
  state.attempted = (state.attempted ?? previous.sent).filter((entry) => now - entry.at < 86400000);
  if (state.pending && now - state.pending.at >= 23 * 3600000) state.pending = null;
  state.failures = healthy ? 0 : Math.min(3, state.failures + 1);
  const kind =
    healthy && state.unhealthy
      ? "recovery"
      : !healthy && state.failures === 3 && !state.unhealthy
        ? "failure"
        : null;
  if (kind) {
    state.unhealthy = kind === "failure";
    // A recovered service must never send an obsolete pending failure.
    state.pending = null;
    if (alertsEnabled && state.attempted.length < 2) {
      const key = createHash("sha256")
        .update(`${identity}:${new Date(now).toISOString().slice(0, 10)}:${kind}`)
        .digest("hex");
      if (!state.sent.some((entry) => entry.key === key)) state.pending = { kind, at: now, key };
    }
  }
  return state;
}
export async function deliverMonitorAlert(
  state,
  config,
  fetcher = fetch,
  persist = async () => {},
) {
  if (!state.pending) return false;
  if (!config.apiKey || !config.from || !config.to) throw new Error("Missing alert configuration");
  const pending = state.pending;
  const now = Date.now();
  state.attempted = (state.attempted ?? state.sent).filter((entry) => now - entry.at < 86400000);
  const previous = state.attempted.find((entry) => entry.key === pending.key);
  if (!previous && state.attempted.length >= 2) return false;
  if (previous) previous.at = now;
  else state.attempted.push({ key: pending.key, at: now });
  // Reserve the budget durably before the external call. An ambiguous send
  // counts too, even when recovery replaces its pending failure notification.
  await persist();
  const label = pending.kind === "failure" ? "Failure" : "Recovery";
  const response = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": pending.key,
    },
    body: JSON.stringify({
      from: config.from,
      to: [config.to],
      subject: `[Sextant staging monitor] ${label}${config.test ? " test" : ""}`,
      text: `Status: ${pending.kind}\nTime: ${new Date(pending.at).toISOString()}\n`,
    }),
  });
  if (!response.ok) throw new Error("Alert provider did not accept the message");
  const result = await response.json();
  if (typeof result.id !== "string") throw new Error("Invalid alert receipt");
  state.sent.push({ key: pending.key, at: now });
  state.pending = null;
  return true;
}
