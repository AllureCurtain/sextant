import { bodyLimit } from "hono/body-limit";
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
import { cleanupFiles } from "../files";
import type { ApiApp } from "../http-context";
import { isAdmin, requireUser } from "../http-context";
import { retryJob } from "../jobs";
import { requestNewsletter, retryNewsletter } from "../newsletter";
import { retryPaymentAlert } from "../payment-alerts";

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
    const session = await requireUser(c.req.raw);
    if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
    const input = adminUsersQuerySchema.safeParse(c.req.query());
    if (!input.success) return c.json({ error: "Invalid search or pagination" }, 400);
    return c.json(await getStore().admin.list(input.data));
  });

  app.get("/api/admin/users/:id", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
    const user = await getStore().admin.detail(c.req.param("id"));
    return user ? c.json({ user }) : c.json({ error: "Account not found" }, 404);
  });

  app.post(
    "/api/admin/users/:id/actions",
    bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      const session = await requireUser(c.req.raw);
      if (!session || !isAdmin(session)) return c.json({ error: "forbidden" }, 403);
      if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
        return c.json({ error: "invalid origin" }, 403);
      const input = adminUserActionSchema.safeParse(await c.req.json().catch(() => null));
      if (!input.success)
        return c.json({ error: "Confirm a valid action, reason and expiry" }, 400);
      const changed = await getStore().admin.act(
        session.user.id,
        session.session.id,
        c.req.param("id"),
        input.data,
      );
      if (!changed)
        return c.json(
          {
            error:
              "Account unavailable or protected. Refresh the list; you cannot modify your own account.",
          },
          409,
        );
      return c.json({ ok: true });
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
    const session = await requireUser(c.req.raw);
    if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
    if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
      return c.json({ error: "invalid origin" }, 403);
    const input = newsletterRetrySchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success || !idempotencyKeySchema.safeParse(c.req.param("id")).success)
      return c.json({ error: "Confirm retry with RETRY" }, 400);
    try {
      return (await retryNewsletter(c.req.param("id")))
        ? c.json({ ok: true, status: "pending" }, 202)
        : c.json(
            {
              error: "Sync is active, unavailable or belongs to a different provider configuration",
            },
            409,
          );
    } catch {
      return c.json({ error: "Newsletter synchronization unavailable" }, 503);
    }
  });

  app.post("/api/admin/storage/cleanup", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);
    if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
    const body = fileCleanupRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "invalid request" }, 400);
    try {
      return c.json(await cleanupFiles(getStore().files, getEnv().BUCKET, body.data.cursor));
    } catch {
      return c.json({ error: "maintenance temporarily unavailable" }, 503);
    }
  });

  app.post("/api/admin/jobs/:id/retry", async (c) => {
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);
    if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
    const id = idempotencyKeySchema.safeParse(c.req.param("id"));
    if (
      !id.success ||
      !retryJobRequestSchema.safeParse(await c.req.json().catch(() => null)).success
    )
      return c.json({ error: "invalid request" }, 400);
    try {
      const status = await retryJob(id.data);
      if (status === "missing") return c.json({ error: "not found" }, 404);
      if (status !== "queued") return c.json({ error: "job is active or expired" }, 409);
      return c.json({ status });
    } catch {
      return c.json({ error: "retry temporarily unavailable" }, 503);
    }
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
      const session = await requireUser(c.req.raw);
      if (!isAdmin(session)) return c.json({ error: "forbidden" }, 403);
      if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL)
        return c.json({ error: "invalid origin" }, 403);
      const input = paymentAlertRetrySchema.safeParse(await c.req.json().catch(() => null));
      if (!input.success)
        return c.json({ error: "Acknowledge possible duplicate delivery before retrying" }, 400);
      try {
        if (!(await retryPaymentAlert(input.data.id)))
          return c.json(
            {
              error:
                "Alert is unavailable, still processing or targets another provider configuration",
            },
            409,
          );
      } catch {
        return c.json(
          { error: "Configure the original payment alert destination before retrying" },
          409,
        );
      }
      return c.json({ ok: true });
    },
  );
}
