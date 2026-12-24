import { bodyLimit } from "hono/body-limit";
import {
  chatStreamRequestSchema,
  createKeyRequestSchema,
  generationRequestSchema,
  idempotencyKeySchema,
} from "../api";
import { getStore } from "../data";
import { getEnv } from "../env";
import {
  deleteFile,
  FileError,
  fileQuota,
  listFilePage,
  readUpload,
  uploadFile,
  uploadPolicy,
} from "../files";
import { startStreamingChat } from "../generation-chat-stream";
import { searchAvailable } from "../generation-search";
import { generationAvailable, publicTask, submitGeneration } from "../generations";
import type { ApiApp } from "../http-context";
import {
  actorHasScope,
  generateApiKey,
  hashApiKey,
  notifyLater,
  parseStoredUserApiScopes,
  requireActor,
  requireUser,
  track,
} from "../http-context";

export function registerWorkspaceRoutes(app: ApiApp) {
  // Session-only API key management endpoints. Raw keys are never stored — the hash is —
  // and never returned after creation. Leaked API keys cannot mint or list keys.
  app.post("/api/keys", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);

    const body = await c.req.json().catch(() => null);
    const parsed = createKeyRequestSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: "invalid request" }, 400);

    const uniqueScopes = parsed.data.scopes ? Array.from(new Set(parsed.data.scopes)) : null;
    const raw = generateApiKey();
    const id = crypto.randomUUID();
    const row = await getStore().keys.create({
      id,
      userId: session.user.id,
      name: parsed.data.name,
      keyHash: await hashApiKey(raw),
      prefix: raw.slice(0, 8),
      scopes: uniqueScopes ? JSON.stringify(uniqueScopes) : null,
    });

    if (!row)
      return c.json(
        { error: "API key limit reached; revoke an unused key or upgrade your plan" },
        409,
      );

    track("key.create", { userId: session.user.id });
    notifyLater(
      session.user.id,
      "success",
      "API key created",
      "Store it safely — we won't show it again.",
    );

    return c.json(
      {
        id,
        name: parsed.data.name,
        key: raw, // shown once — never stored, never returned again
        prefix: raw.slice(0, 8),
        scopes: uniqueScopes,
        createdAt: row?.createdAt instanceof Date ? row.createdAt.getTime() : Date.now(),
      },
      201,
    );
  });

  app.get("/api/keys", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);

    const rows = await getStore().keys.list(session.user.id);

    return c.json({
      keys: rows.map((k) => ({
        ...k,
        scopes: parseStoredUserApiScopes(k.scopes),
        lastUsedAt: k.lastUsedAt instanceof Date ? k.lastUsedAt.getTime() : null,
        createdAt: k.createdAt instanceof Date ? k.createdAt.getTime() : Number(k.createdAt),
        revokedAt: k.revokedAt instanceof Date ? k.revokedAt.getTime() : null,
      })),
    });
  });

  app.delete("/api/keys/:id", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);

    const row = await getStore().keys.findOwned(c.req.param("id"), session.user.id);
    if (!row) return c.json({ error: "not found" }, 404);
    if (row.revokedAt) return c.json({ ok: true }); // already revoked — idempotent

    await getStore().keys.revoke(row.id, session.user.id);
    return c.json({ ok: true });
  });

  // Programmatic & browser usage audit trail (accepts session cookie or Bearer API key).
  app.get("/api/usage", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, ["read", "credits"]))
      return c.json({ error: "API key lacks required scope" }, 403);

    const rows = await getStore().usage.list(actor.userId);

    return c.json({
      events: rows.map((e) => ({
        ...e,
        createdAt: e.createdAt instanceof Date ? e.createdAt.getTime() : Number(e.createdAt),
      })),
    });
  });

  // Private R2 file storage (accepts session cookie or Bearer sk_live_… key).
  app.post("/api/files/upload", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "files"))
      return c.json({ error: "API key lacks required scope" }, 403);

    try {
      const { file, folder } = await readUpload(c.req.raw, uploadPolicy(getEnv()));
      const result = await uploadFile(
        getStore().files,
        getEnv().BUCKET,
        actor.userId,
        file,
        fileQuota(getEnv()),
        folder,
      );
      track("file.upload", { userId: actor.userId, props: { contentType: file.type } });
      return c.json(result, 201);
    } catch (error) {
      if (error instanceof FileError) return c.json({ error: error.message }, error.status);
      throw error;
    }
  });

  app.get("/api/files", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, ["files", "read"]))
      return c.json({ error: "API key lacks required scope" }, 403);

    try {
      return c.json(
        await listFilePage(getStore().files, actor.userId, c.req.query(), uploadPolicy(getEnv())),
      );
    } catch (error) {
      if (error instanceof FileError) return c.json({ error: error.message }, error.status);
      throw error;
    }
  });

  app.get("/api/files/:id/download", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, ["files", "read"]))
      return c.json({ error: "API key lacks required scope" }, 403);

    const row = await getStore().files.findOwned(c.req.param("id"), actor.userId);
    if (!row || row.status !== "ready") return c.json({ error: "not found" }, 404);

    const env = getEnv();
    const object = await env.BUCKET.get(row.key);
    if (!object) return c.json({ error: "file missing" }, 404);

    const headers = new Headers();
    headers.set("Content-Type", row.contentType);
    headers.set("Content-Disposition", `attachment; filename="${encodeURIComponent(row.name)}"`);
    headers.set("ETag", object.httpEtag);
    return new Response(object.body, { headers });
  });

  app.delete("/api/files/:id", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "files"))
      return c.json({ error: "API key lacks required scope" }, 403);

    try {
      if (!(await deleteFile(getStore().files, getEnv().BUCKET, c.req.param("id"), actor.userId)))
        return c.json({ error: "not found" }, 404);
      return c.json({ ok: true });
    } catch (error) {
      if (error instanceof FileError) return c.json({ error: error.message }, error.status);
      throw error;
    }
  });

  // Real-time multi-turn SSE streaming chat (accepts session cookie or Bearer sk_live_… key).
  app.post(
    "/api/ai/chat/stream",
    bodyLimit({
      maxSize: 65536,
      onError: (c) => c.json({ error: "chat request too large" }, 413),
    }),
    async (c) => {
      const actor = await requireActor(c.req.raw, { allowApiKey: true });
      if (!actor) return c.json({ error: "unauthorized" }, 401);
      if (!actorHasScope(actor, "ai"))
        return c.json({ error: "API key lacks required scope" }, 403);
      const key = idempotencyKeySchema.safeParse(c.req.header("Idempotency-Key"));
      const input = chatStreamRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!key.success || !input.success) return c.json({ error: "invalid request" }, 400);
      if (!generationAvailable()) return c.json({ error: "AI binding not configured" }, 503);

      try {
        const outcome = await startStreamingChat(actor.userId, input.data, key.data);
        if (outcome.status !== 200) {
          return c.json({ error: outcome.error }, outcome.status);
        }
        return new Response(outcome.stream, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-store",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
          },
        });
      } catch {
        console.error(JSON.stringify({ event: "chat_stream_unavailable" }));
        return c.json({ error: "generation temporarily unavailable" }, 503);
      }
    },
  );

  // Durable tasks accept session cookies or Bearer sk_live_… keys; retries return the same job.
  app.post(
    "/api/ai/tasks",
    bodyLimit({
      maxSize: 65536,
      onError: (c) => c.json({ error: "generation request too large" }, 413),
    }),
    async (c) => {
      const actor = await requireActor(c.req.raw, { allowApiKey: true });
      if (!actor) return c.json({ error: "unauthorized" }, 401);
      if (!actorHasScope(actor, "ai"))
        return c.json({ error: "API key lacks required scope" }, 403);
      const key = idempotencyKeySchema.safeParse(c.req.header("Idempotency-Key"));
      const input = generationRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!key.success || !input.success) return c.json({ error: "invalid request" }, 400);
      if (!generationAvailable()) return c.json({ error: "AI binding not configured" }, 503);
      if (input.data.kind === "search" && !searchAvailable(getEnv()))
        return c.json({ error: "Web search gateway not configured" }, 503);
      c.header("Cache-Control", "no-store");
      let result;
      try {
        result = await submitGeneration(actor.userId, input.data, key.data);
      } catch {
        console.error(JSON.stringify({ event: "generation_submit_unavailable" }));
        return c.json({ error: "generation temporarily unavailable" }, 503);
      }
      if ("conflict" in result)
        return c.json({ error: "idempotency key already used for different input" }, 409);
      if (!result.task)
        return c.json(
          {
            error:
              result.reason === "credits" ? "insufficient credits" : "generation capacity reached",
          },
          result.reason === "credits" ? 402 : 429,
        );
      return c.json(publicTask(result.task), 202);
    },
  );

  app.get("/api/ai/tasks", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, ["ai", "read"]))
      return c.json({ error: "API key lacks required scope" }, 403);
    c.header("Cache-Control", "no-store");
    try {
      return c.json((await getStore().tasks.list(actor.userId)).map(publicTask));
    } catch {
      console.error(JSON.stringify({ event: "generation_read_unavailable" }));
      return c.json({ error: "generation temporarily unavailable" }, 503);
    }
  });

  app.get("/api/ai/tasks/:id", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, ["ai", "read"]))
      return c.json({ error: "API key lacks required scope" }, 403);
    const id = idempotencyKeySchema.safeParse(c.req.param("id"));
    if (!id.success) return c.json({ error: "not found" }, 404);
    c.header("Cache-Control", "no-store");
    try {
      const task = await getStore().tasks.find(id.data, actor.userId);
      return task ? c.json(publicTask(task)) : c.json({ error: "not found" }, 404);
    } catch {
      console.error(JSON.stringify({ event: "generation_read_unavailable" }));
      return c.json({ error: "generation temporarily unavailable" }, 503);
    }
  });

  app.delete("/api/ai/tasks/:id", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "ai")) return c.json({ error: "API key lacks required scope" }, 403);
    const id = idempotencyKeySchema.safeParse(c.req.param("id"));
    if (!id.success) return c.json({ error: "not found" }, 404);
    c.header("Cache-Control", "no-store");
    try {
      const outcome = await getStore().tasks.remove(id.data, actor.userId);
      if (outcome === "missing") return c.json({ error: "not found" }, 404);
      if (outcome === "active")
        return c.json({ error: "Active generation tasks cannot be deleted until settled" }, 409);
      return c.json({ ok: true });
    } catch {
      console.error(JSON.stringify({ event: "generation_delete_unavailable" }));
      return c.json({ error: "generation temporarily unavailable" }, 503);
    }
  });

  // Legacy synchronous calls cannot bypass task reservations or the inference budget.
  for (const path of ["summarize", "translate", "chat", "image", "edit-image"]) {
    app.post(`/api/ai/${path}`, async (c) => {
      const actor = await requireActor(c.req.raw, { allowApiKey: true });
      if (!actor) return c.json({ error: "unauthorized" }, 401);
      if (!actorHasScope(actor, "ai"))
        return c.json({ error: "API key lacks required scope" }, 403);
      return c.json(
        { error: "Use /api/ai/tasks with an Idempotency-Key. Image editing is not supported." },
        410,
      );
    });
  }
}
