import type { EditStyle, ImageModel } from "../lib/ai-image";

export function imageModelName(model: ImageModel = "schnell") {
  return model === "schnell"
    ? "@cf/black-forest-labs/flux-1-schnell"
    : `@cf/black-forest-labs/flux-2-${model}`;
}

/** Read dimensions without allocating decoded pixels. Model decoding remains authoritative. */
export function imageDimensions(bytes: Uint8Array, type: string) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0,
    height = 0;
  if (type === "image/png" && bytes.length >= 33) {
    width = view.getUint32(16);
    height = view.getUint32(20);
  } else if (type === "image/webp" && bytes.length >= 30) {
    const format = new TextDecoder().decode(bytes.slice(12, 16));
    if (format === "VP8X") {
      width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
      height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
    } else if (format === "VP8L" && bytes[20] === 0x2f) {
      width = 1 + (view.getUint32(21, true) & 0x3fff);
      height = 1 + ((view.getUint32(21, true) >>> 14) & 0x3fff);
    } else if (
      format === "VP8 " &&
      bytes[23] === 0x9d &&
      bytes[24] === 0x01 &&
      bytes[25] === 0x2a
    ) {
      width = view.getUint16(26, true) & 0x3fff;
      height = view.getUint16(28, true) & 0x3fff;
    }
  } else if (type === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset++] !== 0xff) break;
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if (
        [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(
          marker,
        ) &&
        length >= 8
      ) {
        height = view.getUint16(offset + 3);
        width = view.getUint16(offset + 5);
        break;
      }
      offset += length;
    }
  }
  if (!width || !height) throw new Error("Invalid image dimensions");
  return { width, height };
}

export function imageForm(
  text: string,
  source?: { bytes: Uint8Array<ArrayBuffer>; contentType: string },
  style: EditStyle = "custom",
) {
  const form = new FormData();
  const preset = {
    custom: "",
    watercolor: "Render image 0 as a watercolor painting. ",
    studio: "Render the subject of image 0 as a studio product photo with a simple background. ",
    illustration: "Render image 0 as a flat vector-style illustration. ",
  }[style];
  form.set("prompt", preset + text);
  form.set("width", "512");
  form.set("height", "512");
  if (source) {
    const dimensions = imageDimensions(source.bytes, source.contentType);
    if (dimensions.width >= 512 || dimensions.height >= 512)
      throw new Error("Source image must be smaller than 512 pixels on each side");
    form.set("input_image_0", new Blob([source.bytes], { type: source.contentType }), "source");
  }
  return form;
}
export function multipartImagePayload(form: FormData) {
  const response = new Response(form);
  return {
    multipart: { body: response.body!, contentType: response.headers.get("content-type")! },
  };
}
