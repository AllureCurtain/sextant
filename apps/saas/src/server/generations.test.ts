import type * as GenerationImageInputModule from "./generation-image-input";
import type * as SiteConfigModule from "@sextant/site-config";
import { capabilities } from "@sextant/site-config";
import { beforeEach, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { ownedImage } from "./generation-image-input";
import { generationModel } from "./generation-models";
import { SPEECH_MODEL } from "./generation-audio";
import { uploadFile, deleteFile } from "./files";
const { env, tasks, users, queue, inference } = vi.hoisted(() => {
  const env: Record<string, unknown> = {};
  return {
    env,
    tasks: {
      reserve: vi.fn(),
      claim: vi.fn(),
      settle: vi.fn(),
      find: vi.fn(),
      remove: vi.fn(),
      maintain: vi.fn(),
    },
    users: { find: vi.fn() },
    queue: vi.fn(),
    inference: vi.fn(),
  };
});
vi.mock("./env", () => ({ getEnv: () => env }));
vi.mock("./data", () => ({ getStore: () => ({ tasks, users }) }));
vi.mock("./data/context", () => ({
  withDataContext: (run: () => unknown) => run(),
  deferDataWork: vi.fn(),
}));
vi.mock("./generation-image-input", async (original) => ({
  ...(await original<typeof GenerationImageInputModule>()),
  ownedImage: vi.fn(),
}));
vi.mock("./files", () => ({ uploadFile: vi.fn(), deleteFile: vi.fn(), fileQuota: vi.fn() }));
import {
  generationAvailable,
  submitGeneration,
  maintainGenerations,
  processGeneration,
  consumeGenerations,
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
  users.find.mockResolvedValue({ deletionStartedAt: null, banned: false, banExpires: null });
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
test.each([
  undefined,
  { deletionStartedAt: 1, banned: false, banExpires: null },
  { deletionStartedAt: null, banned: true, banExpires: null },
  { deletionStartedAt: null, banned: true, banExpires: new Date("2100-01-01") },
])("an unavailable owner cannot start queued inference: %j", async (owner) => {
  users.find.mockResolvedValueOnce(owner);
  await processGeneration(task.id);
  expect(inference).not.toHaveBeenCalled();
  expect(uploadFile).not.toHaveBeenCalled();
  expect(tasks.settle).toHaveBeenCalledExactlyOnceWith(
    task.id,
    expect.any(String),
    null,
    "account_unavailable",
  );
});
test("an expired ban permits queued inference", async () => {
  users.find.mockResolvedValueOnce({
    deletionStartedAt: null,
    banned: true,
    banExpires: new Date(0),
  });
  await processGeneration(task.id);
  expect(users.find).toHaveBeenCalledWith(task.userId);
  expect(inference).toHaveBeenCalledOnce();
  expect(tasks.settle).toHaveBeenCalledWith(task.id, expect.any(String), "Reviewed output", null);
});
test("unavailable account storage cannot authorize inference", async () => {
  users.find.mockRejectedValueOnce(new Error("private database details"));
  await processGeneration(task.id);
  expect(inference).not.toHaveBeenCalled();
  expect(tasks.settle).toHaveBeenCalledWith(task.id, expect.any(String), null, "generation_failed");
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("private database");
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
    [
      JSON.stringify({
        event: "generation_failed",
        stage: "inference",
        error: "generation_failed",
      }),
    ],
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

test("edited image uses the chosen model and compensates a file when settlement fails", async () => {
  const edit = {
    kind: "edit-image" as const,
    text: "Keep the boat",
    fileId: "00000000-0000-4000-8000-000000000002",
    imageModel: "klein-9b" as const,
    editStyle: "watercolor" as const,
  };
  tasks.claim.mockResolvedValueOnce({
    ...task,
    kind: edit.kind,
    model: generationModel(edit),
    input: JSON.stringify(edit),
  });
  const source = readFileSync(new URL("../../../../tests/fixtures/caption.png", import.meta.url));
  vi.mocked(ownedImage).mockResolvedValueOnce({
    bytes: new Uint8Array(source),
    contentType: "image/png",
  });
  const result = readFileSync(
    new URL("../../../../tests/fixtures/generated-image.jpg", import.meta.url),
  );
  inference.mockResolvedValueOnce({ image: result.toString("base64") });
  vi.mocked(uploadFile).mockResolvedValueOnce({
    id: "00000000-0000-4000-8000-000000000003",
    name: "generated-image.jpg",
    sizeBytes: result.length,
  });
  tasks.settle.mockResolvedValueOnce(false);
  await processGeneration(task.id);
  expect(inference.mock.calls[0][0]).toBe("@cf/black-forest-labs/flux-2-klein-9b");
  const { multipart } = inference.mock.calls[0][1];
  const form = await new Response(multipart.body, {
    headers: { "content-type": multipart.contentType },
  }).formData();
  expect(form.get("prompt")).toContain("watercolor");
  expect(new Uint8Array(await (form.get("input_image_0") as File).arrayBuffer())).toEqual(
    new Uint8Array(source),
  );
  expect(uploadFile).toHaveBeenCalledOnce();
  expect(deleteFile).toHaveBeenCalledWith(
    undefined,
    undefined,
    "00000000-0000-4000-8000-000000000003",
    task.userId,
  );
  expect(tasks.settle).toHaveBeenLastCalledWith(
    task.id,
    expect.any(String),
    null,
    "generation_failed",
  );
});

function delivery() {
  const message = {
    body: { version: 1, kind: "generation", id: task.id },
    ack: vi.fn(),
    retry: vi.fn(),
  };
  return { message, batch: { messages: [message] } as unknown as MessageBatch<unknown> };
}

test("claim storage failure retries the queue without calling AI and later delivery succeeds once", async () => {
  const { message, batch } = delivery();
  tasks.claim.mockRejectedValueOnce(new Error("private database connection"));
  await consumeGenerations(batch);
  expect(message.ack).not.toHaveBeenCalled();
  expect(message.retry).toHaveBeenCalledExactlyOnceWith({ delaySeconds: 60 });
  expect(inference).not.toHaveBeenCalled();
  expect(tasks.settle).not.toHaveBeenCalled();
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("private database");
  await consumeGenerations(batch);
  expect(message.ack).toHaveBeenCalledOnce();
  expect(inference).toHaveBeenCalledOnce();
  expect(tasks.settle).toHaveBeenCalledExactlyOnceWith(
    task.id,
    expect.any(String),
    "Reviewed output",
    null,
  );
});

test("unavailable settlement and status read never repeat inference on a leased task", async () => {
  const { message, batch } = delivery();
  tasks.settle.mockRejectedValueOnce(new Error("private write failure"));
  tasks.find.mockRejectedValueOnce(new Error("private read failure"));
  await consumeGenerations(batch);
  expect(message.retry).toHaveBeenCalledExactlyOnceWith({ delaySeconds: 60 });
  expect(message.ack).not.toHaveBeenCalled();
  // The durable running lease denies another claim; maintenance owns its eventual expiry.
  tasks.claim.mockResolvedValueOnce(undefined);
  await consumeGenerations(batch);
  expect(message.ack).toHaveBeenCalledOnce();
  expect(inference).toHaveBeenCalledOnce();
  expect(tasks.settle).toHaveBeenCalledExactlyOnceWith(
    task.id,
    expect.any(String),
    "Reviewed output",
    null,
  );
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("private");
});

test("turning off AI settles an already queued task without inference or file writes", async () => {
  const original = capabilities.ai;
  capabilities.ai = false;
  try {
    expect(generationAvailable()).toBe(false);
    await processGeneration(task.id);
    expect(inference).not.toHaveBeenCalled();
    expect(uploadFile).not.toHaveBeenCalled();
    expect(tasks.settle).toHaveBeenCalledExactlyOnceWith(
      task.id,
      expect.any(String),
      null,
      "feature_unavailable",
    );
  } finally {
    capabilities.ai = original;
  }
});

vi.mock("@sextant/site-config", async (original) => ({
  ...(await original<typeof SiteConfigModule>()),
  capabilities: (
    await import("../../../../packages/site-config/src/capability-schema")
  ).presetCapabilities("full"),
}));
