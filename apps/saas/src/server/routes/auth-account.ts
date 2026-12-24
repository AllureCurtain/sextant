import { CONSENT_AGE_MS } from "@sextant/analytics";
import { bodyLimit } from "hono/body-limit";
import { AccountDeletionError, deleteAccount } from "../account-deletion";
import { growthConfig } from "../analytics/growth";
import { createHandoff, redeemHandoff } from "../analytics/handoff";
import {
  analyticsHandoffSchema,
  analyticsPreferenceSchema,
  avatarRequestSchema,
  deleteAccountRequestSchema,
} from "../api";
import { getAuth } from "../auth";
import { handleAuthRequest } from "../auth-diagnostics";
import { authMethods } from "../auth-methods";
import { currentAvatar } from "../avatar";
import { getStore } from "../data";
import { getEnv, getRevision } from "../env";
import { ownedImage } from "../generation-image-input";
import type { ApiApp } from "../http-context";
import { adminProfile } from "../../lib/admin-contract";
import { actorHasScope, limitOrReply, requireActor, requireUser } from "../http-context";

export function registerAuthAccountRoutes(app: ApiApp) {
  // Better Auth owns every method under /api/auth/*. We mount it with `on` so
  // GET (session fetch, OAuth callbacks) and POST (sign-up, sign-in, sign-out)
  // all reach the same handler.
  app.on(["GET", "POST"], "/api/auth/*", (c) => {
    if (c.req.path.startsWith("/api/auth/admin/"))
      return c.json({ error: "Use the application administration policy" }, 403);
    const env = getEnv();
    return handleAuthRequest(
      c.req.raw,
      {
        requestId: c.res.headers.get("X-Request-Id")!,
        environment: env.APP_ENV ?? "development",
        revision: getRevision(),
      },
      {
        google: authMethods(env).googleOAuth,
        github: authMethods(env).githubOAuth,
      },
      (diagnostics) => getAuth(diagnostics).handler(c.req.raw),
    );
  });

  // Explicit account lifecycle; generic auth deletion remains disabled.
  app.post(
    "/api/account/delete",
    bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      c.header("Cache-Control", "no-store");
      if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
        return c.json({ error: "invalid origin" }, 403);
      const input = deleteAccountRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!input.success) return c.json({ error: "Confirm deletion with DELETE" }, 400);
      const auth = getAuth();
      const session = await auth.api.getSession({ headers: c.req.raw.headers });
      if (!session) return c.json({ error: "unauthorized" }, 401);
      if (input.data.password) {
        try {
          await auth.api.verifyPassword({
            headers: c.req.raw.headers,
            body: { password: input.data.password },
          });
        } catch {
          return c.json({ error: "Current password could not be verified" }, 400);
        }
      } else if (Date.now() - new Date(session.session.createdAt).getTime() >= 300_000) {
        return c.json(
          { error: "Enter your current password or sign in again before deleting" },
          403,
        );
      }
      try {
        await deleteAccount(session.user.id);
        return c.json({ deleted: true });
      } catch (error) {
        if (error instanceof AccountDeletionError)
          return c.json({ error: error.message }, error.status);
        return c.json({ error: "Account cleanup could not finish. Please retry deletion." }, 503);
      }
    },
  );

  // Preferences are separate from auth and never make an account usable.
  app.get("/api/analytics/preferences", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ userId: null, granted: false, campaign: null });
    const preference = await getStore().analytics.preference(session.user.id);
    return c.json({
      userId: session.user.id,
      granted: Boolean(preference?.granted && Date.now() - preference.updatedAt <= CONSENT_AGE_MS),
      campaign: preference?.campaign ?? null,
    });
  });

  app.post("/api/analytics/preferences", bodyLimit({ maxSize: 2048 }), async (c) => {
    if (c.req.header("origin") !== new URL(getEnv().PUBLIC_SITE_URL).origin)
      return c.json({ error: "invalid origin" }, 403);
    const parsed = analyticsPreferenceSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "invalid preference" }, 400);
    const session = await requireUser(c.req.raw);
    if (session)
      await getStore().analytics.setPreference(
        session.user.id,
        parsed.data.granted,
        parsed.data.campaign ?? null,
      );
    return c.json({ saved: true, userId: session?.user.id ?? null });
  });

  app.post("/api/analytics/handoff", bodyLimit({ maxSize: 2048 }), async (c) => {
    const limited = await limitOrReply(
      c,
      `growth-handoff:${c.req.header("CF-Connecting-IP") ?? "local"}`,
      30,
    );
    if (limited) return limited;
    try {
      const env = getEnv();
      if (!growthConfig(env) || !env.POSTHOG_CONTENT_ORIGIN)
        return c.json({ error: "unavailable" }, 404);
      const parsed = analyticsHandoffSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return c.json({ error: "invalid handoff" }, 400);
      const audience = new URL(env.PUBLIC_SITE_URL).origin;
      const origin = c.req.header("origin");
      if (parsed.data.action === "create") {
        if (origin !== env.POSTHOG_CONTENT_ORIGIN) return c.json({ error: "invalid origin" }, 403);
        return c.json({
          token: await createHandoff(
            env.BETTER_AUTH_SECRET,
            audience,
            parsed.data.anonymousId,
            parsed.data.campaign,
          ),
        });
      }
      if (origin !== audience) return c.json({ error: "invalid origin" }, 403);
      return c.json(await redeemHandoff(env.BETTER_AUTH_SECRET, audience, parsed.data.token));
    } catch {
      return c.json({ error: "invalid or expired handoff" }, 400);
    }
  });

  app.get("/api/session", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);
    return c.json({ user: session.user, isAdmin: adminProfile(session.user.role) !== null });
  });

  // Private profile images never expose a public R2 URL or fetch a remote image.
  app.get("/api/account/avatar", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);
    return c.json(await currentAvatar(getStore(), session.user.id));
  });

  app.post(
    "/api/account/avatar",
    bodyLimit({ maxSize: 1024, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
        return c.json({ error: "invalid origin" }, 403);
      const session = await requireUser(c.req.raw);
      if (!session) return c.json({ error: "unauthorized" }, 401);
      const input = avatarRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!input.success) return c.json({ error: "invalid avatar selection" }, 400);
      const store = getStore();
      if (input.data.fileId) {
        try {
          await ownedImage(store.files, getEnv().BUCKET, session.user.id, input.data.fileId);
        } catch {
          return c.json(
            { error: "Choose an available owned PNG, JPEG or WebP image up to 4 MiB" },
            400,
          );
        }
      }
      if (!(await store.users.setAvatar(session.user.id, input.data.fileId)))
        return c.json({ error: "Avatar selection changed; refresh and retry" }, 409);
      return c.json(await currentAvatar(store, session.user.id));
    },
  );

  app.get("/api/account/avatar/image", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);
    const store = getStore();
    const avatar = await currentAvatar(store, session.user.id);
    if (!avatar.fileId || avatar.fileId !== c.req.query("fileId"))
      return c.json({ error: "not found" }, 404);
    try {
      const image = await ownedImage(store.files, getEnv().BUCKET, session.user.id, avatar.fileId);
      return new Response(image.bytes, {
        headers: {
          "Content-Type": image.contentType,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; sandbox",
          Vary: "Cookie",
        },
      });
    } catch {
      return c.json({ error: "image unavailable" }, 404);
    }
  });

  // In-app notifications (accepts session cookie or Bearer sk_live_… key with "read" scope).
  app.get("/api/notifications", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "read"))
      return c.json({ error: "API key lacks required scope" }, 403);

    const rows = await getStore().notifications.list(actor.userId);

    const notifications = rows.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      readAt: n.readAt instanceof Date ? n.readAt.getTime() : n.readAt ? Number(n.readAt) : null,
      createdAt: n.createdAt instanceof Date ? n.createdAt.getTime() : Number(n.createdAt),
    }));

    return c.json({
      notifications,
      unreadCount: notifications.filter((n) => n.readAt === null).length,
    });
  });

  app.post("/api/notifications/:id/read", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "read"))
      return c.json({ error: "API key lacks required scope" }, 403);

    const row = await getStore().notifications.findOwned(c.req.param("id"), actor.userId);
    if (!row) return c.json({ error: "not found" }, 404);
    if (row.readAt) return c.json({ ok: true }); // already read — idempotent

    await getStore().notifications.read(row.id, actor.userId);
    return c.json({ ok: true });
  });

  app.post("/api/notifications/read-all", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, "read"))
      return c.json({ error: "API key lacks required scope" }, 403);

    await getStore().notifications.readAll(actor.userId);
    return c.json({ ok: true });
  });
}
