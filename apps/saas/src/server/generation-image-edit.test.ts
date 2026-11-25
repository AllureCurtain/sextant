import { expect, test } from "vitest";
import {
  imageDimensions,
  imageForm,
  imageModelName,
  multipartImagePayload,
} from "./generation-image-edit";
function png(width = 128, height = 96) {
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}
test("Klein editing sends the owned binary image and fixed output dimensions", async () => {
  const bytes = png();
  const form = imageForm("Keep the boat.", { bytes, contentType: "image/png" }, "watercolor");
  expect(form.get("prompt")).toBe("Render image 0 as a watercolor painting. Keep the boat.");
  expect(form.get("width")).toBe("512");
  expect(form.get("height")).toBe("512");
  const payload = multipartImagePayload(form);
  expect(payload.multipart.contentType).toContain("multipart/form-data; boundary=");
  const decoded = await new Response(payload.multipart.body, {
    headers: { "content-type": payload.multipart.contentType },
  }).formData();
  expect(new Uint8Array(await (decoded.get("input_image_0") as File).arrayBuffer())).toEqual(bytes);
  expect(decoded.get("prompt")).toBe(form.get("prompt"));
});
test("text generation has no reference file and model selection stays explicit", () => {
  expect(imageForm("A boat").get("input_image_0")).toBeNull();
  expect(imageModelName()).toBe("@cf/black-forest-labs/flux-1-schnell");
  expect(imageModelName("klein-4b")).toBe("@cf/black-forest-labs/flux-2-klein-4b");
  expect(imageModelName("klein-9b")).toBe("@cf/black-forest-labs/flux-2-klein-9b");
});
test("image headers expose dimensions and reject oversized or invalid references", () => {
  expect(imageDimensions(png(), "image/png")).toEqual({ width: 128, height: 96 });
  for (const bytes of [png(0, 96), png(512, 100), png(100, 512), png(50000, 50000)])
    expect(() => imageForm("Edit", { bytes, contentType: "image/png" })).toThrow();
  expect(() => imageDimensions(new Uint8Array(3), "image/jpeg")).toThrow();
  const jpg = new Uint8Array([255, 216, 255, 192, 0, 11, 8, 0, 96, 0, 128, 1, 1, 17, 0, 255, 217]);
  expect(imageDimensions(jpg, "image/jpeg")).toEqual({ width: 128, height: 96 });
  const webp = new Uint8Array(30);
  webp.set(new TextEncoder().encode("VP8X"), 12);
  webp[24] = 127;
  webp[27] = 95;
  expect(imageDimensions(webp, "image/webp")).toEqual({ width: 128, height: 96 });
});
