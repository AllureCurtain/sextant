import { recordProductSuccess } from "./analytics/growth";
import { capabilities } from "@sextant/site-config";
import { z } from "zod";
import { imageForm, multipartImagePayload } from "./generation-image-edit";
import { generatedImage } from "./generation-image-output";
import { ownedImage, ownedImageDataUrl } from "./generation-image-input";
import { runWebSearch, SearchPaymentRequired } from "./generation-search";
import { uploadFile, deleteFile, fileQuota } from "./files";
import { getEnv } from "./env";
import { getStore } from "./data";
import { withDataContext, deferDataWork } from "./data/context";
import { localRateLimits } from "./rate-limit";
import { generationRequestSchema, type GenerationRequest } from "./api";
import type { TaskRecord } from "./data/contracts";
import { readGeneratedAudio } from "./generation-audio";
import {
  generationModel,
  generationPayload,
  structuredGenerationResult,
} from "./generation-models";

export { IMAGE_MODEL, TEXT_MODEL } from "./generation-models";
export const generationMessageSchema = z.strictObject({
  version: z.literal(1),
  kind: z.literal("generation"),
  id: z.uuid(),
});
export const publicTask = (task: TaskRecord) => ({
  id: task.id,
  kind: task.kind,
  status: task.status,
  cost: task.cost,
  result: task.result,
  error: task.error,
  createdAt: task.createdAt,
});

export function generationAvailable() {
  if (!capabilities.ai) return false;
  const env = getEnv();
  if (!env.JOBS && !localRateLimits(env)) return false;
  return Boolean(
    typeof env.AI?.run === "function" ||
    (env.APP_ENV === "test" &&
      localRateLimits(env) &&
      env.AI_TEST_BASE_URL === "http://127.0.0.1:3402"),
  );
}
async function invoke(input: GenerationRequest, userId: string): Promise<unknown> {
  const env = getEnv();
  const image =
    input.kind === "caption"
      ? await ownedImageDataUrl(getStore().files, env.BUCKET, userId, input.fileId!)
      : undefined;
  const payload =
    input.kind === "edit-image"
      ? multipartImagePayload(
          imageForm(
            input.text,
            await ownedImage(getStore().files, env.BUCKET, userId, input.fileId!),
            input.editStyle,
          ),
        )
      : generationPayload(input, image);
  let out: unknown;
  if (env.AI_TEST_BASE_URL) {
    if (
      env.APP_ENV !== "test" ||
      !localRateLimits(env) ||
      env.AI_TEST_BASE_URL !== "http://127.0.0.1:3402"
    )
      throw new Error("Invalid test provider");
    const response = await fetch(env.AI_TEST_BASE_URL + "/run", {
      method: "POST",
      headers: {
        "Content-Type": "multipart" in payload ? payload.multipart.contentType : "application/json",
      },
      body: "multipart" in payload ? payload.multipart.body : JSON.stringify(payload),
      signal: AbortSignal.timeout(90000),
    });
    if (!response.ok) throw new Error("Inference unavailable");
    out = input.kind === "speech" ? response.body : await response.json();
  } else {
    if (!env.AI) throw new Error("Inference unavailable");
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // A timeout bounds the job; it cannot promise cancellation of provider compute.
      out = await Promise.race([
        env.AI.run(generationModel(input), payload),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Inference timed out")), 90000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  return out;
}

export async function submitGeneration(
  userId: string,
  input: GenerationRequest,
  requestKey: string,
) {
  const model = generationModel(input);
  const hash = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify({ input, model, version: 1 })),
    ),
  );
  const inputHash = Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
  const result = await getStore().tasks.reserve({
    id: crypto.randomUUID(),
    userId,
    requestKey,
    inputHash,
    kind: input.kind,
    model,
    input: JSON.stringify(input),
    cost: 1,
    createdAt: Date.now(),
    expiresAt: Date.now() + 15 * 60 * 1000,
  });
  if (result.task && result.task.inputHash !== inputHash) return { conflict: true as const };
  if (result.task?.status === "queued") await publishGeneration(result.task.id);
  return result;
}
async function publishGeneration(id: string) {
  const env = getEnv();
  try {
    if (env.JOBS) await env.JOBS.send({ version: 1, kind: "generation", id });
    else if (localRateLimits(env)) deferDataWork(processGeneration(id));
    else console.error(JSON.stringify({ event: "generation_publish_unavailable" }));
  } catch {
    console.error(JSON.stringify({ event: "generation_publish_unavailable" }));
  }
}

/** A lease is attempted once. Ambiguous provider outcomes are never automatically re-billed. */
export async function processGeneration(id: string) {
  const store = getStore().tasks;
  const lease = crypto.randomUUID();
  const task = await store.claim(id, lease, Date.now());
  if (!task) return;
  let fileId: string | undefined;
  let stage = "owner";
  try {
    if (!capabilities.ai) {
      await store.settle(id, lease, null, "feature_unavailable");
      return;
    }
    // Authorization can change while durable work waits in the queue.
    const owner = await getStore().users.find(task.userId);
    if (
      !owner ||
      owner.deletionStartedAt !== null ||
      (owner.banned && (!owner.banExpires || owner.banExpires.getTime() > Date.now()))
    ) {
      await store.settle(id, lease, null, "account_unavailable");
      return;
    }
    stage = "input";
    const input = generationRequestSchema.parse(JSON.parse(task.input));
    if (task.model !== generationModel(input))
      throw new Error("Generation model configuration changed");
    stage = "inference";
    const output =
      input.kind === "search"
        ? await runWebSearch(getEnv(), input.text, input.searchProvider ?? "ceramic")
        : await invoke(input, task.userId);
    stage = "output";
    let result: string;
    if (input.kind === "search") result = z.string().parse(output);
    else if (input.kind === "speech") {
      const bytes = await readGeneratedAudio(output);
      stage = "storage";
      const file = await uploadFile(
        getStore().files,
        getEnv().BUCKET,
        task.userId,
        new File([bytes], "generated-speech.mp3", { type: "audio/mpeg" }),
        fileQuota(getEnv()),
      );
      fileId = file.id;
      result = `/api/files/${file.id}/download`;
    } else if (input.kind === "image" || input.kind === "edit-image") {
      const image = generatedImage(output);
      stage = "storage";
      const file = await uploadFile(
        getStore().files,
        getEnv().BUCKET,
        task.userId,
        new File([image.bytes], `generated-image.${image.extension}`, { type: image.contentType }),
        fileQuota(getEnv()),
      );
      fileId = file.id;
      result = `/api/files/${file.id}/download`;
    } else result = structuredGenerationResult(input, output);
    stage = "settlement";
    if (!(await store.settle(id, lease, result, null))) throw new Error("Generation lease expired");
    await recordProductSuccess(task.userId, task.kind);
  } catch (cause) {
    const error =
      cause instanceof SearchPaymentRequired ? "search_payment_required" : "generation_failed";
    console.error(JSON.stringify({ event: "generation_failed", stage, error }));
    // An ambiguous successful commit must preserve its result object.
    if ((await store.find(id))?.status === "succeeded") return;
    if (fileId) await deleteFile(getStore().files, getEnv().BUCKET, fileId, task.userId);
    await store.settle(id, lease, null, error);
  }
}
export async function consumeGenerations(batch: MessageBatch<unknown>) {
  for (const message of batch.messages) {
    const parsed = generationMessageSchema.safeParse(message.body);
    if (!parsed.success) {
      message.ack();
      continue;
    }
    try {
      await withDataContext(() => processGeneration(parsed.data.id));
      message.ack();
    } catch {
      console.error(JSON.stringify({ event: "generation_storage_unavailable" }));
      message.retry({ delaySeconds: 60 });
    }
  }
}
export async function maintainGenerations() {
  const tasks = await getStore().tasks.maintain(Date.now());
  for (const task of tasks) await publishGeneration(task.id);
}
