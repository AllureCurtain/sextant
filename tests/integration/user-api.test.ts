import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { api, origin, register, type Account } from "./helpers";

const captionPng = readFileSync(new URL("../fixtures/caption.png", import.meta.url));

async function createKey(account: Account, name: string, scopes?: string[] | null) {
  const payload = scopes === undefined ? { name } : { name, scopes };
  const response = await api(account, "keys", "POST", payload);
  expect(response.status).toBe(201);
  return (await response.json()) as {
    id: string;
    name: string;
    key: string;
    prefix: string;
    scopes: string[] | null;
    createdAt: number;
  };
}

function bearerRequest(
  key: string,
  path: string,
  method = "GET",
  body?: unknown,
  extraHeaders: Record<string, string> = {},
) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "CF-Connecting-IP": crypto.randomUUID(),
    ...extraHeaders,
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  return fetch(`${origin}/api/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function uploadPngWithKey(key: string, filename = "caption.png") {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(captionPng)], { type: "image/png" }), filename);
  return fetch(`${origin}/api/files/upload`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "CF-Connecting-IP": crypto.randomUUID(),
    },
    body: form,
  });
}

async function waitForTask(key: string, id: string) {
  for (let i = 0; i < 40; i++) {
    const response = await bearerRequest(key, `ai/tasks/${id}`);
    if (response.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      continue;
    }
    expect(response.status).toBe(200);
    const task = (await response.json()) as {
      id: string;
      status: string;
      result: string | null;
      error: string | null;
    };
    if (task.status === "succeeded" || task.status === "failed") return task;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Generation task did not settle");
}

test("legacy unscoped sk_live_* key works end-to-end across files, AI caption, billing reads, notifications, and cache", async () => {
  const account = await register();
  const created = await createKey(account, "Legacy Unscoped Key");
  expect(created.key.startsWith("sk_live_")).toBe(true);
  expect(created.scopes).toBeNull();

  const listedKeys = await api(account, "keys").then((r) => r.json());
  expect(listedKeys.keys).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: created.id, name: "Legacy Unscoped Key", scopes: null }),
    ]),
  );

  // Upload PNG -> list -> download -> AI caption task -> delete file
  const uploadRes = await uploadPngWithKey(created.key);
  expect(uploadRes.status).toBe(201);
  const uploaded = (await uploadRes.json()) as { id: string; name: string; sizeBytes: number };

  const filesRes = await bearerRequest(created.key, "files");
  expect(filesRes.status).toBe(200);
  const filesBody = (await filesRes.json()) as { files: Array<{ id: string }> };
  expect(filesBody.files.some((f) => f.id === uploaded.id)).toBe(true);

  const downloadRes = await bearerRequest(created.key, `files/${uploaded.id}/download`);
  expect(downloadRes.status).toBe(200);
  expect(Buffer.from(await downloadRes.arrayBuffer())).toEqual(captionPng);

  const captionRes = await bearerRequest(
    created.key,
    "ai/tasks",
    "POST",
    {
      kind: "caption",
      fileId: uploaded.id,
      text: "Describe this image",
      captionStyle: "alt-text",
    },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(captionRes.status).toBe(202);
  const queuedTask = (await captionRes.json()) as { id: string };
  const settledTask = await waitForTask(created.key, queuedTask.id);
  expect(settledTask.status).toBe("succeeded");
  expect(settledTask.result).toContain("teal sailboat");

  const tasksRes = await bearerRequest(created.key, "ai/tasks");
  expect(tasksRes.status).toBe(200);
  const tasksList = (await tasksRes.json()) as Array<{ id: string }>;
  expect(tasksList.some((t) => t.id === queuedTask.id)).toBe(true);

  const deleteFileRes = await bearerRequest(created.key, `files/${uploaded.id}`, "DELETE");
  expect(deleteFileRes.status).toBe(200);
  expect(await deleteFileRes.json()).toEqual({ ok: true });

  // Billing & credit reads
  expect((await bearerRequest(created.key, "entitlement")).status).toBe(200);
  expect((await bearerRequest(created.key, "orders")).status).toBe(200);
  expect((await bearerRequest(created.key, "credits/ledger")).status).toBe(200);
  expect((await bearerRequest(created.key, "credits/lots")).status).toBe(200);
  expect((await bearerRequest(created.key, "credits/redemptions")).status).toBe(200);
  expect((await bearerRequest(created.key, "usage")).status).toBe(200);

  // Notifications (key creation queues a welcome notification)
  let notifications: Array<{ id: string; readAt: number | null }> = [];
  await expect
    .poll(
      async () => {
        const res = await bearerRequest(created.key, "notifications");
        expect(res.status).toBe(200);
        const body = (await res.json()) as {
          notifications: Array<{ id: string; readAt: number | null }>;
        };
        notifications = body.notifications;
        return notifications.length;
      },
      { timeout: 5_000 },
    )
    .toBeGreaterThanOrEqual(1);

  const readOne = await bearerRequest(
    created.key,
    `notifications/${notifications[0].id}/read`,
    "POST",
  );
  expect(readOne.status).toBe(200);
  expect(await readOne.json()).toEqual({ ok: true });

  const readAll = await bearerRequest(created.key, "notifications/read-all", "POST");
  expect(readAll.status).toBe(200);
  expect(await readAll.json()).toEqual({ ok: true });

  // Per-user KV cache
  const cacheKey = `user-api-${crypto.randomUUID()}`;
  const putCache = await bearerRequest(created.key, `cache/${cacheKey}`, "PUT", {
    value: "scoped-ok",
  });
  expect(putCache.status).toBe(200);
  expect(await putCache.json()).toEqual({ ok: true });

  const getCache = await bearerRequest(created.key, `cache/${cacheKey}`);
  expect(getCache.status).toBe(200);
  expect(await getCache.json()).toEqual({ value: "scoped-ok" });
}, 25_000);

test("scoped sk_live_* keys enforce least-privilege access per domain", async () => {
  const account = await register();

  // 1. Read-only key (also checks scope deduplication and persistence)
  const readKey = await createKey(account, "Read Only Key", ["read", "read"]);
  expect(readKey.scopes).toEqual(["read"]);

  const listed = await api(account, "keys").then((r) => r.json());
  expect(listed.keys).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: readKey.id, scopes: ["read"] })]),
  );

  expect((await bearerRequest(readKey.key, "orders")).status).toBe(200);
  expect((await bearerRequest(readKey.key, "credits/ledger")).status).toBe(200);
  expect((await bearerRequest(readKey.key, "credits/lots")).status).toBe(200);
  expect((await bearerRequest(readKey.key, "credits/redemptions")).status).toBe(200);
  expect((await bearerRequest(readKey.key, "notifications")).status).toBe(200);
  expect((await bearerRequest(readKey.key, "files")).status).toBe(200);
  expect((await bearerRequest(readKey.key, "entitlement")).status).toBe(200);
  expect((await bearerRequest(readKey.key, "usage")).status).toBe(200);

  const readUpload = await uploadPngWithKey(readKey.key);
  expect(readUpload.status).toBe(403);
  expect(await readUpload.json()).toEqual({ error: "API key lacks required scope" });

  const readConsume = await bearerRequest(readKey.key, "credits/consume", "POST", undefined, {
    "Idempotency-Key": crypto.randomUUID(),
  });
  expect(readConsume.status).toBe(403);

  const readAi = await bearerRequest(
    readKey.key,
    "ai/tasks",
    "POST",
    { kind: "summarize", text: "Hello world" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(readAi.status).toBe(403);

  expect((await api(account, `keys/${readKey.id}`, "DELETE")).status).toBe(200);

  // 2. Files-only key
  const filesKey = await createKey(account, "Files Only Key", ["files"]);
  expect(filesKey.scopes).toEqual(["files"]);

  const fileUpload = await uploadPngWithKey(filesKey.key);
  expect(fileUpload.status).toBe(201);
  const uploaded = (await fileUpload.json()) as { id: string };

  expect((await bearerRequest(filesKey.key, "files")).status).toBe(200);
  expect((await bearerRequest(filesKey.key, `files/${uploaded.id}/download`)).status).toBe(200);
  expect((await bearerRequest(filesKey.key, `files/${uploaded.id}`, "DELETE")).status).toBe(200);

  expect(
    (
      await bearerRequest(filesKey.key, "credits/consume", "POST", undefined, {
        "Idempotency-Key": crypto.randomUUID(),
      })
    ).status,
  ).toBe(403);
  expect((await bearerRequest(filesKey.key, "orders")).status).toBe(403);

  expect((await api(account, `keys/${filesKey.id}`, "DELETE")).status).toBe(200);

  // 3. Credits-only key
  const creditsKey = await createKey(account, "Credits Only Key", ["credits"]);
  expect(creditsKey.scopes).toEqual(["credits"]);

  const consumeRes = await bearerRequest(creditsKey.key, "credits/consume", "POST", undefined, {
    "Idempotency-Key": crypto.randomUUID(),
  });
  expect(consumeRes.status).toBe(200);
  expect(await consumeRes.json()).toMatchObject({ ok: true, credits: 9 });

  expect((await uploadPngWithKey(creditsKey.key)).status).toBe(403);
  expect((await bearerRequest(creditsKey.key, "orders")).status).toBe(403);
});

test("session-only and admin boundaries reject sk_live_* bearer tokens", async () => {
  const account = await register();
  const fullKey = await createKey(account, "Boundary Test Key");

  expect((await bearerRequest(fullKey.key, "keys", "POST", { name: "Nested Key" })).status).toBe(
    401,
  );
  expect((await bearerRequest(fullKey.key, "keys")).status).toBe(401);
  expect(
    (
      await bearerRequest(
        fullKey.key,
        "checkout",
        "POST",
        { productCode: "credit-pack" },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(401);
  expect((await bearerRequest(fullKey.key, "billing-portal", "POST")).status).toBe(401);
  expect(
    (
      await bearerRequest(
        fullKey.key,
        "credits/redeem",
        "POST",
        { code: "TEST-CODE-1234" },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(401);
  expect(
    (
      await bearerRequest(
        fullKey.key,
        "account/delete",
        "POST",
        { confirmation: "DELETE" },
        { Origin: origin },
      )
    ).status,
  ).toBe(401);
  expect((await bearerRequest(fullKey.key, "session")).status).toBe(401);
  expect((await bearerRequest(fullKey.key, "admin/users")).status).toBe(403);
  expect((await bearerRequest(fullKey.key, "admin/openapi.json")).status).toBe(403);

  const anonAdminSpec = await fetch(`${origin}/api/admin/openapi.json`);
  expect(anonAdminSpec.status).toBe(403);

  const publicSpecRes = await fetch(`${origin}/api/openapi.json`);
  expect(publicSpecRes.status).toBe(200);
  const publicSpec = (await publicSpecRes.json()) as {
    openapi: string;
    paths: Record<string, unknown>;
  };
  expect(publicSpec.openapi).toBe("3.1.0");
  expect(Object.keys(publicSpec.paths).some((p) => p.startsWith("/api/admin/"))).toBe(false);
  expect(publicSpec.paths["/api/health"]).toBeDefined();
});
