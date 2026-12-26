import { z } from "zod";
import { searchItemsSchema, type SearchProvider } from "../lib/ai-search";
import type { Env } from "./env";

export class SearchPaymentRequired extends Error {
  constructor() {
    super("Search provider requires credits or a provider key");
  }
}

const nameSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
export function searchConfiguration(
  env: Pick<Env, "AI_SEARCH_GATEWAY_ID" | "AI_SEARCH_BYOK_ALIAS">,
) {
  const gateway = nameSchema.safeParse(env.AI_SEARCH_GATEWAY_ID);
  const alias = env.AI_SEARCH_BYOK_ALIAS
    ? nameSchema.safeParse(env.AI_SEARCH_BYOK_ALIAS)
    : undefined;
  if (!gateway.success || (alias && !alias.success)) return null;
  return { gatewayId: gateway.data, ...(alias?.success ? { byokAlias: alias.data } : {}) };
}
function testSearch(env: Env) {
  if (env.APP_ENV !== "test" || env.AI_TEST_BASE_URL !== "http://127.0.0.1:3402") return false;
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(env.PUBLIC_SITE_URL).hostname);
  } catch {
    return false;
  }
}
export function searchAvailable(env: Env) {
  return Boolean(
    searchConfiguration(env) && (testSearch(env) || typeof env.AI?.websearch === "function"),
  );
}

/** Bound bytes as well as schema fields; provider errors/payloads are never logged. */
async function searchResponse(response: Response, signal: AbortSignal) {
  if (response.status === 402) {
    void response.body?.cancel().catch(() => {});
    throw new SearchPaymentRequired();
  }
  if (!response.ok || !response.body) {
    void response.body?.cancel().catch(() => {});
    throw new Error("Search unavailable");
  }
  if (Number(response.headers.get("content-length")) > 65536) {
    void response.body.cancel().catch(() => {});
    throw new Error("Search response too large");
  }
  const reader = response.body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 65536) throw new Error("Search response too large");
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return searchItemsSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
  } finally {
    signal.removeEventListener("abort", cancel);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export async function runWebSearch(
  env: Env,
  query: string,
  provider: SearchProvider,
  timeoutMs = 30000,
) {
  const config = searchConfiguration(env);
  if (!config || !searchAvailable(env)) throw new Error("Search not configured");
  const request = { ...config, query, provider, limit: 5 };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let response: Response | undefined;
  const controller = new AbortController();
  const operation = async () => {
    response = testSearch(env)
      ? await fetch(env.AI_TEST_BASE_URL + "/search", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(request),
          signal: AbortSignal.timeout(timeoutMs),
        })
      : await env.AI!.websearch(request);
    if (controller.signal.aborted) {
      void response.body?.cancel().catch(() => {});
      throw new Error("Search timed out");
    }
    const result = await searchResponse(response, controller.signal);
    return JSON.stringify({ provider, ...result });
  };
  try {
    return await Promise.race([
      operation(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Search timed out"));
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    controller.abort();
    if (response?.body && !response.body.locked) void response.body.cancel().catch(() => {});
  }
}
