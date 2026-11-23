import type { AppStore, FileQuota, FileRecord } from "./data/contracts";
import { uploadMetadataSchema } from "./api";
import type { Env } from "./env";

export class FileError extends Error {
  constructor(
    public status: 400 | 409 | 413 | 503,
    message: string,
  ) {
    super(message);
  }
}
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_BODY_BYTES = MAX_FILE_BYTES + 64 * 1024;

export function fileQuota(env: Pick<Env, "FILE_QUOTA_BYTES" | "FILE_QUOTA_COUNT">): FileQuota {
  const number = (value: string | undefined, fallback: number) => {
    if (value === undefined) return fallback;
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
      throw new FileError(503, "storage configuration unavailable");
    return Number(value);
  };
  return {
    bytes: number(env.FILE_QUOTA_BYTES, 100 * 1024 * 1024),
    files: number(env.FILE_QUOTA_COUNT, 100),
  };
}

/** Bound bytes even when a client omits or lies about Content-Length. */
export async function readUpload(request: Request): Promise<File> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;"))
    throw new FileError(400, "expected multipart form data");
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES)
    throw new FileError(413, "upload too large (10 MB max)");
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
        throw new FileError(413, "upload too large (10 MB max)");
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
    if (!(file instanceof File) || [...form.keys()].length !== 1)
      throw new FileError(400, "expected one file");
    if (file.size > MAX_FILE_BYTES) throw new FileError(413, "file too large (10 MB max)");
    if (
      !uploadMetadataSchema.safeParse({
        name: file.name,
        contentType: file.type || "application/octet-stream",
        sizeBytes: file.size,
      }).success
    )
      throw new FileError(400, "invalid file metadata");
    return file;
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
) {
  const id = crypto.randomUUID();
  const input = {
    id,
    userId,
    name: file.name,
    key: `files/v1/${userId}/${id}`,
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
