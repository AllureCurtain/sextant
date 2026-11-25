import { CAPTION_IMAGE_TYPES, MAX_CAPTION_IMAGE_BYTES } from "../lib/ai-caption";
import type { AppStore } from "./data/contracts";

/** Signature checks reject mislabeled inputs; the model must still decode the image. */
export function matchesImageType(bytes: Uint8Array, type: string): boolean {
  if (type === "image/jpeg")
    return bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === "image/png")
    return (
      bytes.length >= 33 &&
      [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value) &&
      new TextDecoder().decode(bytes.slice(12, 16)) === "IHDR"
    );
  if (type === "image/webp")
    return (
      bytes.length >= 25 &&
      new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true) ===
        bytes.length - 8 &&
      new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
      new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP" &&
      ["VP8 ", "VP8L", "VP8X"].includes(new TextDecoder().decode(bytes.slice(12, 16)))
    );
  return false;
}

export async function ownedImage(
  store: AppStore["files"],
  bucket: R2Bucket,
  userId: string,
  fileId: string,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; contentType: string }> {
  const row = await store.findOwned(fileId, userId);
  if (
    !row ||
    row.status !== "ready" ||
    !CAPTION_IMAGE_TYPES.some((type) => type === row.contentType) ||
    row.sizeBytes < 4 ||
    row.sizeBytes > MAX_CAPTION_IMAGE_BYTES
  )
    throw new Error("Image unavailable");
  const object = await bucket.get(row.key);
  if (!object || object.size !== row.sizeBytes) throw new Error("Image unavailable");
  const reader = object.body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const read = async () => {
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_CAPTION_IMAGE_BYTES) throw new Error("Image too large");
      chunks.push(value);
    }
    if (length !== row.sizeBytes) throw new Error("Image unavailable");
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    if (!matchesImageType(bytes, row.contentType)) throw new Error("Invalid image format");
    return { bytes, contentType: row.contentType };
  };
  try {
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Image read timed out")), 10000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function imageDataUrl({ bytes, contentType }: { bytes: Uint8Array; contentType: string }) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${contentType};base64,${btoa(binary)}`;
}
export async function ownedImageDataUrl(
  store: AppStore["files"],
  bucket: R2Bucket,
  userId: string,
  fileId: string,
) {
  return imageDataUrl(await ownedImage(store, bucket, userId, fileId));
}
