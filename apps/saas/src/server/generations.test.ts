import { beforeEach, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { SPEECH_MODEL } from "./generation-audio";
import { uploadFile, deleteFile } from "./files";
const { env, tasks, queue, inference } = vi.hoisted(() => ({
  env: {} as Record<string, unknown>,
  tasks: { reserve: vi.fn(), claim: vi.fn(), settle: vi.fn(), find: vi.fn(), maintain: vi.fn() },
  queue: vi.fn(),
  inference: vi.fn(),
}));
vi.mock("./env", () => ({ getEnv: () => env }));
vi.mock("./data", () => ({ getStore: () => ({ tasks }) }));
vi.mock("./data/context", () => ({
  withDataContext: (run: () => unknown) => run(),
  deferDataWork: vi.fn(),
}));
vi.mock("./files", () => ({ uploadFile: vi.fn(), deleteFile: vi.fn(), fileQuota: vi.fn() }));
import {
  generationAvailable,
  submitGeneration,
  maintainGenerations,
  processGeneration,
  TEXT_MODEL,
} from "./generations";
const input = { kind: "summarize" as const, text: "Private fixture source" };
const task = {
  id: crypto.randomUUID(),
  userId: "fixture-user",
  kind: "summarize",
  model: TEXT_MODEL,
  input: JSON.stringify(input),
  status: "running",
};
beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  for (const key of Object.keys(env)) delete env[key];
  Object.assign(env, {
    APP_ENV: "staging",
    PUBLIC_SITE_URL: "https://staging.example.test",
    AI: { run: inference },
    JOBS: { send: queue },
  });
  tasks.claim.mockResolvedValue(task);
  tasks.find.mockResolvedValue(task);
  tasks.settle.mockResolvedValue(true);
  inference.mockResolvedValue({ response: "Reviewed output" });
  queue.mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
test("hosted inference requires both AI and durable queue configuration", () => {
  expect(generationAvailable()).toBe(true);
  delete env.JOBS;
  expect(generationAvailable()).toBe(false);
  env.JOBS = { send: queue };
  delete env.AI;
  env.AI_TEST_BASE_URL = "http://127.0.0.1:3402";
  expect(generationAvailable()).toBe(false);
});
test("publish failure leaves the reserved task available for scheduled recovery without exposing input", async () => {
  const queued = { ...task, status: "queued" };
  tasks.reserve.mockImplementation(async (value: { inputHash: string }) => ({
    task: { ...queued, inputHash: value.inputHash },
  }));
  queue.mockRejectedValueOnce(new Error("private-provider-token"));
  const result = await submitGeneration(task.userId, input, crypto.randomUUID());
  expect(result).toMatchObject({ task: queued });
  tasks.maintain.mockResolvedValue([queued]);
  await maintainGenerations();
  expect(tasks.reserve).toHaveBeenCalledOnce();
  expect(queue).toHaveBeenLastCalledWith({ version: 1, kind: "generation", id: task.id });
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
    "private-provider-token",
  );
});
test("duplicate queue delivery without a lease cannot call the provider", async () => {
  tasks.claim.mockResolvedValueOnce(undefined);
  await processGeneration(task.id);
  expect(inference).not.toHaveBeenCalled();
  expect(tasks.settle).not.toHaveBeenCalled();
});
test.each([{}, { response: "" }, { response: "x".repeat(32001) }])(
  "invalid provider output releases the reservation",
  async (output) => {
    inference.mockResolvedValueOnce(output);
    await processGeneration(task.id);
    expect(tasks.settle).toHaveBeenCalledExactlyOnceWith(
      task.id,
      expect.any(String),
      null,
      "generation_failed",
    );
  },
);
test("lost settlement acknowledgement preserves the committed result without compensation", async () => {
  tasks.settle.mockRejectedValueOnce(new Error("private database details"));
  tasks.find.mockResolvedValueOnce({ ...task, status: "succeeded", result: "Reviewed output" });
  await processGeneration(task.id);
  expect(inference).toHaveBeenCalledOnce();
  expect(tasks.settle).toHaveBeenCalledExactlyOnceWith(
    task.id,
    expect.any(String),
    "Reviewed output",
    null,
  );
});
test("model failures do not disclose source or provider credentials", async () => {
  inference.mockRejectedValueOnce(new Error("private source and provider-secret"));
  await processGeneration(task.id);
  expect(vi.mocked(console.error).mock.calls).toEqual([
    [JSON.stringify({ event: "generation_failed", stage: "inference" })],
  ]);
  expect(tasks.settle).toHaveBeenCalledExactlyOnceWith(
    task.id,
    expect.any(String),
    null,
    "generation_failed",
  );
});

test("speech stores an owned MP3 and compensates its file when settlement fails", async () => {
  const input = { kind: "speech", text: "A small announcement", voice: "athena" };
  tasks.claim.mockResolvedValueOnce({
    ...task,
    kind: "speech",
    model: SPEECH_MODEL,
    input: JSON.stringify(input),
  });
  const audio = readFileSync(new URL("../../../../tests/fixtures/speech.mp3", import.meta.url));
  inference.mockResolvedValueOnce(new Response(audio).body);
  vi.mocked(uploadFile).mockResolvedValueOnce({
    id: "00000000-0000-4000-8000-000000000001",
    name: "generated-speech.mp3",
    sizeBytes: audio.byteLength,
  });
  tasks.settle.mockResolvedValueOnce(false);
  await processGeneration(task.id);
  expect(inference).toHaveBeenCalledWith(SPEECH_MODEL, {
    text: input.text,
    speaker: "athena",
    encoding: "mp3",
  });
  const file = vi.mocked(uploadFile).mock.calls[0][3];
  expect(file.name).toBe("generated-speech.mp3");
  expect(file.type).toBe("audio/mpeg");
  expect(vi.mocked(deleteFile)).toHaveBeenCalledWith(
    undefined,
    undefined,
    "00000000-0000-4000-8000-000000000001",
    task.userId,
  );
  expect(tasks.settle).toHaveBeenLastCalledWith(
    task.id,
    expect.any(String),
    null,
    "generation_failed",
  );
});

test("invalid speech never creates a file or commits its credit", async () => {
  tasks.claim.mockResolvedValueOnce({
    ...task,
    kind: "speech",
    model: SPEECH_MODEL,
    input: JSON.stringify({ kind: "speech", text: "Hello" }),
  });
  inference.mockResolvedValueOnce(new Response("invalid audio").body);
  await processGeneration(task.id);
  expect(uploadFile).not.toHaveBeenCalled();
  expect(tasks.settle).toHaveBeenCalledExactlyOnceWith(
    task.id,
    expect.any(String),
    null,
    "generation_failed",
  );
});
