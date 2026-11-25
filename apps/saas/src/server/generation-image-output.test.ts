import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { generatedImage } from "./generation-image-output";
import { generationRequestSchema } from "./api";
const fileId = "00000000-0000-4000-8000-000000000001";
test("generated JPEG and PNG results have bounded dimensions and a matching file type", () => {
  for (const [name, contentType] of [
    ["generated-image.jpg", "image/jpeg"],
    ["caption.png", "image/png"],
  ]) {
    const bytes = readFileSync(new URL(`../../../../tests/fixtures/${name}`, import.meta.url));
    expect(generatedImage({ image: bytes.toString("base64") })).toMatchObject({
      contentType,
      bytes: new Uint8Array(bytes),
    });
  }
  for (const image of ["/9j/2Q==", "invalid!", Buffer.alloc(32).toString("base64")])
    expect(() => generatedImage({ image })).toThrow();
});
test("image edit and model controls validate before reservation", () => {
  expect(
    generationRequestSchema.safeParse({
      kind: "edit-image",
      text: "Keep the boat",
      fileId,
      imageModel: "klein-9b",
      editStyle: "watercolor",
    }).success,
  ).toBe(true);
  for (const bad of [
    { kind: "edit-image", text: "Keep the boat" },
    { kind: "edit-image", text: "Keep the boat", fileId, imageModel: "schnell" },
    { kind: "edit-image", text: "x".repeat(1001), fileId },
    { kind: "image", text: "A boat", fileId },
    { kind: "image", text: "A boat", editStyle: "watercolor" },
    { kind: "chat", text: "A boat", imageModel: "klein-4b" },
  ])
    expect(generationRequestSchema.safeParse(bad).success).toBe(false);
});
