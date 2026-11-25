import { z } from "zod";
import { imageDimensions } from "./generation-image-edit";
import { matchesImageType } from "./generation-image-input";
export const MAX_GENERATED_IMAGE_BYTES = 8 * 1024 * 1024;
export function generatedImage(output: unknown) {
  const { image } = z
    .object({
      image: z
        .string()
        .min(4)
        .max(Math.ceil(MAX_GENERATED_IMAGE_BYTES / 3) * 4)
        .regex(/^[A-Za-z0-9+/]*={0,2}$/),
    })
    .parse(output);
  const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
  if (bytes.length > MAX_GENERATED_IMAGE_BYTES) throw new Error("Image output too large");
  const contentType = matchesImageType(bytes, "image/jpeg")
    ? "image/jpeg"
    : matchesImageType(bytes, "image/png")
      ? "image/png"
      : null;
  if (!contentType) throw new Error("Invalid image output");
  const dimensions = imageDimensions(bytes, contentType);
  if (dimensions.width > 2048 || dimensions.height > 2048)
    throw new Error("Image output dimensions too large");
  return { bytes, contentType, extension: contentType === "image/jpeg" ? "jpg" : "png" };
}
