import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, unknown>,
  tasks: {
    reserve: vi.fn(),
    claim: vi.fn(),
    settle: vi.fn(),
    find: vi.fn(),
  },
  users: { find: vi.fn() },
  runAi: vi.fn(),
}));

vi.mock("./env", () => ({ getEnv: () => mocks.env }));
vi.mock("./data", () => ({ getStore: () => ({ tasks: mocks.tasks, users: mocks.users }) }));
vi.mock("./analytics/growth", () => ({ recordProductSuccess: vi.fn() }));

import { startStreamingChat } from "./generation-chat-stream";

async function readSseEvents(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let raw = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
  }
  return raw
    .split("\n\n")
    .map((block) => block.trim())
    .filter((block) => block.startsWith("data:"))
    .map((block) => JSON.parse(block.slice(5).trim()) as Record<string, unknown>);
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.env = { AI: { run: mocks.runAi } };
  mocks.users.find.mockResolvedValue({
    id: "user_1",
    banned: false,
    banExpires: null,
    deletionStartedAt: null,
  });
});

test("streaming chat emits SSE deltas and commits 1 reserved credit upon completion", async () => {
  const taskId = crypto.randomUUID();
  mocks.tasks.reserve.mockImplementation(async (input: { inputHash: string }) => ({
    task: { id: taskId, status: "queued", inputHash: input.inputHash, result: null },
  }));
  mocks.tasks.claim.mockResolvedValue({ id: taskId, status: "running" });
  mocks.tasks.settle.mockResolvedValue(true);

  const encoder = new TextEncoder();
  mocks.runAi.mockResolvedValue(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"response":"Edge "}\n\n'));
        controller.enqueue(encoder.encode('data: {"response":"Workers!"}\n\n'));
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      },
    }),
  );

  const outcome = await startStreamingChat(
    "user_1",
    {
      persona: "architect",
      messages: [{ role: "user", content: "Hello!" }],
    },
    crypto.randomUUID(),
  );
  expect(outcome.status).toBe(200);
  if (outcome.status !== 200) throw new Error("Expected stream");

  const events = await readSseEvents(outcome.stream);
  expect(events).toEqual([
    { type: "delta", text: "Edge " },
    { type: "delta", text: "Workers!" },
    { type: "done", taskId, text: "Edge Workers!" },
  ]);
  expect(mocks.runAi).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      messages: expect.arrayContaining([
        expect.objectContaining({
          role: "system",
          content: expect.stringContaining("distributed-systems engineer"),
        }),
      ]),
    }),
  );
  expect(mocks.tasks.settle).toHaveBeenCalledWith(
    taskId,
    expect.any(String),
    "Edge Workers!",
    null,
  );
});

test("upstream inference failure settles task as failed so DB trigger refunds the credit", async () => {
  const taskId = crypto.randomUUID();
  mocks.tasks.reserve.mockImplementation(async (input: { inputHash: string }) => ({
    task: { id: taskId, status: "queued", inputHash: input.inputHash, result: null },
  }));
  mocks.tasks.claim.mockResolvedValue({ id: taskId, status: "running" });
  mocks.tasks.find.mockResolvedValue({ id: taskId, status: "running" });
  mocks.tasks.settle.mockResolvedValue(true);
  mocks.runAi.mockRejectedValue(new Error("Upstream GPU timeout"));

  const outcome = await startStreamingChat(
    "user_1",
    { messages: [{ role: "user", content: "Trigger failure" }] },
    crypto.randomUUID(),
  );
  expect(outcome.status).toBe(200);
  if (outcome.status !== 200) throw new Error("Expected stream");

  const events = await readSseEvents(outcome.stream);
  expect(events).toEqual([
    {
      type: "error",
      error: "Generation could not complete. Your reserved credit has been returned.",
    },
  ]);
  expect(mocks.tasks.settle).toHaveBeenCalledWith(
    taskId,
    expect.any(String),
    null,
    "generation_failed",
  );
});

test("client stream cancellation releases active lease immediately without controller errors", async () => {
  const taskId = crypto.randomUUID();
  mocks.tasks.reserve.mockImplementation(async (input: { inputHash: string }) => ({
    task: { id: taskId, status: "queued", inputHash: input.inputHash, result: null },
  }));
  mocks.tasks.claim.mockResolvedValue({ id: taskId, status: "running" });
  mocks.tasks.settle.mockResolvedValue(true);

  const encoder = new TextEncoder();
  mocks.runAi.mockResolvedValue(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"response":"Partial"}\n\n'));
      },
    }),
  );

  const outcome = await startStreamingChat(
    "user_1",
    { messages: [{ role: "user", content: "Stop mid-stream" }] },
    crypto.randomUUID(),
  );
  expect(outcome.status).toBe(200);
  if (outcome.status !== 200) throw new Error("Expected stream");

  const reader = outcome.stream.getReader();
  await reader.read();
  await expect(reader.cancel("user_stopped")).resolves.toBeUndefined();
  expect(mocks.tasks.settle).toHaveBeenCalledTimes(1);
});
