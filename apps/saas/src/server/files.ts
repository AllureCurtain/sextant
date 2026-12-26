import {
  fileFolderSchema,
  filePageQuerySchema,
  filePositionSchema,
  filePolicySchema,
  HARD_FILE_BYTES,
  type FilePolicy,
} from "../lib/file-contract";
import type { AppStore, FileQuota, FileRecord } from "./data/contracts";
import { uploadMetadataSchema } from "./api";
import type { Env } from "./env";

export class FileError extends Error {
  status: 400 | 409 | 413 | 503;

  constructor(status: 400 | 409 | 413 | 503, message: string) {
    super(message);
    this.status = status;
  }
}
export function uploadPolicy(
  env: Pick<Env, "FILE_MAX_BYTES" | "FILE_ALLOWED_EXTENSIONS">,
): FilePolicy {
  const raw = env.FILE_MAX_BYTES;
  if (raw !== undefined && !/^[1-9]\d*$/.test(raw))
    throw new FileError(503, "storage configuration unavailable");
  const extensions = env.FILE_ALLOWED_EXTENSIONS?.trim()
    ? env.FILE_ALLOWED_EXTENSIONS.split(",").map((value) =>
        value.trim().toLowerCase().replace(/^\./, ""),
      )
    : [];
  const parsed = filePolicySchema.safeParse({
    maxBytes: raw === undefined ? HARD_FILE_BYTES : Number(raw),
    extensions: [...new Set(extensions)],
  });
  if (!parsed.success) throw new FileError(503, "storage configuration unavailable");
  return parsed.data;
}
export async function listFilePage(
  store: AppStore["files"],
  userId: string,
  query: unknown,
  policy: FilePolicy,
) {
  const parsed = filePageQuerySchema.safeParse(query);
  if (!parsed.success) throw new FileError(400, "invalid file page");
  let after;
  try {
    after = parsed.data.cursor
      ? filePositionSchema.parse(
          JSON.parse(atob(parsed.data.cursor.replace(/-/g, "+").replace(/_/g, "/"))),
        )
      : undefined;
  } catch {
    throw new FileError(400, "invalid file cursor");
  }
  const rows = await store.page(userId, parsed.data.limit, after);
  const visible = rows.slice(0, parsed.data.limit),
    last = visible.at(-1);
  return {
    files: visible.map((f) => ({
      id: f.id,
      name: f.name,
      folder: fileFolder(f.key, userId),
      contentType: f.contentType,
      sizeBytes: f.sizeBytes,
      createdAt: Number(f.createdAt),
    })),
    nextCursor:
      rows.length > visible.length && last
        ? btoa(JSON.stringify({ createdAt: Number(last.createdAt), id: last.id }))
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/, "")
        : null,
    policy,
  };
}
function fileFolder(key: string, userId: string) {
  const prefix = `files/v1/${userId}/`;
  const value = key.startsWith(prefix)
    ? key.slice(prefix.length).split("/").slice(0, -1).join("/")
    : "";
  return fileFolderSchema.safeParse(value).success ? value : "";
}

export function fileQuota(env: Pick<Env, "FILE_QUOTA_BYTES" | "FILE_QUOTA_COUNT">): FileQuota {
  const number = (value: string | undefined, fallback: number) => {
    if (value === undefined) return fallback;
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
      throw new FileError(503, "storage configuration unavailable");
    return Number(value);
  };
  return {
    bytes: number(env.FILE_QUOTA_BYTES, Number.MAX_SAFE_INTEGER),
    files: number(env.FILE_QUOTA_COUNT, Number.MAX_SAFE_INTEGER),
  };
}

/** Bound bytes even when a client omits or lies about Content-Length. */
export async function readUpload(
  request: Request,
  policy = uploadPolicy({}),
): Promise<{ file: File; folder: string }> {
  const MAX_BODY_BYTES = policy.maxBytes + 64 * 1024;
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;"))
    throw new FileError(400, "expected multipart form data");
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES)
    throw new FileError(413, "upload exceeds the configured file limit");
  const reader = request.body?.getReader();
  if (!reader) throw new FileError(400, "missing upload body");
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new FileError(413, "upload exceeds the configured file limit");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const form = await new Response(bytes, {
      headers: { "content-type": request.headers.get("content-type")! },
    }).formData();
    const file = form.get("file");
    const fields = [...form.keys()];
    const folder = fileFolderSchema.safeParse(form.get("folder") ?? "");
    if (
      !(file instanceof File) ||
      form.getAll("file").length !== 1 ||
      form.getAll("folder").length > 1 ||
      fields.some((key) => key !== "file" && key !== "folder")
    )
      throw new FileError(400, "expected one file and an optional folder");
    if (!folder.success)
      throw new FileError(400, "invalid folder; use up to four lowercase segments");
    if (file.size > policy.maxBytes)
      throw new FileError(413, `file exceeds the ${policy.maxBytes}-byte limit`);
    const extension = file.name.includes(".") ? file.name.split(".").at(-1)!.toLowerCase() : "";
    if (policy.extensions.length && !policy.extensions.includes(extension))
      throw new FileError(400, "file extension is not allowed");
    if (
      !uploadMetadataSchema.safeParse({
        name: file.name,
        contentType: file.type || "application/octet-stream",
        sizeBytes: file.size,
      }).success
    )
      throw new FileError(400, "invalid file metadata");
    return { file, folder: folder.data };
  } catch (error) {
    if (error instanceof FileError) throw error;
    throw new FileError(400, "invalid multipart upload");
  } finally {
    reader.releaseLock();
  }
}

async function remove(store: AppStore["files"], bucket: R2Bucket, row: FileRecord) {
  await bucket.delete(row.key);
  // Deleting metadata releases quota only after R2 confirms deletion.
  await store.delete(row.id, row.userId);
}

export async function uploadFile(
  store: AppStore["files"],
  bucket: R2Bucket,
  userId: string,
  file: File,
  quota: FileQuota,
  folder = "",
) {
  if (!fileFolderSchema.safeParse(folder).success) throw new FileError(400, "invalid file folder");
  const id = crypto.randomUUID();
  const input = {
    id,
    userId,
    name: file.name,
    key: `files/v1/${userId}/${folder ? folder + "/" : ""}${id}`,
    contentType: file.type || "application/octet-stream",
    sizeBytes: file.size,
  };
  try {
    if (!(await store.reserve(input, quota))) throw new FileError(409, "storage quota exceeded");
    await bucket.put(input.key, file.stream(), {
      httpMetadata: { contentType: input.contentType },
    });
    if (!(await store.ready(id, userId))) throw new Error("Upload reservation expired");
    return { id, name: file.name, sizeBytes: file.size };
  } catch (error) {
    if (error instanceof FileError) throw error;
    try {
      const row = await store.beginDelete(id, userId, true);
      if (row) await remove(store, bucket, row);
      // A ready row after an ambiguous database response must retain its object.
    } catch {
      /* The durable reservation remains available to maintenance. */
    }
    console.error(JSON.stringify({ event: "file_upload_failed" }));
    throw new FileError(503, "upload temporarily unavailable");
  }
}

export async function deleteFile(
  store: AppStore["files"],
  bucket: R2Bucket,
  id: string,
  userId: string,
) {
  try {
    const row = await store.beginDelete(id, userId);
    if (!row) return false;
    await remove(store, bucket, row);
    return true;
  } catch {
    console.error(JSON.stringify({ event: "file_delete_failed" }));
    throw new FileError(503, "deletion pending; please retry");
  }
}

/** Bounded and repeatable; an hour's grace keeps active uploads out of maintenance. */
export async function cleanupFiles(
  store: AppStore["files"],
  bucket: R2Bucket,
  cursor?: string,
  now = Date.now(),
) {
  const before = now - 60 * 60 * 1000;
  let removed = 0,
    failed = 0;
  for (const item of await store.stale(before)) {
    try {
      const row = await store.beginDelete(item.id, item.userId, item.status === "uploading");
      if (row) {
        await remove(store, bucket, row);
        removed++;
      }
    } catch {
      failed++;
    }
  }
  // Reconcile late writes and objects left after account deletion in our own prefix.
  const objects = await bucket.list({ prefix: "files/v1/", limit: 50, cursor });
  for (const object of objects.objects) {
    if (object.uploaded.getTime() >= before) continue;
    try {
      if (!(await store.hasKey(object.key))) {
        await bucket.delete(object.key);
        removed++;
      }
    } catch {
      failed++;
    }
  }
  if (failed) console.error(JSON.stringify({ event: "file_cleanup_failed", count: failed }));
  return { removed, failed, cursor: objects.truncated ? objects.cursor : null };
}
