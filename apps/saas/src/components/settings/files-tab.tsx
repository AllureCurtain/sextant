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
    <div className="max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle>Files</CardTitle>
          <CardDescription>
            Private files in Cloudflare R2.
            {filesData &&
              ` Up to ${filesData.policy.maxBytes.toLocaleString("en-US")} bytes per file. ${filesData.policy.extensions.length ? `Allowed extensions: ${filesData.policy.extensions.join(", ")}.` : "All extensions allowed."}`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-panel-2/35 p-3.5 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="upload-folder" className="text-xs">
                Folder for new uploads
              </Label>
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
            <div className="shrink-0 sm:pb-5">
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-panel px-3.5 text-sm font-medium text-ink-1 shadow-xs transition-[background-color,border-color] duration-150 select-none hover:border-ink-3/60 hover:bg-panel-2">
                <Upload className="h-4 w-4 text-coral-500" aria-hidden="true" />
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
            </div>
          </div>

          {message && (
            <p role="alert" className="text-xs text-down">
              {message}
            </p>
          )}

          {filesError && (
            <div role="alert" className="space-y-2 text-sm text-down">
              <p>Could not load files. Try again.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
                Retry files
              </Button>
            </div>
          )}
          {filesLoading && <p className="text-sm text-ink-3">Loading files…</p>}
          {!filesLoading && !filesError && files.length === 0 && (
            <p className="text-sm text-ink-3">No files on this page.</p>
          )}
          {files.length > 0 && (
            <div className="-mx-5 overflow-x-auto">
              <table aria-label="Private files" className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="border-y border-border bg-panel-2/50 text-left">
                    <th className="h-9 px-5 text-[11px] font-medium text-ink-3 select-none">
                      Name
                    </th>
                    <th className="h-9 px-3.5 text-[11px] font-medium text-ink-3 select-none">
                      Folder
                    </th>
                    <th className="h-9 px-3.5 text-[11px] font-medium text-ink-3 select-none">
                      Type
                    </th>
                    <th className="h-9 px-3.5 text-right text-[11px] font-medium text-ink-3 select-none">
                      Size
                    </th>
                    <th className="h-9 px-3.5 text-[11px] font-medium text-ink-3 select-none">
                      Uploaded
                    </th>
                    <th className="h-9 px-5 text-right text-[11px] font-medium text-ink-3 select-none">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {files.map((f) => (
                    <tr
                      key={f.id}
                      className="transition-colors duration-150 hover:bg-ink-1/[0.025] dark:hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-2.5 font-medium text-ink-1">
                        <span className="flex items-center gap-2">
                          <FileIcon
                            className="h-3.5 w-3.5 shrink-0 text-coral-500"
                            aria-hidden="true"
                          />
                          <span className="truncate">{f.name}</span>
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-ink-3">{f.folder || "Root"}</td>
                      <td className="px-3.5 py-2.5 font-mono text-xs text-ink-2">
                        {f.contentType}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-xs text-ink-2 tabular-nums">
                        {f.sizeBytes < 1024
                          ? `${f.sizeBytes} B`
                          : f.sizeBytes < 1024 * 1024
                            ? `${(f.sizeBytes / 1024).toFixed(1)} KB`
                            : `${(f.sizeBytes / (1024 * 1024)).toFixed(1)} MB`}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-ink-3 tabular-nums">
                        {new Date(f.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={`/api/files/${f.id}/download`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-panel-2 hover:text-ink-1"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            Download
                          </a>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              void deleteFile(f.id);
                            }}
                            disabled={deleting === f.id}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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

          <nav aria-label="File pages" className="flex items-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pages.length === 1 || isFetching}
              onClick={() => setPages((current) => current.slice(0, -1))}
            >
              Previous files
            </Button>
            <span className="text-xs text-ink-3 tabular-nums">Page {pages.length}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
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
    </div>
  );
}
