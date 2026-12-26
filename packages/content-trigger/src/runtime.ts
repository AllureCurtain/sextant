import { contentEventId, supportedEvents, verifyGhostSignature } from "./signature";
export interface Env {
  REBUILD: DurableObjectNamespace;
  GHOST_WEBHOOK_SECRET: string;
  GITHUB_ACTIONS_TOKEN: string;
  GITHUB_REPOSITORY: string;
  GITHUB_REF: string;
}
type State = {
  pending: boolean;
  attempts: number;
  lastEvent: string;
  lastDispatch: number | null;
  failed: boolean;
  seen: Record<string, number>;
};

interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  getAlarm(): Promise<number | null>;
  setAlarm(time: number): Promise<void>;
}
interface Context {
  storage: Storage;
  blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T>;
}
export class RebuildController {
  private ctx: Context;
  private env: Env;
  private fetcher: typeof fetch;

  constructor(ctx: Context, env: Env, fetcher: typeof fetch = (...args) => fetch(...args)) {
    this.ctx = ctx;
    this.env = env;
    this.fetcher = fetcher;
  }
  async fetch(request: Request) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const state = (await this.ctx.storage.get<State>("state")) ?? {
        pending: false,
        attempts: 0,
        lastEvent: "",
        lastDispatch: null,
        failed: false,
        seen: {},
      };
      if (request.method === "GET")
        return Response.json({
          pending: state.pending,
          attempts: state.attempts,
          lastDispatch: state.lastDispatch,
          failed: state.failed,
        });
      const id = await request.text();
      const now = Date.now();
      state.seen = Object.fromEntries(
        Object.entries(state.seen)
          .filter(([, at]) => now - at < 600_000)
          .slice(-199),
      );
      if (state.seen[id]) return Response.json({ accepted: true, duplicate: true });
      state.seen[id] = now;
      state.lastEvent = id;
      state.pending = true;
      state.failed = false;
      state.attempts = 0;
      await this.ctx.storage.put("state", state);
      if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(now + 30_000);
      return Response.json({ accepted: true }, { status: 202 });
    });
  }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const state = await this.ctx.storage.get<State>("state");
      if (!state?.pending) return;
      const repo = this.env.GITHUB_REPOSITORY;
      if (
        !/^[\w.-]+\/[\w.-]+$/.test(repo) ||
        !this.env.GITHUB_ACTIONS_TOKEN ||
        !this.env.GITHUB_REF
      ) {
        state.failed = true;
        state.pending = false;
        await this.ctx.storage.put("state", state);
        return;
      }
      state.attempts++;
      try {
        const response = await this.fetcher(
          `https://api.github.com/repos/${repo}/actions/workflows/content-rebuild.yml/dispatches`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${this.env.GITHUB_ACTIONS_TOKEN}`,
              "Content-Type": "application/json",
              "User-Agent": "Sextant-content-trigger",
              "X-GitHub-Api-Version": "2022-11-28",
            },
            body: JSON.stringify({
              ref: this.env.GITHUB_REF,
              inputs: { source_event: state.lastEvent },
            }),
            signal: AbortSignal.timeout(5000),
            redirect: "manual",
          },
        );
        if (response.status !== 204) throw new Error("Workflow dispatch failed");
        state.pending = false;
        state.lastDispatch = Date.now();
        state.failed = false;
      } catch {
        state.failed = true;
        if (state.attempts < 5)
          await this.ctx.storage.setAlarm(Date.now() + 30_000 * 2 ** state.attempts);
        else state.pending = false;
        console.warn(JSON.stringify({ event: "content_dispatch_failed", attempt: state.attempts }));
      }
      await this.ctx.storage.put("state", state);
    });
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const path = new URL(request.url).pathname;
    if (!env.GHOST_WEBHOOK_SECRET || env.GHOST_WEBHOOK_SECRET.length < 32)
      return new Response("Not configured", { status: 503 });
    const stub = env.REBUILD.get(env.REBUILD.idFromName("content"));
    if (path === "/status" && request.method === "GET") {
      if (request.headers.get("Authorization") !== `Bearer ${env.GHOST_WEBHOOK_SECRET}`)
        return new Response("Unauthorized", { status: 401 });
      return stub.fetch(new Request("https://internal/status"));
    }
    if (path !== "/webhook" || request.method !== "POST")
      return new Response("Not found", { status: 404 });
    // Bound streaming input before signature verification; do not log raw content.
    const reader = request.body?.getReader();
    if (!reader) return new Response("Missing body", { status: 400 });
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1_000_000) {
        await reader.cancel();
        return new Response("Too large", { status: 413 });
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const body = new TextDecoder().decode(bytes);
    if (
      !(await verifyGhostSignature(
        body,
        request.headers.get("X-Ghost-Signature"),
        env.GHOST_WEBHOOK_SECRET,
      ))
    )
      return new Response("Invalid signature", { status: 401 });
    try {
      const payload = JSON.parse(body) as { event?: string };
      if (!supportedEvents.has(payload.event ?? ""))
        return new Response("Ignored", { status: 200 });
    } catch {
      return new Response("Invalid JSON", { status: 400 });
    }
    return stub.fetch(
      new Request("https://internal/event", { method: "POST", body: await contentEventId(body) }),
    );
  },
};
