import { useQueryClient } from "@tanstack/react-query";
import { Download, FileIcon, Trash2, Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { useFiles } from "#/lib/api";
import { refreshPrivateQuery, useAccountId } from "#/lib/private-query";

export function FilesTab() {
  const ownerId = useAccountId();
  const queryClient = useQueryClient();
  const [pages, setPages] = useState<(string | undefined)[]>([undefined]);
  const [folder, setFolder] = useState("");
  const {
    data: filesData,
    isLoading: filesLoading,
    isFetching,
    error: filesError,
    refetch,
  } = useFiles(pages.at(-1));

  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function uploadFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.append("file", file);
      if (folder) form.append("folder", folder);
      const res = await fetch("/api/files/upload", { method: "POST", body: form });
      const data = await res.json<{ id?: string; error?: string }>();
      if (!res.ok) {
        setMessage(data.error ?? "Upload failed");
        return;
      }
      await refreshPrivateQuery(queryClient, "files", ownerId);
      await refreshPrivateQuery(queryClient, "avatar", ownerId);
      setPages([undefined]);
    } catch {
      setMessage("Upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function deleteFile(id: string) {
    setDeleting(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/files/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json<{ error?: string }>();
        setMessage(data.error ?? "Failed to delete file");
        return;
      }
      await refreshPrivateQuery(queryClient, "files", ownerId);
      await refreshPrivateQuery(queryClient, "avatar", ownerId);
    } catch {
      setMessage("Deletion failed. Check your connection and try again.");
    } finally {
      setDeleting(null);
    }
  }

  const files = filesData?.files ?? [];

  return (
    <Card className="glass-surface mt-6">
      <CardHeader>
        <CardTitle>Files</CardTitle>
        <CardDescription>
          Private files in Cloudflare R2.
          {filesData &&
            ` Up to ${filesData.policy.maxBytes.toLocaleString("en-US")} bytes per file. ${filesData.policy.extensions.length ? `Allowed extensions: ${filesData.policy.extensions.join(", ")}.` : "All extensions allowed."}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="upload-folder">Folder for new uploads</Label>
          <Input
            id="upload-folder"
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            maxLength={120}
            placeholder="e.g. product/images"
            pattern="[a-z0-9-]+(/[a-z0-9-]+){0,3}"
          />
          <p className="text-xs text-ink-3">
            Optional. Up to four lowercase folder segments. Files always remain private to your
            account.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-border-strong bg-panel px-4.5 text-sm font-semibold text-ink-1 shadow-xs transition-[transform,background-color,border-color] duration-200 hover:-translate-y-px hover:bg-panel-2">
            <Upload className="h-4 w-4 text-coral-500" />
            {uploading ? "Uploading…" : "Upload file"}
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                void uploadFile(e);
              }}
              disabled={uploading || !filesData}
              accept={
                filesData?.policy.extensions.map((extension) => `.${extension}`).join(",") ||
                undefined
              }
            />
          </label>
          {message && (
            <p role="alert" className="text-sm text-down">
              {message}
            </p>
          )}
        </div>

        {filesError && (
          <div role="alert" className="space-y-2 text-sm text-down">
            <p>Could not load files. Try again.</p>
            <Button variant="outline" onClick={() => void refetch()}>
              Retry files
            </Button>
          </div>
        )}
        {filesLoading && <p className="text-sm text-ink-3">Loading files…</p>}
        {!filesLoading && !filesError && files.length === 0 && (
          <p className="text-sm text-ink-3">No files on this page.</p>
        )}
        {files.length > 0 && (
          <div className="-mx-6 overflow-x-auto">
            <table aria-label="Private files" className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-y border-border bg-panel-2/65 text-left text-xs font-semibold tracking-wide text-ink-3 uppercase">
                  <th className="px-6 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Folder</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">Size</th>
                  <th className="px-4 py-2.5">Uploaded</th>
                  <th className="px-6 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {files.map((f) => (
                  <tr key={f.id} className="transition-colors hover:bg-panel-2/50">
                    <td className="px-6 py-3 font-medium text-ink-1">
                      <span className="flex items-center gap-2">
                        <FileIcon className="h-3.5 w-3.5 text-coral-500" />
                        {f.name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-3">{f.folder || "Root"}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-2">{f.contentType}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-ink-2 tabular-nums">
                      {f.sizeBytes < 1024
                        ? `${f.sizeBytes} B`
                        : f.sizeBytes < 1024 * 1024
                          ? `${(f.sizeBytes / 1024).toFixed(1)} KB`
                          : `${(f.sizeBytes / (1024 * 1024)).toFixed(1)} MB`}
                    </td>
                    <td className="px-4 py-3 text-ink-3">
                      {new Date(f.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <a
                          href={`/api/files/${f.id}/download`}
                          className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink-1"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </a>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            void deleteFile(f.id);
                          }}
                          disabled={deleting === f.id}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {deleting === f.id ? "Deleting…" : "Delete"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <nav aria-label="File pages" className="flex items-center gap-3">
          <Button
            variant="outline"
            disabled={pages.length === 1 || isFetching}
            onClick={() => setPages((current) => current.slice(0, -1))}
          >
            Previous files
          </Button>
          <span className="text-sm text-ink-3 tabular-nums">Page {pages.length}</span>
          <Button
            variant="outline"
            disabled={!filesData?.nextCursor || isFetching}
            onClick={() => {
              const nextCursor = filesData?.nextCursor;
              if (nextCursor) setPages((current) => [...current, nextCursor]);
            }}
          >
            Next files
          </Button>
        </nav>
      </CardContent>
    </Card>
  );
}
