import { expect, test, vi } from "vitest";
import {
  cleanupFiles,
  deleteFile,
  fileQuota,
  uploadPolicy,
  listFilePage,
  readUpload,
  uploadFile,
} from "./files";
import type { AppStore, FileRecord } from "./data/contracts";

function fixture() {
  let row: FileRecord | undefined;
  const store = {
    reserve: vi.fn(async (input) => {
      row = { ...input, status: "uploading", updatedAt: 0, createdAt: new Date() };
      return true;
    }),
    ready: vi.fn(async () => {
      if (row) row.status = "ready";
      return true;
    }),
    beginDelete: vi.fn(async () => {
      if (row) row.status = "deleting";
      return row;
    }),
    delete: vi.fn(async () => {
      row = undefined;
    }),
    stale: vi.fn(async () => (row ? [row] : [])),
    hasKey: vi.fn(async () => Boolean(row)),
  };
  const bucket = {
    put: vi.fn(),
    delete: vi.fn(),
    list: vi.fn(async () => ({ objects: [], truncated: false })),
  };
  return {
    store,
    bucket,
    rows: () => row,
    fs: store as unknown as AppStore["files"],
    r2: bucket as unknown as R2Bucket,
  };
}
const file = () => new File(["hello"], "file.txt", { type: "text/plain" });

test("failed R2 write releases reservation only after confirmed deletion", async () => {
  const f = fixture();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  f.bucket.put.mockRejectedValue(new Error("private-payload"));
  f.bucket.delete.mockRejectedValueOnce(new Error("offline"));
  await expect(
    uploadFile(f.fs, f.r2, "owner", file(), { bytes: 100, files: 5 }),
  ).rejects.toMatchObject({ status: 503 });
  expect(f.rows()?.status).toBe("deleting");
  expect(f.store.delete).not.toHaveBeenCalled();
  const result = await cleanupFiles(f.fs, f.r2, undefined, Date.now() + 7200000);
  expect(result.removed).toBe(1);
  expect(f.rows()).toBeUndefined();
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/private-payload|offline/);
  log.mockRestore();
});
test("metadata failure after R2 put compensates and deletion failures remain retryable", async () => {
  const f = fixture();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  f.store.ready.mockRejectedValueOnce(new Error("db unavailable"));
  await expect(
    uploadFile(f.fs, f.r2, "owner", file(), { bytes: 100, files: 5 }),
  ).rejects.toMatchObject({ status: 503 });
  expect(f.bucket.delete).toHaveBeenCalledTimes(1);
  expect(f.rows()).toBeUndefined();
  const result = await uploadFile(f.fs, f.r2, "owner", file(), { bytes: 100, files: 5 });
  f.bucket.delete.mockRejectedValueOnce(new Error("offline"));
  await expect(deleteFile(f.fs, f.r2, result.id, "owner")).rejects.toMatchObject({ status: 503 });
  expect(f.rows()?.status).toBe("deleting");
  expect(await deleteFile(f.fs, f.r2, result.id, "owner")).toBe(true);
  expect(f.rows()).toBeUndefined();
  log.mockRestore();
});
test("invalid quota configuration cannot silently disable the cap", () => {
  expect(fileQuota({})).toEqual({ bytes: Number.MAX_SAFE_INTEGER, files: Number.MAX_SAFE_INTEGER });
  for (const value of ["-1", "0", "NaN", "1.5", "9007199254740992"])
    expect(() => fileQuota({ FILE_QUOTA_BYTES: value })).toThrow();
});
test("multipart validation rejects text fields, duplicate files and oversized streams", async () => {
  const form = new FormData();
  form.set("file", "not a file");
  await expect(
    readUpload(new Request("http://local", { method: "POST", body: form })),
  ).rejects.toMatchObject({ status: 400 });
  form.delete("file");
  form.append("file", file());
  form.append("file", file());
  await expect(
    readUpload(new Request("http://local", { method: "POST", body: form })),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    readUpload(
      new Request("http://local", {
        method: "POST",
        headers: { "content-type": "multipart/form-data; boundary=fixture" },
        body: new Uint8Array(11 * 1024 * 1024),
      }),
    ),
  ).rejects.toMatchObject({ status: 413 });
});

test("upload policies fail closed and enforce size, extension and private folder bounds", async () => {
  expect(uploadPolicy({ FILE_MAX_BYTES: "20", FILE_ALLOWED_EXTENSIONS: ".TXT,png,txt" })).toEqual({
    maxBytes: 20,
    extensions: ["txt", "png"],
  });
  for (const env of [
    { FILE_MAX_BYTES: "0" },
    { FILE_MAX_BYTES: "10485761" },
    { FILE_ALLOWED_EXTENSIONS: "image/png" },
    { FILE_ALLOWED_EXTENSIONS: "txt,,png" },
  ])
    expect(() => uploadPolicy(env)).toThrow();
  const request = (name = "file.txt", folder = "product/images", content = "hello") => {
    const form = new FormData();
    form.set("file", new File([content], name, { type: "text/plain" }));
    form.set("folder", folder);
    return new Request("http://local", { method: "POST", body: form });
  };
  const policy = uploadPolicy({ FILE_MAX_BYTES: "5", FILE_ALLOWED_EXTENSIONS: "txt" });
  expect((await readUpload(request("FILE.TXT"), policy)).folder).toBe("product/images");
  await expect(readUpload(request("file.exe"), policy)).rejects.toMatchObject({ status: 400 });
  await expect(readUpload(request("file.txt", "../other"), policy)).rejects.toMatchObject({
    status: 400,
  });
  await expect(readUpload(request("file.txt", "", "123456"), policy)).rejects.toMatchObject({
    status: 413,
  });
  const f = fixture();
  await uploadFile(f.fs, f.r2, "owner", file(), { bytes: 100, files: 5 }, "product/images");
  expect(f.rows()?.key).toMatch(/^files\/v1\/owner\/product\/images\/[a-f0-9-]+$/);
});
test("file cursors are bounded and cannot introduce an owner or arbitrary query", async () => {
  const page = vi.fn().mockResolvedValue([]),
    store = { page } as unknown as AppStore["files"];
  for (const query of [{ limit: 51 }, { limit: 0 }, { cursor: "invalid" }, { owner: "other" }])
    await expect(listFilePage(store, "owner", query, uploadPolicy({}))).rejects.toMatchObject({
      status: 400,
    });
  expect(page).not.toHaveBeenCalled();
  expect(await listFilePage(store, "owner", {}, uploadPolicy({}))).toMatchObject({
    files: [],
    nextCursor: null,
  });
  expect(page).toHaveBeenCalledWith("owner", 20, undefined);
});
