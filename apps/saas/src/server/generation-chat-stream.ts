import { AI_CHAT_DEFAULTS, resolveAssistantSystemPrompt } from "../config/ai-assistant";
import { recordProductSuccess } from "./analytics/growth";
import type { ChatStreamMessage, ChatStreamRequest } from "./api";
import { getStore } from "./data";
import { getEnv } from "./env";
import { TEXT_MODEL } from "./generation-models";
import { localRateLimits } from "./rate-limit";

export type StreamChatOutcome =
  | { status: 409; error: string }
  | { status: 402 | 429; error: string }
  | { status: 200; stream: ReadableStream<Uint8Array> };

function encodeSseEvent(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

function createTimedAbortSignal(
  parent: AbortSignal,
  timeoutMs: number,
): { signal: AbortSignal; dispose: () => void } {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (parent.aborted) {
    controller.abort();
  } else {
    parent.addEventListener("abort", onParentAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timer);
      parent.removeEventListener("abort", onParentAbort);
    },
  };
}

async function computeChatInputHash(
  messages: ChatStreamMessage[],
  systemPrompt: string,
): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(
        JSON.stringify({
          kind: "chat-stream",
          systemPrompt,
          messages,
          model: TEXT_MODEL,
          version: 1,
        }),
      ),
    ),
  );
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function* iterateUpstreamTokens(
  messages: ChatStreamMessage[],
  systemPrompt: string,
  abortSignal: AbortSignal,
): AsyncGenerator<string> {
  const env = getEnv();
  const fullMessages = [
    {
      role: "system" as const,
      content: systemPrompt,
    },
    ...messages,
  ];

  if (env.AI_TEST_BASE_URL) {
    if (
      env.APP_ENV !== "test" ||
      !localRateLimits(env) ||
      env.AI_TEST_BASE_URL !== "http://127.0.0.1:3402"
    ) {
      throw new Error("Invalid test provider");
    }
    const timed = createTimedAbortSignal(abortSignal, 90000);
    let response: Response;
    try {
      response = await fetch(`${env.AI_TEST_BASE_URL}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: fullMessages,
          max_tokens: AI_CHAT_DEFAULTS.maxTokens,
          temperature: AI_CHAT_DEFAULTS.temperature,
        }),
        signal: timed.signal,
      });
    } finally {
      timed.dispose();
    }
    if (!response.ok) throw new Error("Inference unavailable");
    const data = (await response.json()) as { response?: unknown };
    const text = typeof data.response === "string" ? data.response : "";
    const parts = text.match(/\S+\s*/g) ?? [];
    for (const part of parts) {
      if (abortSignal.aborted) return;
      yield part;
    }
    return;
  }

  if (!env.AI) throw new Error("Inference unavailable");

  const upstream = await env.AI.run(TEXT_MODEL, {
    messages: fullMessages,
    max_tokens: AI_CHAT_DEFAULTS.maxTokens,
    temperature: AI_CHAT_DEFAULTS.temperature,
    stream: true,
  });

  if (upstream && typeof upstream === "object" && "getReader" in upstream) {
    const reader = (upstream as ReadableStream<Uint8Array>).getReader();
    const onAbort = () => {
      void reader.cancel().catch(() => {});
    };
    abortSignal.addEventListener("abort", onAbort, { once: true });
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (!abortSignal.aborted) {
        const { value, done } = await reader.read();
        if (done || abortSignal.aborted) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload) as {
              response?: unknown;
              choices?: Array<{ delta?: { content?: unknown } }>;
            };
            const token =
              typeof parsed.response === "string"
                ? parsed.response
                : typeof parsed.choices?.[0]?.delta?.content === "string"
                  ? parsed.choices[0].delta.content
                  : "";
            if (token) yield token;
          } catch {
            // Ignore non-JSON keepalive comments in upstream SSE stream.
          }
        }
      }
    } finally {
      abortSignal.removeEventListener("abort", onAbort);
      reader.releaseLock();
    }
    return;
  }

  if (upstream && typeof upstream === "object" && "response" in upstream) {
    const fallback = (upstream as { response?: unknown }).response;
    if (typeof fallback === "string" && fallback && !abortSignal.aborted) yield fallback;
  }
}

/**
 * Multi-turn Server-Sent Events (SSE) chat backed by the exact same atomic
 * `generation_task` + `credit_ledger` reservation triggers as background jobs.
 *
 * - Reserves 1 credit upfront (`tasks.reserve`).
 * - Replays settled idempotent retries at zero extra cost.
 * - Immediately claims the task lease in-process and streams SSE deltas.
 * - Releases the lease cleanly on client disconnect/cancel without throwing
 *   closed-controller TypeErrors or stranding concurrency slots.
 */
export async function startStreamingChat(
  userId: string,
  input: ChatStreamRequest,
  requestKey: string,
): Promise<StreamChatOutcome> {
  const store = getStore().tasks;
  const systemPrompt = resolveAssistantSystemPrompt(input.persona, input.systemPrompt);
  const inputHash = await computeChatInputHash(input.messages, systemPrompt);
  const now = Date.now();
  const lastPrompt = input.messages.at(-1)?.content ?? "";

  const reserved = await store.reserve({
    id: crypto.randomUUID(),
    userId,
    requestKey,
    inputHash,
    kind: "chat",
    model: TEXT_MODEL,
    input: JSON.stringify({
      kind: "chat",
      persona: input.persona ?? "general",
      text: lastPrompt,
    }),
    cost: 1,
    createdAt: now,
    expiresAt: now + 15 * 60 * 1000,
  });

  if (reserved.task && reserved.task.inputHash !== inputHash) {
    return { status: 409, error: "idempotency key already used for different input" };
  }

  if (!reserved.task) {
    return {
      status: reserved.reason === "credits" ? 402 : 429,
      error: reserved.reason === "credits" ? "insufficient credits" : "generation capacity reached",
    };
  }

  const task = reserved.task;

  // Idempotent replay of an already-settled turn: stream cached reply without re-billing.
  if (task.status === "succeeded" && task.result) {
    const cachedText = task.result;
    const replayStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encodeSseEvent({ type: "delta", text: cachedText }));
        controller.enqueue(encodeSseEvent({ type: "done", taskId: task.id, text: cachedText }));
        controller.close();
      },
    });
    return { status: 200, stream: replayStream };
  }

  if (task.status === "failed") {
    return {
      status: 409,
      error: "Previous attempt with this key failed; use a new Idempotency-Key",
    };
  }

  const lease = crypto.randomUUID();
  const claimed = await store.claim(task.id, lease, Date.now());
  if (!claimed) {
    return { status: 409, error: "Chat request is already streaming in another connection" };
  }

  const upstreamAbort = new AbortController();
  let accumulated = "";
  let streamClosed = false;
  let settledOnce = false;

  async function finalizeLease(result: string | null, reason: string | null): Promise<boolean> {
    if (settledOnce) return true;
    settledOnce = true;
    return store.settle(task.id, lease, result, reason);
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const tryEnqueue = (chunk: Uint8Array): boolean => {
        if (streamClosed || upstreamAbort.signal.aborted) return false;
        try {
          controller.enqueue(chunk);
          return true;
        } catch {
          streamClosed = true;
          return false;
        }
      };

      const tryClose = () => {
        if (streamClosed) return;
        streamClosed = true;
        try {
          controller.close();
        } catch {
          // Controller already closed or cancelled by client disconnect.
        }
      };

      try {
        const owner = await getStore().users.find(userId);
        if (
          !owner ||
          owner.deletionStartedAt !== null ||
          (owner.banned && (!owner.banExpires || owner.banExpires.getTime() > Date.now()))
        ) {
          await finalizeLease(null, "account_unavailable");
          tryEnqueue(
            encodeSseEvent({
              type: "error",
              error: "Account unavailable. Your reserved credit has been returned.",
            }),
          );
          tryClose();
          return;
        }

        for await (const delta of iterateUpstreamTokens(
          input.messages,
          systemPrompt,
          upstreamAbort.signal,
        )) {
          if (upstreamAbort.signal.aborted) break;
          accumulated += delta;
          if (accumulated.length > 32000) break;
          if (!tryEnqueue(encodeSseEvent({ type: "delta", text: delta }))) {
            upstreamAbort.abort();
            break;
          }
        }

        if (upstreamAbort.signal.aborted) {
          const partial = accumulated.trim();
          await finalizeLease(partial || null, partial ? null : "aborted");
          return;
        }

        const finalReply = accumulated.trim();
        if (!finalReply) {
          throw new Error("Empty model response");
        }

        const settled = await finalizeLease(finalReply, null);
        if (!settled) throw new Error("Generation lease expired");

        await recordProductSuccess(userId, "chat");
        tryEnqueue(encodeSseEvent({ type: "done", taskId: task.id, text: finalReply }));
      } catch {
        const partial = accumulated.trim();
        if (upstreamAbort.signal.aborted) {
          await finalizeLease(partial || null, partial ? null : "aborted");
        } else {
          if ((await store.find(task.id))?.status !== "succeeded") {
            await finalizeLease(null, "generation_failed");
          }
          tryEnqueue(
            encodeSseEvent({
              type: "error",
              error: "Generation could not complete. Your reserved credit has been returned.",
            }),
          );
        }
      } finally {
        tryClose();
      }
    },
    async cancel() {
      streamClosed = true;
      upstreamAbort.abort();
      const partial = accumulated.trim();
      await finalizeLease(partial || null, partial ? null : "aborted");
    },
  });

  return { status: 200, stream };
}
