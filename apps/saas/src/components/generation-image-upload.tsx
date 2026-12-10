import { resizeImage } from "#/lib/resize-image";
import { useEffect, useRef, useState } from "react";
import { CAPTION_IMAGE_TYPES, MAX_CAPTION_IMAGE_BYTES } from "#/lib/ai-caption";
import { uploadResponseSchema } from "#/server/api";
import { Label } from "./ui/label";

export function GenerationImageUpload({
  onChange,
  maxDimension,
}: {
  onChange: (id: string | null) => void;
  maxDimension?: number;
}) {
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const serial = useRef(0);

  useEffect(
    () => () => {
      serial.current++;
    },
    [],
  );

  async function upload(file: File | undefined) {
    const current = ++serial.current;
    onChange(null);
    setName(null);
    setError(null);
    if (!file) return;
    if (
      !CAPTION_IMAGE_TYPES.some((type) => type === file.type) ||
      file.size > MAX_CAPTION_IMAGE_BYTES
    ) {
      setError("Choose a JPEG, PNG or WebP image up to 4 MiB.");
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      const source = maxDimension ? await resizeImage(file, maxDimension) : file;
      if (source.size > MAX_CAPTION_IMAGE_BYTES) throw new Error("Resized image is too large");
      form.set("file", source);
      const response = await fetch("/api/files/upload", { method: "POST", body: form });
      if (!response.ok)
        throw new Error("Image upload failed. Check your file storage and try again.");
      const result = uploadResponseSchema.parse(await response.json());
      if (current !== serial.current) return;
      onChange(result.id);
      setName(result.name);
    } catch {
      if (current === serial.current)
        setError("Image upload failed. Check your file storage and try again.");
    } finally {
      if (current === serial.current) setBusy(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor="generation-image">Source image</Label>
      <input
        id="generation-image"
        type="file"
        accept={CAPTION_IMAGE_TYPES.join(",")}
        disabled={busy}
        onChange={(event) => void upload(event.target.files?.[0])}
        className="block w-full min-w-0 text-sm text-ink-2 file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-border-strong file:bg-panel file:px-4 file:py-2 file:text-xs file:font-semibold file:text-ink-1 hover:file:bg-panel-2"
      />
      <p className="text-xs text-ink-3">
        JPEG, PNG or WebP, up to 4 MiB. Uploads stay private in your Files until you delete them.
        The selected image is sent to the AI provider when you generate.
      </p>
      {maxDimension && (
        <p className="text-xs text-ink-3">
          Images are resized to fit {maxDimension} × {maxDimension} pixels before upload for
          editing.
        </p>
      )}
      <p role="status" className="text-sm text-ink-2">
        {busy ? "Uploading image…" : name ? `Ready: ${name}` : "Choose an image to continue."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-down">
          {error}
        </p>
      )}
    </div>
  );
}
