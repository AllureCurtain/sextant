import { capabilities } from "@sextant/site-config";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  adminApprovalApproveSchema,
  adminApprovalListQuerySchema,
  adminApprovalRejectSchema,
  adminCreditAdjustResultSchema,
  adminCreditAdjustSchema,
  adminNotificationSendSchema,
  adminOverviewQuerySchema,
  adminOverviewResponseSchema,
  adminSettingUpdateSchema,
  appSettingDefaults,
  appSettingHighRiskKeys,
  appSettingKeySchema,
  appSettingKeys,
  appSettingRecordSchema,
  appSettingSchemas,
  keyCreated,
  keyList,
  keyRequest,
  operatorReports,
  reportExportQuery,
  reportList,
  reportName,
  reportPage,
  reportQuery,
  reports,
  revokeKey,
  visibleAdminKeyScopes,
  visibleReports,
  type Report,
  type ReportQuery,
} from "../../lib/admin-contract";
import {
  approveAndExecute,
  canReadPii,
  executeAdminMutation,
  formatCsv,
  hasAdminScope,
  resolveAdminActor,
  type AdminActor,
} from "../admin-engine";
import { getStore } from "../data";
import { withDataContext } from "../data/context";
import { parseReportCursor, type ReportReadFilter } from "../data/investigations";
import { getEnv } from "../env";
import { generateApiKey, hashApiKey, type ApiApp, type AppContext } from "../http-context";
import { listJobMetadata } from "../jobs";

const pageOffset = z
  .string()
  .regex(/^[0-9]{1,7}$/)
  .default("0")
  .transform(Number);

const sizeLimit = bodyLimit({
  maxSize: 8192,
  onError: (c) => c.json({ error: "request too large" }, 413),
});

function allowedReportsFor(who: AdminActor): Report[] {
  if (who.channel === "session") {
    return operatorReports(who.role, capabilities);
  }
  return visibleReports(capabilities, who.scopes ?? []);
}

function splitCsvParam(value: string | undefined): string[] | undefined {
  if (!value) return undefined;
  const parts = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : undefined;
}

function toReportFilter(query: ReportQuery): ReportReadFilter {
  return {
    q: query.q,
    status: splitCsvParam(query.status),
    kind: splitCsvParam(query.kind),
    currency: query.currency,
    fromMs: query.from,
    toMs: query.to,
    limit: query.limit,
    cursor: query.cursor,
    projection: query.projection ?? "redacted",
  };
}

function isHumanOnlyAdminPath(path: string): boolean {
  if (path === "/api/admin/keys" || path.startsWith("/api/admin/keys/")) return true;
  if (/^\/api\/admin\/approvals\/[^/]+\/(approve|reject)$/.test(path)) return true;
  return false;
}

function requiresSessionOrigin(path: string): boolean {
  return (
    path === "/api/admin/keys" ||
    path.startsWith("/api/admin/keys/") ||
    path.startsWith("/api/admin/approvals/") ||
    path.startsWith("/api/admin/credits/") ||
    path.startsWith("/api/admin/settings/") ||
    path === "/api/admin/notifications" ||
    path === "/api/admin/redemption-codes" ||
    path.startsWith("/api/admin/redemption-codes/") ||
    /^\/api\/admin\/users\/[^/]+\/actions$/.test(path) ||
    path === "/api/admin/payment-alerts/retry" ||
    /^\/api\/admin\/newsletter\/[^/]+\/retry$/.test(path)
  );
}

async function readReport(who: AdminActor, name: Report, query: ReportQuery) {
  const store = getStore().investigations;
  const allowed = allowedReportsFor(who);
  const entry = {
    actorId: who.actorId,
    keyId: who.keyId,
    channel: who.channel,
    requestId: who.requestId,
    operation: name,
  };
  if (!allowed.includes(name)) {
    await store.audit({ ...entry, outcome: "denied" });
    return null;
  }
  if (query.projection === "full" && !canReadPii(who)) {
    await store.audit({ ...entry, outcome: "denied", reason: "pii_projection_denied" });
    return "pii_denied" as const;
  }
  try {
    const result =
      name === "jobs"
        ? await listJobMetadata(query.cursor, query.q)
        : await store.read(name, toReportFilter(query), allowed.includes("ledger"));
    const page = reportPage.parse(result);
    await store.audit({ ...entry, outcome: "ok" });
    return page;
  } catch {
    await store.audit({ ...entry, outcome: "failed" });
    throw new Error("Report unavailable");
  }
}

async function handleMcp(c: AppContext, who: AdminActor) {
  const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");
  const { StreamableHTTPTransport } = await import("@hono/mcp");
  const server = new McpServer({ name: "sextant-admin", version: "1.0.0" });
  const allowed = allowedReportsFor(who);
  for (const name of allowed) {
    server.registerTool(
      `admin_${name}`,
      {
        description: `Read ${reports[name].title}. Amounts use minor units. Timestamps use epoch milliseconds.`,
        inputSchema: reportQuery,
        outputSchema: reportPage,
        annotations: { readOnlyHint: true },
      },
      async (query) => {
        // An SSE response can outlive the HTTP handler and its PostgreSQL pool.
        try {
          const page = await withDataContext(async () => {
            const current = await resolveAdminActor(c);
            if (!current || current.keyId !== who.keyId) return null;
            return readReport(current, name, query);
          });
          if (page && page !== "pii_denied")
            return {
              content: [{ type: "text", text: JSON.stringify(page) }],
              structuredContent: page,
            };
        } catch {
          // The SDK forwards thrown messages to the caller. Keep driver diagnostics private.
        }
        return { isError: true, content: [{ type: "text", text: "Report unavailable" }] };
      },
    );
  }
  const transport = new StreamableHTTPTransport({
    enableJsonResponse: c.req.header("accept") !== "text/event-stream",
  });
  await server.connect(transport);
  const response = await transport.handleRequest(c);
  return response ?? c.body(null, 202);
}

export function registerInvestigations(app: ApiApp) {
  app.use("/api/admin/*", async (c, next) => {
    const path = c.req.path;
    const origin = c.req.header("origin");
    const hasAuth = c.req.header("authorization") !== undefined;

    if (hasAuth && isHumanOnlyAdminPath(path)) {
      return c.json({ error: "Human session required" }, 403);
    }
    if (origin !== undefined && origin !== getEnv().PUBLIC_SITE_URL) {
      return c.json({ error: "Invalid origin" }, 403);
    }
    if (
      !hasAuth &&
      c.req.method !== "GET" &&
      c.req.method !== "HEAD" &&
      requiresSessionOrigin(path) &&
      origin !== getEnv().PUBLIC_SITE_URL
    ) {
      return c.json({ error: "Invalid origin" }, 403);
    }
    await next();
  });

  app.get("/api/admin/overview", async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || !hasAdminScope(who, "overview")) return c.json({ error: "Forbidden" }, 403);
    const parsed = adminOverviewQuerySchema.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: "Invalid overview parameters" }, 400);
    const toMs = Date.now();
    const fromMs = toMs - parsed.data.days * 86_400_000;
    const store = getStore();
    const overview = await store.adminControl.overview({
      days: parsed.data.days,
      fromMs,
      toMs,
      nowMs: toMs,
      includeBilling: capabilities.billing,
      includeCredits: capabilities.credits,
      includeAi: capabilities.ai,
    });
    let failedMailJobs = 0;
    try {
      const jobs = await listJobMetadata();
      failedMailJobs = jobs.rows.filter((row) => row.status === "failed").length;
    } catch {
      failedMailJobs = 0;
    }
    return c.json(
      adminOverviewResponseSchema.parse({
        ...overview,
        attention: { ...overview.attention, failedMailJobs },
      }),
    );
  });

  app.get("/api/admin/reports", async (c) => {
    const who = await resolveAdminActor(c);
    if (!who) return c.json({ error: "Forbidden" }, 403);
    return c.json(reportList.parse({ reports: allowedReportsFor(who) }));
  });

  app.get("/api/admin/reports/:name", async (c) => {
    const who = await resolveAdminActor(c);
    if (!who) return c.json({ error: "Forbidden" }, 403);
    const name = reportName.safeParse(c.req.param("name"));
    if (!name.success) return c.json({ error: "Unavailable" }, 404);
    const query = reportQuery.safeParse(c.req.query());
    if (
      !query.success ||
      (name.data !== "jobs" && !parseReportCursor(name.data, query.data.cursor))
    ) {
      return c.json({ error: "Invalid filter or cursor" }, 400);
    }
    const page = await readReport(who, name.data, query.data);
    if (page === "pii_denied") {
      return c.json(
        { error: "Full projection requires pii:read scope or full admin session" },
        403,
      );
    }
    return page ? c.json(page) : c.json({ error: "Unavailable" }, 404);
  });

  app.get("/api/admin/reports/:name/export", async (c) => {
    const who = await resolveAdminActor(c);
    if (!who) return c.json({ error: "Forbidden" }, 403);
    const name = reportName.safeParse(c.req.param("name"));
    if (!name.success) return c.json({ error: "Unavailable" }, 404);
    const allowed = allowedReportsFor(who);
    if (!allowed.includes(name.data) || !hasAdminScope(who, "export")) {
      await getStore().investigations.audit({
        actorId: who.actorId,
        keyId: who.keyId,
        channel: who.channel,
        operation: `reports.export:${name.data}`,
        outcome: "denied",
        requestId: who.requestId,
      });
      return c.json({ error: "Forbidden" }, 403);
    }
    const query = reportExportQuery.safeParse(c.req.query());
    if (
      !query.success ||
      (name.data !== "jobs" && !parseReportCursor(name.data, query.data.cursor))
    ) {
      return c.json({ error: "Invalid export parameters" }, 400);
    }
    if (query.data.projection === "full" && !canReadPii(who)) {
      await getStore().investigations.audit({
        actorId: who.actorId,
        keyId: who.keyId,
        channel: who.channel,
        operation: `reports.export:${name.data}`,
        outcome: "denied",
        requestId: who.requestId,
        reason: "pii_projection_denied",
      });
      return c.json(
        { error: "Full projection requires pii:read scope or full admin session" },
        403,
      );
    }
    const store = getStore().investigations;
    const rows =
      name.data === "jobs"
        ? ((await listJobMetadata(query.data.cursor, query.data.q)).rows as Record<
            string,
            string | number | null
          >[])
        : await store.exportRead(
            name.data,
            { ...toReportFilter(query.data), limit: 5000 },
            allowed.includes("ledger"),
          );
    await store.audit({
      actorId: who.actorId,
      keyId: who.keyId,
      channel: who.channel,
      operation: `reports.export:${name.data}`,
      outcome: "ok",
      requestId: who.requestId,
      targetType: "report",
      targetId: name.data,
    });
    if (query.data.format === "json") {
      return c.json({ rows }, 200, {
        "Content-Disposition": `attachment; filename="${name.data}.json"`,
      });
    }
    return c.body(formatCsv(rows), 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name.data}.csv"`,
    });
  });

  app.post("/api/admin/credits/adjust", sizeLimit, async (c) => {
    const who = await resolveAdminActor(c);
    if (!who) return c.json({ error: "Forbidden" }, 403);
    const parsed = adminCreditAdjustSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Invalid credit adjustment request" }, 400);
    const input = parsed.data;
    const store = getStore();
    return executeAdminMutation(c, who, {
      operation: "credits.adjust",
      capability: "credits",
      requiredScope: "credits:adjust",
      targetType: "user",
      targetId: input.userId,
      reason: input.reason,
      payload: {
        userId: input.userId,
        delta: input.delta,
        reason: input.reason,
        expiresInDays: input.expiresInDays ?? null,
        allowDebt: input.allowDebt,
      },
      dryRun: input.dryRun,
      preview: async () => {
        const user = await store.users.find(input.userId);
        const entitlement = user ? await store.credits.ensure(input.userId) : null;
        return {
          userFound: Boolean(user),
          userId: input.userId,
          delta: input.delta,
          currentCredits: entitlement?.credits ?? null,
          currentDebt: entitlement?.creditDebt ?? null,
          allowDebt: input.allowDebt,
          expiresInDays: input.expiresInDays ?? null,
        };
      },
      execute: async ({ idempotencyKey, approvalId }) => {
        const expiresAt =
          input.expiresInDays != null ? Date.now() + input.expiresInDays * 86_400_000 : null;
        const sourceKey = approvalId
          ? `approval:${approvalId}`
          : idempotencyKey
            ? `admin_adjust:${who.actorId}:${idempotencyKey}`
            : `admin_adjust:${crypto.randomUUID()}`;
        const result = await store.adminControl.adjustCredits({
          targetUserId: input.userId,
          delta: input.delta,
          sourceKey,
          expiresAt,
          allowDebt: input.allowDebt,
          now: Date.now(),
          audit: {
            actorId: who.actorId,
            keyId: who.keyId,
            channel: who.channel,
            operation: "credits.adjust",
            outcome: "ok",
            requestId: who.requestId,
            targetType: "user",
            targetId: input.userId,
            reason: input.reason,
            idempotencyKey,
            approvalId,
          },
        });
        if (!result.ok) {
          if (result.reason === "user_not_found") {
            return { status: 404, body: { error: "User not found" } };
          }
          return {
            status: 409,
            body: { error: "Insufficient credits (enable allowDebt to permit negative balance)" },
          };
        }
        return {
          status: 200,
          body: adminCreditAdjustResultSchema.parse({
            ok: true,
            userId: input.userId,
            delta: input.delta,
            ledgerId: result.ledgerId,
            balanceAfter: result.balanceAfter,
            debtAfter: result.debtAfter,
            expiresAt,
          }),
          skipAudit: true,
        };
      },
    });
  });

  app.post("/api/admin/notifications", sizeLimit, async (c) => {
    const who = await resolveAdminActor(c);
    if (!who) return c.json({ error: "Forbidden" }, 403);
    const parsed = adminNotificationSendSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Invalid notification payload" }, 400);
    const input = parsed.data;
    const store = getStore();
    return executeAdminMutation(c, who, {
      operation: "notifications.send",
      requiredScope: "notifications:write",
      targetType: "user",
      targetId: input.userId,
      reason: input.reason,
      payload: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        reason: input.reason,
      },
      dryRun: input.dryRun,
      preview: async () => {
        const user = await store.users.find(input.userId);
        return {
          userFound: Boolean(user),
          userId: input.userId,
          type: input.type,
          title: input.title,
        };
      },
      execute: async () => {
        const user = await store.users.find(input.userId);
        if (!user) return { status: 404, body: { error: "User not found" } };
        const id = crypto.randomUUID();
        await store.notifications.create({
          id,
          userId: input.userId,
          type: input.type,
          title: input.title,
          body: input.body ?? null,
        });
        return {
          status: 201,
          body: { ok: true, id, userId: input.userId, type: input.type, title: input.title },
          afterJson: JSON.stringify({ id, type: input.type, title: input.title }),
        };
      },
    });
  });

  app.get("/api/admin/settings", async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || !hasAdminScope(who, "settings:read")) return c.json({ error: "Forbidden" }, 403);
    const stored = await getStore().adminControl.settings.list();
    const byKey = new Map(stored.map((item) => [item.key, item]));
    const settings = appSettingKeys.map((key) => {
      const existing = byKey.get(key);
      if (existing) return appSettingRecordSchema.parse(existing);
      return appSettingRecordSchema.parse({
        key,
        value: appSettingDefaults[key].value,
        version: 0,
        description: appSettingDefaults[key].description,
        updatedBy: null,
        updatedAt: null,
        riskTier: appSettingHighRiskKeys.has(key) ? "L3" : "L2",
      });
    });
    return c.json({ settings });
  });

  app.put("/api/admin/settings/:key", sizeLimit, async (c) => {
    const who = await resolveAdminActor(c);
    if (!who) return c.json({ error: "Forbidden" }, 403);
    const keyParsed = appSettingKeySchema.safeParse(c.req.param("key"));
    if (!keyParsed.success) return c.json({ error: "Unknown setting key" }, 404);
    const bodyParsed = adminSettingUpdateSchema.safeParse(await c.req.json().catch(() => null));
    if (!bodyParsed.success) return c.json({ error: "Invalid setting update request" }, 400);
    const key = keyParsed.data;
    const valueParsed = appSettingSchemas[key].safeParse(bodyParsed.data.value);
    if (!valueParsed.success) return c.json({ error: "Invalid setting value" }, 400);

    const store = getStore();
    return executeAdminMutation(c, who, {
      operation: "settings.update",
      requiredScope: "settings:write",
      riskContext: { key },
      targetType: "setting",
      targetId: key,
      reason: bodyParsed.data.reason,
      payload: {
        key,
        value: valueParsed.data,
        expectedVersion: bodyParsed.data.expectedVersion,
      },
      dryRun: bodyParsed.data.dryRun,
      preview: async () => {
        const current = await store.adminControl.settings.get(key);
        return {
          key,
          currentVersion: current?.version ?? 0,
          currentValue: current?.value ?? appSettingDefaults[key].value,
          nextValue: valueParsed.data,
        };
      },
      execute: async ({ idempotencyKey, approvalId }) => {
        const upserted = await store.adminControl.settings.upsert({
          key,
          valueJson: JSON.stringify(valueParsed.data),
          description: appSettingDefaults[key].description,
          expectedVersion: bodyParsed.data.expectedVersion,
          updatedBy: who.actorId,
          now: Date.now(),
          audit: {
            actorId: who.actorId,
            keyId: who.keyId,
            channel: who.channel,
            operation: "settings.update",
            outcome: "ok",
            requestId: who.requestId,
            targetType: "setting",
            targetId: key,
            reason: bodyParsed.data.reason,
            idempotencyKey,
            approvalId,
          },
        });
        if (!upserted.ok) {
          return { status: 409, body: { error: "Setting version conflict" } };
        }
        return {
          status: 200,
          body: { ok: true, setting: appSettingRecordSchema.parse(upserted.record) },
          skipAudit: true,
        };
      },
    });
  });

  app.get("/api/admin/approvals", async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || !hasAdminScope(who, "approvals:read")) return c.json({ error: "Forbidden" }, 403);
    const parsed = adminApprovalListQuerySchema.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: "Invalid approval query" }, 400);
    const offset = pageOffset.safeParse(parsed.data.cursor);
    if (!offset.success) return c.json({ error: "Invalid cursor" }, 400);
    const page = await getStore().adminControl.approvals.list({
      status: parsed.data.status,
      requesterId: who.channel === "session" ? undefined : who.actorId,
      limit: parsed.data.limit,
      offset: offset.data,
    });
    return c.json(page);
  });

  app.get("/api/admin/approvals/:id", async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || !hasAdminScope(who, "approvals:read")) return c.json({ error: "Forbidden" }, 403);
    const approval = await getStore().adminControl.approvals.find(c.req.param("id"));
    if (!approval || (who.channel !== "session" && approval.requesterId !== who.actorId)) {
      return c.json({ error: "Approval not found" }, 404);
    }
    return c.json({ approval });
  });

  app.post("/api/admin/approvals/:id/approve", sizeLimit, async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || who.channel !== "session" || !who.isFullAdmin) {
      return c.json({ error: "Human session required" }, 403);
    }
    const raw = await c.req.json().catch(() => ({}));
    const parsed = adminApprovalApproveSchema.safeParse(raw ?? {});
    if (!parsed.success) return c.json({ error: "Invalid approval note" }, 400);
    return approveAndExecute(c, who, c.req.param("id"), parsed.data.note);
  });

  app.post("/api/admin/approvals/:id/reject", sizeLimit, async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || who.channel !== "session" || !who.isFullAdmin || !who.sessionId) {
      return c.json({ error: "Human session required" }, 403);
    }
    if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
      return c.json({ error: "Invalid origin" }, 403);
    }
    const parsed = adminApprovalRejectSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Provide a rejection note" }, 400);
    const approvalId = c.req.param("id");
    const reviewed = await getStore().adminControl.approvals.review({
      id: approvalId,
      decision: "rejected",
      reviewerId: who.actorId,
      reviewerSessionId: who.sessionId,
      note: parsed.data.note,
      now: Date.now(),
      audit: {
        actorId: who.actorId,
        keyId: null,
        channel: "session",
        operation: "approvals.reject",
        outcome: "ok",
        requestId: who.requestId,
        targetType: "approval",
        targetId: approvalId,
        reason: parsed.data.note,
        approvalId,
      },
    });
    if (!reviewed) {
      return c.json(
        { error: "Approval is unavailable, expired, already reviewed, or cannot be self-rejected" },
        409,
      );
    }
    return c.json({ ok: true, approval: reviewed });
  });

  app.post("/api/admin/mcp", sizeLimit, async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || who.channel !== "mcp") return c.json({ error: "Admin key required" }, 401);
    return handleMcp(c, who);
  });

  app.get("/api/admin/keys", async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || who.channel !== "session" || !who.isFullAdmin) {
      return c.json({ error: "Forbidden" }, 403);
    }
    const offset = pageOffset.safeParse(c.req.query("cursor"));
    if (!offset.success) return c.json({ error: "Invalid cursor" }, 400);
    return c.json(
      keyList.parse(await getStore().investigations.listKeys(who.actorId, offset.data)),
    );
  });

  app.post("/api/admin/keys", sizeLimit, async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || who.channel !== "session" || !who.isFullAdmin) {
      return c.json({ error: "Forbidden" }, 403);
    }
    const input = keyRequest.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Enter a name, duration and read scopes" }, 400);
    const { name, days, scopes } = input.data;
    const uniqueScopes = [...new Set(scopes)];
    const allowed = visibleAdminKeyScopes(capabilities, uniqueScopes);
    if (allowed.length !== uniqueScopes.length) return c.json({ error: "Invalid scopes" }, 400);
    const id = crypto.randomUUID();
    const secret = generateApiKey("sk_admin_");
    await getStore().investigations.createKey(
      {
        id,
        name,
        hash: await hashApiKey(secret),
        scopes: allowed,
        expiresAt: Date.now() + days * 86400000,
      },
      {
        actorId: who.actorId,
        keyId: id,
        channel: "session",
        operation: "key.create",
        outcome: "ok",
        requestId: who.requestId,
        targetType: "admin_key",
        targetId: id,
      },
    );
    return c.json(keyCreated.parse({ id, secret }), 201);
  });

  app.post("/api/admin/keys/revoke", sizeLimit, async (c) => {
    const who = await resolveAdminActor(c);
    if (!who || who.channel !== "session" || !who.isFullAdmin) {
      return c.json({ error: "Forbidden" }, 403);
    }
    const input = revokeKey.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid key identifier" }, 400);
    const id = input.data.id;
    await getStore().investigations.revokeKey(id, {
      actorId: who.actorId,
      keyId: id,
      channel: "session",
      operation: "key.revoke",
      outcome: "ok",
      requestId: who.requestId,
      targetType: "admin_key",
      targetId: id,
    });
    return c.json({ ok: true });
  });
}
