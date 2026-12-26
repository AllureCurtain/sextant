import { monitorConfig, probeMonitor } from "../../../scripts/monitor-probe.mjs";
import {
  advanceMonitor,
  deliverMonitorAlert,
  initialMonitorState,
} from "../../../scripts/monitor-state.mjs";

export const INTERVAL_MS = 15 * 60 * 1000;
interface Env {
  MONITOR: DurableObjectNamespace;
  MONITOR_CONTROL_TOKEN: string;
  OPS_MONITOR_URL: string;
  OPS_TOKEN: string;
  OPS_SYNTHETIC_EMAIL: string;
  OPS_SYNTHETIC_PASSWORD: string;
  OPS_ALERTS_ENABLED?: string;
  RESEND_API_KEY?: string;
  OPS_ALERT_FROM?: string;
  OPS_ALERT_TO?: string;
}
type Receipt = Awaited<ReturnType<typeof probeMonitor>> & {
  at: number;
  trigger: "alarm";
  deliveryFailed: boolean;
};

export interface MonitorCadenceSummary {
  receipts: number;
  maxGapMs: number | null;
  missedSlots: number;
  consecutiveHealthySlots: number;
  /** True once at least three consecutive healthy scheduled receipts span 15-minute slots (#217). */
  cadenceTargetMet: boolean;
}

export function summarizeMonitorCadence(
  history: Pick<Receipt, "at" | "healthy">[],
  intervalMs = INTERVAL_MS,
): MonitorCadenceSummary {
  if (history.length === 0) {
    return {
      receipts: 0,
      maxGapMs: null,
      missedSlots: 0,
      consecutiveHealthySlots: 0,
      cadenceTargetMet: false,
    };
  }
  const toleranceMs = Math.round(intervalMs * 1.5);
  let maxGapMs: number | null = null;
  let missedSlots = 0;
  let consecutiveHealthySlots = history[0].healthy ? 1 : 0;

  for (let i = 1; i < history.length; i++) {
    const prev = history[i - 1];
    const curr = history[i];
    const gap = Math.max(0, curr.at - prev.at);
    maxGapMs = maxGapMs === null ? gap : Math.max(maxGapMs, gap);
    const prevSlot = Math.floor(prev.at / intervalMs);
    const currSlot = Math.floor(curr.at / intervalMs);
    const slotDelta = currSlot - prevSlot;
    if (slotDelta > 1) missedSlots += slotDelta - 1;

    if (curr.healthy && prev.healthy && slotDelta === 1 && gap <= toleranceMs) {
      consecutiveHealthySlots += 1;
    } else {
      consecutiveHealthySlots = curr.healthy ? 1 : 0;
    }
  }

  return {
    receipts: history.length,
    maxGapMs,
    missedSlots,
    consecutiveHealthySlots,
    cadenceTargetMet: consecutiveHealthySlots >= 3,
  };
}

/** A separately deployed monitor. Its Cloudflare failure domain is explicit. */
export class Monitor {
  private ctx: DurableObjectState;
  private env: Env;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request: Request) {
    const path = new URL(request.url).pathname;
    if (request.method === "POST" && path === "/check") {
      return Response.json(
        { trigger: "manual", ...(await probeMonitor(monitorConfig(this.env))) },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (request.method === "POST" && path === "/start") {
      monitorConfig(this.env);
      if (
        this.env.OPS_ALERTS_ENABLED === "true" &&
        (!this.env.RESEND_API_KEY || !this.env.OPS_ALERT_FROM || !this.env.OPS_ALERT_TO)
      )
        return Response.json({ error: "Incomplete alert configuration" }, { status: 400 });
      await this.ctx.storage.put("enabled", true);
      const currentAlarm = await this.ctx.storage.getAlarm();
      if (!currentAlarm || currentAlarm <= Date.now()) {
        await this.ctx.storage.setAlarm((Math.floor(Date.now() / INTERVAL_MS) + 1) * INTERVAL_MS);
      }
    } else if (request.method === "POST" && path === "/stop") {
      await this.ctx.storage.put("enabled", false);
      await this.ctx.storage.deleteAlarm();
    } else if (request.method !== "GET" || path !== "/status")
      return new Response("Not found", { status: 404 });
    const history = (await this.ctx.storage.get<Receipt[]>("history")) ?? [];
    return Response.json(
      {
        enabled: (await this.ctx.storage.get("enabled")) === true,
        nextAlarm: await this.ctx.storage.getAlarm(),
        intervalMs: INTERVAL_MS,
        cadence: summarizeMonitorCadence(history, INTERVAL_MS),
        history,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  async alarm() {
    if ((await this.ctx.storage.get("enabled")) !== true) return;
    const now = Date.now();
    const slot = Math.floor(now / INTERVAL_MS);
    // Persist the next wake before network work. Retries cannot count the same slot twice.
    await this.ctx.storage.setAlarm((slot + 1) * INTERVAL_MS);
    if ((await this.ctx.storage.get<number>("slot")) === slot) return;
    await this.ctx.storage.put("slot", slot);
    const previous =
      (await this.ctx.storage.get<ReturnType<typeof initialMonitorState>>("state")) ??
      initialMonitorState();
    let result: Awaited<ReturnType<typeof probeMonitor>>;
    try {
      result = await probeMonitor(monitorConfig(this.env));
    } catch {
      result = {
        healthy: false,
        responses: {},
        elapsedMs: 0,
        checks: {
          readiness: "failed",
          signIn: "failed",
          entitlement: "failed",
          files: "failed",
          logout: "failed",
        },
      };
    }
    const state = advanceMonitor(
      previous,
      result.healthy,
      now,
      this.env.OPS_MONITOR_URL,
      this.env.OPS_ALERTS_ENABLED === "true",
    );
    const persist = () => this.ctx.storage.put("state", state);
    await persist();
    let deliveryFailed = false;
    if (this.env.OPS_ALERTS_ENABLED === "true" && state.pending) {
      try {
        await deliverMonitorAlert(
          state,
          {
            apiKey: this.env.RESEND_API_KEY,
            from: this.env.OPS_ALERT_FROM,
            to: this.env.OPS_ALERT_TO,
          },
          fetch,
          persist,
        );
        await persist();
      } catch {
        deliveryFailed = true;
      }
    }
    const receipt: Receipt = { ...result, at: now, trigger: "alarm", deliveryFailed };
    const history = (await this.ctx.storage.get<Receipt[]>("history")) ?? [];
    await this.ctx.storage.put("history", [...history, receipt].slice(-96));
    console.log(JSON.stringify({ event: "monitor_probe", ...receipt }));
  }
}

export default {
  async fetch(request: Request, env: Env) {
    if (
      !env.MONITOR_CONTROL_TOKEN ||
      env.MONITOR_CONTROL_TOKEN.length < 32 ||
      request.headers.get("Authorization") !== `Bearer ${env.MONITOR_CONTROL_TOKEN}`
    )
      return new Response("Not found", { status: 404 });
    const path = new URL(request.url).pathname;
    if (!(
      (request.method === "GET" && path === "/status") ||
      (request.method === "POST" && (path === "/start" || path === "/stop" || path === "/check"))
    ))
      return new Response("Not found", { status: 404 });
    return env.MONITOR.get(env.MONITOR.idFromName("primary")).fetch(request);
  },
};
