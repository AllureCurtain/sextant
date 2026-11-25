import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { ownedImageDataUrl, matchesImageType } from "./generation-image-input";
import { MAX_CAPTION_IMAGE_BYTES } from "../lib/ai-caption";
import { generationRequestSchema } from "./api";
import {
  generationModel,
  generationPayload,
  structuredGenerationResult,
  CAPTION_MODEL,
} from "./generation-models";
import type { AppStore } from "./data/contracts";
const bytes = readFileSync(new URL("../../../../tests/fixtures/caption.png", import.meta.url));
const input = {
  kind: "caption" as const,
  text: "Describe this image.",
  fileId: "00000000-0000-4000-8000-000000000001",
  captionStyle: "alt-text" as const,
};
function dependencies(
  row: unknown = {
    key: "owned/key",
    status: "ready",
    contentType: "image/png",
    sizeBytes: bytes.length,
  },
) {
  const findOwned = vi.fn().mockResolvedValue(row);
  const get = vi.fn().mockResolvedValue({ size: bytes.length, body: new Response(bytes).body });
  return {
    findOwned,
    get,
    store: { findOwned } as unknown as AppStore["files"],
    bucket: { get } as unknown as R2Bucket,
  };
}
test("owned images are read only by owner and passed as bounded inline data", async () => {
  const d = dependencies();
  const url = await ownedImageDataUrl(d.store, d.bucket, "owner", input.fileId);
  expect(d.findOwned).toHaveBeenCalledWith(input.fileId, "owner");
  expect(d.get).toHaveBeenCalledWith("owned/key");
  expect(url).toBe("data:image/png;base64," + bytes.toString("base64"));
  expect(generationModel(input)).toBe(CAPTION_MODEL);
  const payload = generationPayload(input, url);
  expect(payload).toMatchObject({
    stream: false,
    max_completion_tokens: 1024,
    chat_template_kwargs: { enable_thinking: false },
  });
  expect(JSON.stringify(payload)).toContain("accessible alt text");
  expect(JSON.stringify(payload)).toContain(url);
});
test("missing, unowned, unsupported or oversized metadata never reaches the bucket", async () => {
  for (const row of [
    undefined,
    { key: "pending", status: "uploading", contentType: "image/png", sizeBytes: bytes.length },
    { key: "secret", contentType: "text/plain", sizeBytes: 100 },
    { key: "secret", contentType: "image/png", sizeBytes: MAX_CAPTION_IMAGE_BYTES + 1 },
  ]) {
    const d = dependencies(null);
    d.findOwned.mockResolvedValue(row);
    await expect(ownedImageDataUrl(d.store, d.bucket, "other", input.fileId)).rejects.toThrow();
    expect(d.get).not.toHaveBeenCalled();
  }
});
test("missing, changed, mismatched or overflowing file bodies are rejected", async () => {
  for (const object of [
    null,
    { size: bytes.length + 1, body: new Response(bytes).body },
    { size: bytes.length, body: new Response("bad").body },
    { size: bytes.length, body: new Response(new Uint8Array(MAX_CAPTION_IMAGE_BYTES + 1)).body },
    { size: bytes.length, body: new Response(new Uint8Array(bytes.length)).body },
  ]) {
    const d = dependencies();
    d.get.mockResolvedValue(object);
    await expect(ownedImageDataUrl(d.store, d.bucket, "owner", input.fileId)).rejects.toThrow();
  }
  expect(matchesImageType(bytes, "image/jpeg")).toBe(false);
  expect(matchesImageType(bytes, "image/png")).toBe(true);
  expect(matchesImageType(new TextEncoder().encode("RIFF1234WEBPVP8X1234"), "image/webp")).toBe(
    false,
  );
});
test("caption requests reject external URLs, unrelated fields and oversized instructions", () => {
  expect(generationRequestSchema.safeParse(input).success).toBe(true);
  for (const bad of [
    { ...input, fileId: undefined },
    { ...input, fileId: "https://example.test/photo.png" },
    { ...input, text: "x".repeat(1001) },
    { ...input, captionStyle: "invalid" },
    { ...input, kind: "chat" },
  ])
    expect(generationRequestSchema.safeParse(bad).success).toBe(false);
  expect(() => generationPayload(input)).toThrow();
});
test("caption output must be complete, bounded, nonempty and not a refusal", () => {
  const output = {
    choices: [
      { finish_reason: "stop", message: { content: "A sailboat on blue water.", refusal: null } },
    ],
  };
  expect(structuredGenerationResult(input, output)).toBe("A sailboat on blue water.");
  for (const bad of [
    {},
    { choices: [] },
    { choices: [{ finish_reason: "length", message: { content: "truncated" } }] },
    { choices: [{ finish_reason: "stop", message: { content: "", refusal: null } }] },
    { choices: [{ finish_reason: "stop", message: { content: "text", refusal: "refused" } }] },
    { choices: [{ finish_reason: "stop", message: { content: "x".repeat(8001) } }] },
  ])
    expect(() => structuredGenerationResult(input, bad)).toThrow();
});
