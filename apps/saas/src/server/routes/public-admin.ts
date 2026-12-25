import { bodyLimit } from "hono/body-limit";
import {
  canReadPii,
  executeAdminMutation,
  hasAdminScope,
  resolveAdminActor,
} from "../admin-engine";
import {
  buildAlertRetrySpec,
  buildJobRetrySpec,
  buildNewsletterRetrySpec,
  buildStorageCleanupSpec,
  buildUserActionSpec,
  extractDryRun,
} from "../admin-handlers";
import {
  adminUserActionSchema,
  adminUsersQuerySchema,
  fileCleanupRequestSchema,
  idempotencyKeySchema,
  newsletterRequestSchema,
  newsletterRetrySchema,
  paymentAlertPublicSchema,
  paymentAlertRetrySchema,
  retryJobRequestSchema,
  waitlistRequestSchema,
} from "../api";
import { getStore } from "../data";
import { getEnv } from "../env";
import type { ApiApp } from "../http-context";
import { isAdmin, requireUser } from "../http-context";
import { requestNewsletter } from "../newsletter";

export function registerPublicAdminRoutes(app: ApiApp) {
  // Public opt-in endpoints accept no cookies and expose no account data. CORS is
  // intentionally scoped to these two routes so the independent content app works.
  for (const path of ["/api/newsletter/subscribe", "/api/newsletter/unsubscribe"]) {
    app.post(
      path,
      bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
      async (c) => {
        const input = newsletterRequestSchema.safeParse(await c.req.json().catch(() => null));
        if (!input.success) return c.json({ error: "Enter a valid email address" }, 400);
        try {
          const result = await requestNewsletter(input.data.email, path.endsWith("/subscribe"));
          return c.json(result, result.status === "pending" ? 202 : 200);
        } catch {
          return c.json(
            { error: "Newsletter subscription is unavailable. Please try again later." },
            503,
          );
        }
      },
    );
  }

  app.post("/api/waitlist", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = waitlistRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "invalid email" }, 400);
    }
    const { email } = parsed.data;
    const source = parsed.data.source ?? null;

    const created = await getStore().waitlist.join(email, source);
    return c.json({ ok: true }, created ? 201 : 200);
  });

  // Admin account administration and outbox recovery endpoints.
  app.get("/api/admin/users", async (c) => {
    const actor = await resolveAdminActor(c);
    if (!actor || !hasAdminScope(actor, "users:read")) return c.json({ error: "forbidden" }, 403);
    const input = adminUsersQuerySchema.safeParse(c.req.query());
    if (!input.success) return c.json({ error: "Invalid search or pagination" }, 400);
    const page = await getStore().admin.list(input.data);
    if (!canReadPii(actor)) {
      return c.json({
        ...page,
        users: page.users.map((u) => ({ ...u, email: "[redacted]", name: "[redacted]" })),
      });
    }
    return c.json(page);
  });

  app.get("/api/admin/users/:id", async (c) => {
    const actor = await resolveAdminActor(c);
    if (!actor || !hasAdminScope(actor, "users:read")) return c.json({ error: "forbidden" }, 403);
    const user = await getStore().admin.detail(c.req.param("id"));
    if (!user) return c.json({ error: "Account not found" }, 404);
    if (!canReadPii(actor)) {
      return c.json({ user: { ...user, email: "[redacted]", name: "[redacted]" } });
    }
    return c.json({ user });
  });

  app.post(
    "/api/admin/users/:id/actions",
    bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      const actor = await resolveAdminActor(c);
      if (!actor) return c.json({ error: "forbidden" }, 403);
      if (actor.channel === "session" && c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
        return c.json({ error: "invalid origin" }, 403);
      }

      const rawBody = await c.req.json().catch(() => null);
      const { dryRun, rest } = extractDryRun(rawBody);
      const input = adminUserActionSchema.safeParse(rest);
      if (!input.success) {
        return c.json({ error: "Confirm a valid action, reason and expiry" }, 400);
      }

      const targetId = c.req.param("id");
      if (input.data.action === "set-role") {
        if (actor.channel !== "session" || !actor.isFullAdmin || !actor.sessionId) {
          return c.json({ error: "Human session required" }, 403);
        }
        const changed = await getStore().admin.act(
          actor.actorId,
          actor.sessionId,
          targetId,
          input.data,
        );
        if (!changed) {
          return c.json(
            {
              error:
                "Account unavailable or protected. Refresh the list; you cannot modify your own account.",
            },
            409,
          );
        }
        await getStore()
          .investigations.audit({
            actorId: actor.actorId,
            keyId: null,
            channel: "session",
            operation: "users.set-role",
            outcome: "ok",
            requestId: actor.requestId,
            targetType: "user",
            targetId,
            afterJson: JSON.stringify({ role: input.data.role }),
          })
          .catch(() => {});
        return c.json({ ok: true });
      }

      return executeAdminMutation(
        c,
        actor,
        buildUserActionSpec({ actor, targetId, action: input.data, dryRun }),
      );
    },
  );

  app.get("/api/admin/newsletter", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
    return c.json({
      entries: (await getStore().newsletter.failures()).map((row) => ({
        id: row.id,
        email: row.email,
        provider: row.syncProvider,
        status: row.syncStatus,
        attempts: row.syncAttempts,
        subscribed: row.unsubscribedAt === null,
      })),
    });
  });

  app.post("/api/admin/newsletter/:id/retry", async (c) => {
    const actor = await resolveAdminActor(c);
    if (!actor) return c.json({ error: "forbidden" }, 403);
    if (actor.channel === "session" && c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
      return c.json({ error: "invalid origin" }, 403);
    }
    const rawBody = await c.req.json().catch(() => null);
    const { dryRun, rest } = extractDryRun(rawBody);
    const input = newsletterRetrySchema.safeParse(rest);
    const id = idempotencyKeySchema.safeParse(c.req.param("id"));
    if (!input.success || !id.success) {
      return c.json({ error: "Confirm retry with RETRY" }, 400);
    }
    return executeAdminMutation(
      c,
      actor,
      buildNewsletterRetrySpec({ id: id.data, confirmation: input.data.confirmation, dryRun }),
    );
  });

  app.post("/api/admin/storage/cleanup", async (c) => {
    const actor = await resolveAdminActor(c);
    if (!actor) return c.json({ error: "forbidden" }, 403);
    if (actor.channel === "session" && c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
      return c.json({ error: "invalid origin" }, 403);
    }
    const rawBody = await c.req.json().catch(() => null);
    const { dryRun, rest } = extractDryRun(rawBody);
    const body = fileCleanupRequestSchema.safeParse(rest);
    if (!body.success) return c.json({ error: "invalid request" }, 400);
    return executeAdminMutation(
      c,
      actor,
      buildStorageCleanupSpec({ cursor: body.data.cursor, dryRun }),
    );
  });

  app.post("/api/admin/jobs/:id/retry", async (c) => {
    const actor = await resolveAdminActor(c);
    if (!actor) return c.json({ error: "forbidden" }, 403);
    if (actor.channel === "session" && c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
      return c.json({ error: "invalid origin" }, 403);
    }
    const id = idempotencyKeySchema.safeParse(c.req.param("id"));
    const rawBody = await c.req.json().catch(() => null);
    const { dryRun, rest } = extractDryRun(rawBody);
    if (!id.success || !retryJobRequestSchema.safeParse(rest).success) {
      return c.json({ error: "invalid request" }, 400);
    }
    return executeAdminMutation(c, actor, buildJobRetrySpec({ id: id.data, dryRun }));
  });

  app.get("/api/admin/payment-alerts", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
    return c.json({
      entries: (await getStore().paymentAlerts.failures()).map((row) =>
        paymentAlertPublicSchema.parse(row),
      ),
    });
  });

  app.post(
    "/api/admin/payment-alerts/retry",
    bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      const actor = await resolveAdminActor(c);
      if (!actor) return c.json({ error: "forbidden" }, 403);
      if (actor.channel === "session" && c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
        return c.json({ error: "invalid origin" }, 403);
      }
      const rawBody = await c.req.json().catch(() => null);
      const { dryRun, rest } = extractDryRun(rawBody);
      const input = paymentAlertRetrySchema.safeParse(rest);
      if (!input.success) {
        return c.json({ error: "Acknowledge possible duplicate delivery before retrying" }, 400);
      }
      return executeAdminMutation(
        c,
        actor,
        buildAlertRetrySpec({
          id: input.data.id,
          acknowledgeDuplicateRisk: input.data.acknowledgeDuplicateRisk,
          dryRun,
        }),
      );
    },
  );
}
