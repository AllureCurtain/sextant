import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ProfileAvatar } from "#/components/profile-avatar";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { useAvatar } from "#/lib/api";
import { CAPTION_IMAGE_TYPES, MAX_CAPTION_IMAGE_BYTES } from "#/lib/ai-caption";
import { refreshPrivateQuery, useAccountId } from "#/lib/private-query";

export function ProfileAvatarSettings() {
  const ownerId = useAccountId();
  const queryClient = useQueryClient();
  const avatar = useAvatar();
  const [file, setFile] = useState<File>();
  const [inputKey, setInputKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [uploadedId, setUploadedId] = useState<string>();

  async function save(remove = false) {
    setBusy(true);
    setError(undefined);
    setMessage(undefined);
    let fileId = uploadedId;
    try {
      if (!remove && !fileId) {
        if (
          !file ||
          !CAPTION_IMAGE_TYPES.some((type) => type === file.type) ||
          file.size > MAX_CAPTION_IMAGE_BYTES
        )
          throw new Error("Choose a PNG, JPEG or WebP image up to 4 MiB.");
        const form = new FormData();
        form.set("file", file);
        const upload = await fetch("/api/files/upload", { method: "POST", body: form });
        const result = (await upload.json()) as { id?: string; error?: string };
        if (!upload.ok || !result.id)
          throw new Error(result.error ?? "Upload failed. Please retry.");
        fileId = result.id;
        setUploadedId(fileId);
        await refreshPrivateQuery(queryClient, "files", ownerId);
      }
      const response = await fetch("/api/account/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId: remove ? null : fileId }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update avatar. Please retry.");
      await refreshPrivateQuery(queryClient, "avatar", ownerId);
      setFile(undefined);
      setUploadedId(undefined);
      setInputKey((key) => key + 1);
      setMessage(remove ? "Avatar removed. The file is still in Files." : "Avatar updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update avatar. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3 border-t border-border pt-5">
      <div className="flex items-center gap-4">
        <ProfileAvatar large />
        <div>
          <p className="text-sm font-medium">Profile avatar</p>
          <p className="mt-1 text-xs text-ink-3">
            PNG, JPEG or WebP, up to 4 MiB. Your upload policy and storage quota also apply.
          </p>
        </div>
      </div>
      <Label htmlFor="profile-avatar">Choose avatar image</Label>
      <Input
        key={inputKey}
        id="profile-avatar"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        disabled={busy}
        onChange={(event) => {
          setFile(event.target.files?.[0]);
          setUploadedId(undefined);
          setError(undefined);
          setMessage(undefined);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || !file} onClick={() => void save()}>
          {busy ? "Saving…" : "Save avatar"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy || !avatar.data?.fileId}
          onClick={() => void save(true)}
        >
          Remove avatar
        </Button>
      </div>
      {avatar.isError && (
        <p role="alert" className="text-sm text-down">
          Could not load avatar settings.{" "}
          <button type="button" onClick={() => void avatar.refetch()}>
            Retry
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-down">
          {error}
          {uploadedId && " Your uploaded file is retained in Files; retry saving to reuse it."}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-up">
          {message}
        </p>
      )}
      <p className="text-xs text-ink-3">
        Only you can view this image. Replacing or removing an avatar keeps the old file in Files,
        where you can delete it.
      </p>
    </div>
  );
}
