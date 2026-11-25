/** Resize only the selected local image before uploading it for a bounded edit. */
export async function resizeImage(file: File, maxDimension: number): Promise<File> {
  const image = await createImageBitmap(file);
  try {
    if (image.width <= maxDimension && image.height <= maxDimension) return file;
    const scale = Math.min(maxDimension / image.width, maxDimension / image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image resizing unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error("Image resizing failed"))),
        "image/png",
      ),
    );
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + "-resized.png", {
      type: "image/png",
    });
  } finally {
    image.close();
  }
}
