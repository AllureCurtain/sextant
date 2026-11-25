import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  advanceMonitor,
  deliverMonitorAlert,
  initialMonitorState,
  validMonitorState,
} from "./monitor-state.mjs";
import { monitorConfig, probeMonitor } from "./monitor-probe.mjs";

try {
  const { values } = parseArgs({
    options: { state: { type: "string" }, "test-alerts": { type: "boolean" } },
  });
  if (!values.state) throw new Error();
  const file = resolve(values.state);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  let state = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : initialMonitorState();
  if (!validMonitorState(state)) throw new Error();
  const save = () => writeFileSync(file, JSON.stringify(state) + "\n", { mode: 0o600 });
  const config = monitorConfig(process.env);
  const alerts = process.env.OPS_ALERTS_ENABLED === "true";
  const delivery = {
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.OPS_ALERT_FROM,
    to: process.env.OPS_ALERT_TO,
    test: Boolean(values["test-alerts"]),
  };
  if (values["test-alerts"]) {
    if (
      process.env.OPS_TEST_ALERTS_AUTHORIZED !== "two-staging-messages" ||
      !/\.workers\.dev$/.test(new URL(config.origin).hostname) ||
      !config.origin.includes("staging")
    )
      throw new Error();
    // Persist a dedicated test state. Re-running never creates a third message.
    const healthy = await probeMonitor(config);
    if (!healthy.healthy) throw new Error();
    if (!state.sent.length && !state.pending) {
      for (let i = 0; i < 3; i++) {
        const failed = await probeMonitor({
          ...config,
          token: "acceptance-invalid-monitor-token-0000",
        });
        if (failed.healthy || failed.checks.readiness !== "failed") throw new Error();
        state = advanceMonitor(state, false, Date.now(), `${config.origin}:acceptance`, true);
      }
    }
    save();
    if (state.pending?.kind === "failure") {
      await deliverMonitorAlert(state, delivery, fetch, save);
      save();
    }
    if (state.sent.length === 1 && state.unhealthy) {
      if (!(await probeMonitor(config)).healthy) throw new Error();
      state = advanceMonitor(state, true, Date.now(), `${config.origin}:acceptance`, true);
    }
    save();
    if (state.pending?.kind === "recovery") {
      await deliverMonitorAlert(state, delivery, fetch, save);
      save();
    }
    console.log(
      JSON.stringify({
        test: "controlled-monitor-transition",
        acceptedMessages: state.sent.length,
        checks: healthy.checks,
      }),
    );
    if (state.sent.length !== 2) process.exitCode = 1;
  } else {
    const result = await probeMonitor(config);
    state = advanceMonitor(state, result.healthy, Date.now(), config.origin, alerts);
    save();
    let deliveryFailed = false;
    if (alerts && state.pending) {
      try {
        await deliverMonitorAlert(state, delivery, fetch, save);
        save();
      } catch {
        deliveryFailed = true;
      }
    }
    console.log(
      JSON.stringify({
        ...result,
        consecutiveFailures: state.failures,
        alertsEnabled: alerts,
        deliveryFailed,
      }),
    );
    if (!result.healthy || deliveryFailed) process.exitCode = 1;
  }
} catch {
  console.error("Monitor failed; inspect configuration or private run state. Details omitted.");
  process.exitCode = 1;
}
