import { capabilities } from "@sextant/site-config";
import { z } from "zod";
import {
  adminApprovalListQuerySchema,
  adminCreditAdjustResultSchema,
  adminCreditAdjustSchema,
  adminNotificationSendSchema,
  adminOverviewQuerySchema,
  adminOverviewResponseSchema,
  appSettingDefaults,
  appSettingHighRiskKeys,
  appSettingKeySchema,
  appSettingKeys,
  appSettingRecordSchema,
  appSettingSchemas,
  reportPage,
  reportQuery,
  reports,
  visibleAdminKeyScopes,
} from "../lib/admin-contract";
import { listVisibleOperations } from "../lib/admin-operations";
import {
  canReadPii,
  hasAdminScope,
  resolveAdminActor,
  runAdminMutation,
  type AdminActor,
  type AdminMutationOutcome,
} from "./admin-engine";
import {
  adminCreateRedemptionCodeSchema,
  adminRedemptionCodeSchema,
  adminUserActionSchema,
  adminUsersQuerySchema,
  idempotencyKeySchema,
  paymentAlertIdSchema,
} from "./api";
import { getStore } from "./data";
import { withDataContext } from "./data/context";
import { getEnv } from "./env";
import { cleanupFiles } from "./files";
import { hashApiKey, type AppContext } from "./http-context";
import { listJobMetadata, retryJob } from "./jobs";
import { retryNewsletter } from "./newsletter";
import { toOpenApiSchema } from "./openapi";
import { retryPaymentAlert } from "./payment-alerts";
import { generateRedemptionCode, normalizeRedemptionCode } from "./redemption-code";
import { allowedReportsFor, readReport } from "./routes/investigations";

const pageOffset = z
  .string()
  .regex(/^[0-9]{1,7}$/)
  .default("0")
  .transform(Number);

const adminRedemptionCreateMcpInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(64),
  credits: z.number().int().min(1).max(1_000_000),
  maxTotalClaims: z.number().int().min(1).max(100_000),
  maxPerUser: z.number().int().min(1).max(100),
  lotTtlDays: z.number().int().min(1).max(3650).nullable().optional(),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
  reason: z.string().trim().min(1).max(240).optional(),
  dryRun: z.boolean().optional().default(false),
  idempotencyKey: z.string().optional(),
});

const adminRedemptionRevokeMcpInputSchema = z.strictObject({
  id: z.uuid(),
  reason: z.string().trim().min(1).max(240).optional(),
  dryRun: z.boolean().optional().default(false),
  idempotencyKey: z.string().optional(),
});

const adminSettingSetMcpInputSchema = z.strictObject({
  key: appSettingKeySchema,
  value: z.unknown(),
  expectedVersion: z.number().int().min(0).optional(),
  reason: z.string().trim().min(1).max(240),
  dryRun: z.boolean().optional().default(false),
  idempotencyKey: z.string().optional(),
});

const adminUserBanMcpInputSchema = z.strictObject({
  userId: z.string().trim().min(1).max(128),
  reason: z.string().trim().min(1).max(240),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
  dryRun: z.boolean().optional().default(false),
  idempotencyKey: z.string().optional(),
});

const adminUserTargetMcpInputSchema = z.strictObject({
  userId: z.string().trim().min(1).max(128),
  reason: z.string().trim().min(1).max(240).optional(),
  dryRun: z.boolean().optional().default(false),
  idempotencyKey: z.string().optional(),
});

function toStructuredObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return { result: value };
}

function toolOk(body: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(body) }],
    structuredContent: toStructuredObject(body),
  };
}

function toolError(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

function mutationOutcomeToToolResult(outcome: AdminMutationOutcome) {
  if (outcome.status >= 200 && outcome.status < 300) {
    return toolOk(outcome.body);
  }
  return {
    isError: true,
    content: [{ type: "text" as const, text: JSON.stringify(outcome.body) }],
  };
}

export async function readAdminOverview(days: number) {
  const toMs = Date.now();
  const fromMs = toMs - days * 86_400_000;
  const store = getStore();
  const overview = await store.adminControl.overview({
    days,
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
  return adminOverviewResponseSchema.parse({
    ...overview,
    attention: { ...overview.attention, failedMailJobs },
  });
}

export function buildAdminSchemaPayload(who: AdminActor) {
  const isFullSession = who.channel === "session" && who.isFullAdmin;
  const reportsAllowed = allowedReportsFor(who);
  const effectiveScopes = isFullSession
    ? visibleAdminKeyScopes(capabilities)
    : who.channel === "session"
      ? visibleAdminKeyScopes(
          capabilities,
          reportsAllowed.map((report) => (report === "audit" ? "audit:read" : report)),
        )
      : (who.scopes ?? []);
  const operations = listVisibleOperations(
    capabilities,
    isFullSession ? undefined : effectiveScopes,
  ).map((op) => ({
    name: op.name,
    title: op.title,
    description: op.description,
    method: op.method,
    path: op.path,
    kind: op.kind,
    capability: op.capability,
    requiredScope: op.requiredScope,
    supportsDryRun: op.supportsDryRun,
    inputSchema: toOpenApiSchema(op.inputSchema),
  }));

  return {
    capabilities,
    actor: {
      channel: who.channel,
      profile: who.profile,
      isFullAdmin: who.isFullAdmin,
      keyId: who.keyId,
      keyName: who.keyName,
      keyExpiresAt: who.keyExpiresAt,
      scopes: effectiveScopes,
    },
    reports: reportsAllowed,
    operations,
  };
}

export async function handleAdminMcp(c: AppContext, who: AdminActor): Promise<Response> {
  const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");
  const { StreamableHTTPTransport } = await import("@hono/mcp");
  const server = new McpServer({ name: "sextant-admin", version: "1.0.0" });

  // An SSE response can outlive the HTTP handler and its PostgreSQL pool.
  const revalidateActor = async (): Promise<AdminActor | null> => {
    const current = await resolveAdminActor(c);
    if (!current || current.channel !== "mcp" || current.keyId !== who.keyId) {
      return null;
    }
    return current;
  };

  // ── Read tools ──────────────────────────────────────────────────────────

  if (hasAdminScope(who, "overview")) {
    server.registerTool(
      "admin_overview",
      {
        description:
          "Read windowed user growth, contracted list MRR, cash receipts, credit flow and liability, AI task health, and pending operational items.",
        inputSchema: adminOverviewQuerySchema,
        annotations: { readOnlyHint: true },
      },
      async (input) => {
        try {
          const result = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current || !hasAdminScope(current, "overview")) return null;
            return readAdminOverview(input.days);
          });
          return result ? toolOk(result) : toolError("Unauthorized");
        } catch {
          return toolError("Overview unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "users:read")) {
    server.registerTool(
      "admin_users_list",
      {
        description:
          "Search and paginate user accounts. Email and name are redacted unless pii:read is granted.",
        inputSchema: adminUsersQuerySchema,
        annotations: { readOnlyHint: true },
      },
      async (input) => {
        try {
          const result = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current || !hasAdminScope(current, "users:read")) return null;
            const page = await getStore().admin.list(input);
            if (!canReadPii(current)) {
              return {
                ...page,
                users: page.users.map((u) => ({
                  ...u,
                  email: "[redacted]",
                  name: "[redacted]",
                })),
              };
            }
            return page;
          });
          return result ? toolOk(result) : toolError("Unauthorized");
        } catch {
          return toolError("Users list unavailable");
        }
      },
    );

    server.registerTool(
      "admin_user_get",
      {
        description:
          "Inspect a single user account by ID. Email and name are redacted unless pii:read is granted.",
        inputSchema: z.strictObject({ id: z.string().min(1).max(128) }),
        annotations: { readOnlyHint: true },
      },
      async (input) => {
        try {
          const result = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current || !hasAdminScope(current, "users:read")) return "unauthorized" as const;
            const user = await getStore().admin.detail(input.id);
            if (!user) return "not_found" as const;
            if (!canReadPii(current)) {
              return { user: { ...user, email: "[redacted]", name: "[redacted]" } };
            }
            return { user };
          });
          if (result === "unauthorized") return toolError("Unauthorized");
          if (result === "not_found") return toolError("Account not found");
          return toolOk(result);
        } catch {
          return toolError("User detail unavailable");
        }
      },
    );
  }

  const allowedReports = allowedReportsFor(who);
  for (const name of allowedReports) {
    server.registerTool(
      `admin_${name}`,
      {
        description: `Read ${reports[name].title}. Amounts use minor units. Timestamps use epoch milliseconds.`,
        inputSchema: reportQuery,
        outputSchema: reportPage,
        annotations: { readOnlyHint: true },
      },
      async (query) => {
        try {
          const page = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return readReport(current, name, query);
          });
          if (page && page !== "pii_denied") {
            return {
              content: [{ type: "text", text: JSON.stringify(page) }],
              structuredContent: page,
            };
          }
          if (page === "pii_denied") {
            return toolError("Full projection requires pii:read scope");
          }
        } catch {
          // Keep driver diagnostics private.
        }
        return toolError("Report unavailable");
      },
    );
  }

  if (hasAdminScope(who, "redemptions:read", "credits")) {
    server.registerTool(
      "admin_redemptions_list",
      {
        description: "List bounded credit redemption codes (metadata only; secrets excluded).",
        inputSchema: z.strictObject({
          cursor: z
            .string()
            .regex(/^[0-9]{1,7}$/)
            .optional(),
        }),
        annotations: { readOnlyHint: true },
      },
      async (input) => {
        try {
          const result = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current || !hasAdminScope(current, "redemptions:read", "credits")) return null;
            const offset = pageOffset.parse(input.cursor);
            const page = await getStore().redemptions.listCodes(offset);
            return {
              codes: page.codes.map((row) => adminRedemptionCodeSchema.parse(row)),
              next: page.next,
            };
          });
          return result ? toolOk(result) : toolError("Unauthorized");
        } catch {
          return toolError("Redemptions list unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "settings:read")) {
    server.registerTool(
      "admin_settings_list",
      {
        description: "List allowlisted non-secret operational business settings.",
        inputSchema: z.strictObject({}),
        annotations: { readOnlyHint: true },
      },
      async () => {
        try {
          const result = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current || !hasAdminScope(current, "settings:read")) return null;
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
            return { settings };
          });
          return result ? toolOk(result) : toolError("Unauthorized");
        } catch {
          return toolError("Settings unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "approvals:read")) {
    server.registerTool(
      "admin_approvals_list",
      {
        description: "List pending and historical L3 approval requests created by this actor.",
        inputSchema: adminApprovalListQuerySchema,
        annotations: { readOnlyHint: true },
      },
      async (input) => {
        try {
          const result = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current || !hasAdminScope(current, "approvals:read")) return null;
            const offset = pageOffset.safeParse(input.cursor);
            if (!offset.success) return "invalid_cursor" as const;
            return getStore().adminControl.approvals.list({
              status: input.status,
              requesterId: current.actorId,
              limit: input.limit,
              offset: offset.data,
            });
          });
          if (result === "invalid_cursor") return toolError("Invalid cursor");
          return result ? toolOk(result) : toolError("Unauthorized");
        } catch {
          return toolError("Approvals list unavailable");
        }
      },
    );

    server.registerTool(
      "admin_approval_get",
      {
        description: "Inspect a single L3 approval request by ID.",
        inputSchema: z.strictObject({ id: z.string().min(1).max(128) }),
        annotations: { readOnlyHint: true },
      },
      async (input) => {
        try {
          const result = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current || !hasAdminScope(current, "approvals:read"))
              return "unauthorized" as const;
            const approval = await getStore().adminControl.approvals.find(input.id);
            if (!approval || approval.requesterId !== current.actorId) {
              return "not_found" as const;
            }
            return { approval };
          });
          if (result === "unauthorized") return toolError("Unauthorized");
          if (result === "not_found") return toolError("Approval not found");
          return toolOk(result);
        } catch {
          return toolError("Approval lookup unavailable");
        }
      },
    );
  }

  // ── Safe write tools (L1/L2) ────────────────────────────────────────────

  if (hasAdminScope(who, "ops:retry")) {
    server.registerTool(
      "admin_job_retry",
      {
        description: "Re-queue a failed unexpired mail outbox job.",
        inputSchema: z.strictObject({
          id: idempotencyKeySchema,
          idempotencyKey: z.string().optional(),
          dryRun: z.boolean().optional().default(false),
        }),
      },
      async (input) => {
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(current, {
              operation: "jobs.retry",
              requiredScope: "ops:retry",
              targetType: "mail_job",
              targetId: input.id,
              reason: "retry_mail_job",
              payload: { id: input.id },
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => ({ id: input.id }),
              execute: async () => {
                try {
                  const status = await retryJob(input.id);
                  if (status === "missing") return { status: 404, body: { error: "not found" } };
                  if (status !== "queued") {
                    return { status: 409, body: { error: "job is active or expired" } };
                  }
                  return { status: 200, body: { status } };
                } catch {
                  return { status: 503, body: { error: "retry temporarily unavailable" } };
                }
              },
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Job retry unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "ops:retry", "billing")) {
    server.registerTool(
      "admin_alert_retry",
      {
        description:
          "Re-queue a failed payment alert after explicitly acknowledging duplicate delivery risk.",
        inputSchema: z.strictObject({
          id: paymentAlertIdSchema,
          acknowledgeDuplicateRisk: z.literal(true),
          idempotencyKey: z.string().optional(),
          dryRun: z.boolean().optional().default(false),
        }),
      },
      async (input) => {
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(current, {
              operation: "alerts.retry",
              capability: "billing",
              requiredScope: "ops:retry",
              targetType: "payment_alert",
              targetId: input.id,
              reason: "retry_payment_alert",
              payload: {
                id: input.id,
                acknowledgeDuplicateRisk: input.acknowledgeDuplicateRisk,
              },
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => {
                const alert = await getStore().paymentAlerts.find(input.id);
                return {
                  found: Boolean(alert),
                  id: input.id,
                  status: alert?.status ?? null,
                  attempts: alert?.attempts ?? null,
                };
              },
              execute: async () => {
                try {
                  if (!(await retryPaymentAlert(input.id))) {
                    return {
                      status: 409,
                      body: {
                        error:
                          "Alert is unavailable, still processing or targets another provider configuration",
                      },
                    };
                  }
                } catch {
                  return {
                    status: 409,
                    body: {
                      error: "Configure the original payment alert destination before retrying",
                    },
                  };
                }
                return { status: 200, body: { ok: true } };
              },
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Alert retry unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "ops:retry", "newsletter")) {
    server.registerTool(
      "admin_newsletter_retry",
      {
        description: "Re-queue a failed newsletter subscriber synchronization.",
        inputSchema: z.strictObject({
          id: idempotencyKeySchema,
          confirmation: z.literal("RETRY"),
          idempotencyKey: z.string().optional(),
          dryRun: z.boolean().optional().default(false),
        }),
      },
      async (input) => {
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(current, {
              operation: "newsletter.retry",
              capability: "newsletter",
              requiredScope: "ops:retry",
              targetType: "newsletter",
              targetId: input.id,
              reason: "retry_newsletter_sync",
              payload: { id: input.id, confirmation: input.confirmation },
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => {
                const record = await getStore().newsletter.find(input.id);
                return {
                  found: Boolean(record),
                  id: input.id,
                  syncStatus: record?.syncStatus ?? null,
                  attempts: record?.syncAttempts ?? null,
                };
              },
              execute: async () => {
                try {
                  return (await retryNewsletter(input.id))
                    ? { status: 202, body: { ok: true, status: "pending" } }
                    : {
                        status: 409,
                        body: {
                          error:
                            "Sync is active, unavailable or belongs to a different provider configuration",
                        },
                      };
                } catch {
                  return { status: 503, body: { error: "Newsletter synchronization unavailable" } };
                }
              },
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Newsletter retry unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "ops:retry", "files")) {
    server.registerTool(
      "admin_storage_cleanup",
      {
        description: "Sweep orphaned or stale R2 file objects.",
        inputSchema: z.strictObject({
          cursor: z.string().max(2048).optional(),
          idempotencyKey: z.string().optional(),
          dryRun: z.boolean().optional().default(false),
        }),
      },
      async (input) => {
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(current, {
              operation: "storage.cleanup",
              capability: "files",
              requiredScope: "ops:retry",
              targetType: "storage",
              targetId: input.cursor ?? "batch",
              reason: "storage_cleanup",
              payload: { cursor: input.cursor ?? null },
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => ({ cursor: input.cursor ?? null }),
              execute: async () => {
                try {
                  const result = await cleanupFiles(
                    getStore().files,
                    getEnv().BUCKET,
                    input.cursor,
                  );
                  return { status: 200, body: result };
                } catch {
                  return { status: 503, body: { error: "maintenance temporarily unavailable" } };
                }
              },
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Storage cleanup unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "notifications:write")) {
    server.registerTool(
      "admin_notification_send",
      {
        description: "Send an in-app notification to a target user.",
        inputSchema: adminNotificationSendSchema.extend({
          idempotencyKey: z.string().optional(),
        }),
      },
      async (input) => {
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            const store = getStore();
            return runAdminMutation(current, {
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
              idempotencyKeyOverride: input.idempotencyKey,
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
                  body: {
                    ok: true,
                    id,
                    userId: input.userId,
                    type: input.type,
                    title: input.title,
                  },
                  afterJson: JSON.stringify({ id, type: input.type, title: input.title }),
                };
              },
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Notification send unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "redemptions:write", "credits")) {
    server.registerTool(
      "admin_redemption_create",
      {
        description:
          "Mint a bounded credit redemption code. High-value mints (>10,000 credits or >100,000 total exposure) queue for L3 human approval.",
        inputSchema: adminRedemptionCreateMcpInputSchema,
      },
      async (input) => {
        const parsed = adminCreateRedemptionCodeSchema.safeParse({
          name: input.name,
          credits: input.credits,
          maxTotalClaims: input.maxTotalClaims,
          maxPerUser: input.maxPerUser,
          lotTtlDays: input.lotTtlDays,
          expiresInDays: input.expiresInDays,
        });
        if (!parsed.success) {
          return toolError("Invalid redemption code parameters");
        }
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            const store = getStore();
            return runAdminMutation(current, {
              operation: "redemptions.create",
              capability: "credits",
              requiredScope: "redemptions:write",
              riskContext: {
                credits: parsed.data.credits,
                maxTotalClaims: parsed.data.maxTotalClaims,
              },
              targetType: "redemption_code",
              targetId: parsed.data.name,
              reason: input.reason ?? `create_redemption_code:${parsed.data.name}`,
              payload: parsed.data,
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => ({
                name: parsed.data.name,
                credits: parsed.data.credits,
                maxTotalClaims: parsed.data.maxTotalClaims,
                totalCreditsExposure: parsed.data.credits * parsed.data.maxTotalClaims,
                maxPerUser: parsed.data.maxPerUser,
                lotTtlDays: parsed.data.lotTtlDays ?? null,
                expiresInDays: parsed.data.expiresInDays ?? null,
              }),
              // Never persist the raw redemption code in admin_idempotency cache.
              redactForCache: (res) => ({
                record: (res as { record?: unknown }).record,
                codeRedacted: true,
              }),
              execute: async () => {
                const rawCode = generateRedemptionCode();
                const codeHash = await hashApiKey(normalizeRedemptionCode(rawCode));
                const expiresAt =
                  parsed.data.expiresInDays != null
                    ? Date.now() + parsed.data.expiresInDays * 86_400_000
                    : null;
                const record = await store.redemptions.createCode({
                  id: crypto.randomUUID(),
                  name: parsed.data.name,
                  codeHash,
                  credits: parsed.data.credits,
                  maxTotalClaims: parsed.data.maxTotalClaims,
                  maxPerUser: parsed.data.maxPerUser,
                  lotTtlDays: parsed.data.lotTtlDays ?? null,
                  expiresAt,
                  createdBy: current.actorId,
                });
                const publicRecord = adminRedemptionCodeSchema.parse(record);
                return {
                  status: 201,
                  body: { code: rawCode, record: publicRecord },
                  afterJson: JSON.stringify({ record: publicRecord }),
                };
              },
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Redemption code creation unavailable");
        }
      },
    );

    server.registerTool(
      "admin_redemption_revoke",
      {
        description: "Revoke an active redemption code by UUID.",
        inputSchema: adminRedemptionRevokeMcpInputSchema,
      },
      async (input) => {
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            const store = getStore();
            return runAdminMutation(current, {
              operation: "redemptions.revoke",
              capability: "credits",
              requiredScope: "redemptions:write",
              targetType: "redemption_code",
              targetId: input.id,
              reason: input.reason ?? "revoke_redemption_code",
              payload: { id: input.id },
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => ({ id: input.id }),
              execute: async () => {
                const revoked = await store.redemptions.revokeCode(input.id);
                return {
                  status: 200,
                  body: { ok: true, revoked },
                  afterJson: JSON.stringify({ id: input.id, revoked }),
                };
              },
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Redemption revocation unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "settings:write")) {
    server.registerTool(
      "admin_setting_set",
      {
        description:
          "Update an allowlisted operational business setting. Low-risk settings apply directly; high-risk flags queue for L3 human approval.",
        inputSchema: adminSettingSetMcpInputSchema,
      },
      async (input) => {
        const valueParsed = appSettingSchemas[input.key].safeParse(input.value);
        if (!valueParsed.success) {
          return toolError("Invalid setting value");
        }
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            const store = getStore();
            return runAdminMutation(current, {
              operation: "settings.update",
              requiredScope: "settings:write",
              riskContext: { key: input.key },
              targetType: "setting",
              targetId: input.key,
              reason: input.reason,
              payload: {
                key: input.key,
                value: valueParsed.data,
                expectedVersion: input.expectedVersion,
              },
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => {
                const existing = await store.adminControl.settings.get(input.key);
                return {
                  key: input.key,
                  currentVersion: existing?.version ?? 0,
                  currentValue: existing?.value ?? appSettingDefaults[input.key].value,
                  nextValue: valueParsed.data,
                };
              },
              execute: async ({ idempotencyKey, approvalId }) => {
                const upserted = await store.adminControl.settings.upsert({
                  key: input.key,
                  valueJson: JSON.stringify(valueParsed.data),
                  description: appSettingDefaults[input.key].description,
                  expectedVersion: input.expectedVersion,
                  updatedBy: current.actorId,
                  now: Date.now(),
                  audit: {
                    actorId: current.actorId,
                    keyId: current.keyId,
                    channel: current.channel,
                    operation: "settings.update",
                    outcome: "ok",
                    requestId: current.requestId,
                    targetType: "setting",
                    targetId: input.key,
                    reason: input.reason,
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
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Setting update unavailable");
        }
      },
    );
  }

  // ── High-risk write tools (L3 — queued for human approval) ──────────────

  if (hasAdminScope(who, "credits:adjust", "credits")) {
    server.registerTool(
      "admin_credits_adjust",
      {
        description:
          "Request an L3 credit grant or debit for a user account. Queues a pending_approval record for human review.",
        inputSchema: adminCreditAdjustSchema.extend({
          idempotencyKey: z.string().optional(),
        }),
        annotations: { destructiveHint: true },
      },
      async (input) => {
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            const store = getStore();
            return runAdminMutation(current, {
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
              idempotencyKeyOverride: input.idempotencyKey,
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
                  input.expiresInDays != null
                    ? Date.now() + input.expiresInDays * 86_400_000
                    : null;
                const sourceKey = approvalId
                  ? `approval:${approvalId}`
                  : idempotencyKey
                    ? `admin_adjust:${current.actorId}:${idempotencyKey}`
                    : `admin_adjust:${crypto.randomUUID()}`;
                const result = await store.adminControl.adjustCredits({
                  targetUserId: input.userId,
                  delta: input.delta,
                  sourceKey,
                  expiresAt,
                  allowDebt: input.allowDebt,
                  now: Date.now(),
                  audit: {
                    actorId: current.actorId,
                    keyId: current.keyId,
                    channel: current.channel,
                    operation: "credits.adjust",
                    outcome: "ok",
                    requestId: current.requestId,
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
                    body: {
                      error: "Insufficient credits (enable allowDebt to permit negative balance)",
                    },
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
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Credit adjustment unavailable");
        }
      },
    );
  }

  if (hasAdminScope(who, "users:write")) {
    server.registerTool(
      "admin_user_ban",
      {
        description:
          "Request an L3 ban on a user account. Queues a pending_approval record for human review.",
        inputSchema: adminUserBanMcpInputSchema,
        annotations: { destructiveHint: true },
      },
      async (input) => {
        const parsedAction = adminUserActionSchema.safeParse({
          action: "ban",
          reason: input.reason,
          expiresInDays: input.expiresInDays ?? null,
          confirmation: "CONFIRM",
        });
        if (!parsedAction.success) {
          return toolError("Invalid ban parameters");
        }
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(current, {
              operation: "users.ban",
              requiredScope: "users:write",
              targetType: "user",
              targetId: input.userId,
              reason: input.reason,
              payload: parsedAction.data,
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => {
                const target = await getStore().admin.detail(input.userId);
                return {
                  userFound: Boolean(target),
                  targetId: input.userId,
                  action: "ban",
                  currentlyBanned: target?.banned ?? null,
                };
              },
              execute: async () => ({
                status: 403,
                body: { error: "Human approval required" },
              }),
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("User ban request unavailable");
        }
      },
    );

    server.registerTool(
      "admin_user_unban",
      {
        description:
          "Request an L3 unban of a user account. Queues a pending_approval record for human review.",
        inputSchema: adminUserTargetMcpInputSchema,
        annotations: { destructiveHint: true },
      },
      async (input) => {
        const parsedAction = adminUserActionSchema.parse({
          action: "unban",
          confirmation: "CONFIRM",
        });
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(current, {
              operation: "users.unban",
              requiredScope: "users:write",
              targetType: "user",
              targetId: input.userId,
              reason: input.reason ?? "unban",
              payload: parsedAction,
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => {
                const target = await getStore().admin.detail(input.userId);
                return {
                  userFound: Boolean(target),
                  targetId: input.userId,
                  action: "unban",
                  currentlyBanned: target?.banned ?? null,
                };
              },
              execute: async () => ({
                status: 403,
                body: { error: "Human approval required" },
              }),
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("User unban request unavailable");
        }
      },
    );

    server.registerTool(
      "admin_user_revoke_sessions",
      {
        description:
          "Request an L3 session revocation for a user account. Queues a pending_approval record for human review.",
        inputSchema: adminUserTargetMcpInputSchema,
        annotations: { destructiveHint: true },
      },
      async (input) => {
        const parsedAction = adminUserActionSchema.parse({
          action: "revoke-sessions",
          confirmation: "CONFIRM",
        });
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(current, {
              operation: "users.revoke-sessions",
              requiredScope: "users:write",
              targetType: "user",
              targetId: input.userId,
              reason: input.reason ?? "revoke-sessions",
              payload: parsedAction,
              dryRun: input.dryRun,
              idempotencyKeyOverride: input.idempotencyKey,
              preview: async () => {
                const target = await getStore().admin.detail(input.userId);
                return {
                  userFound: Boolean(target),
                  targetId: input.userId,
                  action: "revoke-sessions",
                  currentlyBanned: target?.banned ?? null,
                };
              },
              execute: async () => ({
                status: 403,
                body: { error: "Human approval required" },
              }),
            });
          });
          return outcome ? mutationOutcomeToToolResult(outcome) : toolError("Unauthorized");
        } catch {
          return toolError("Session revocation request unavailable");
        }
      },
    );
  }

  // ── MCP Resources ───────────────────────────────────────────────────────

  server.registerResource(
    "admin_capabilities",
    "sextant://admin/capabilities",
    {
      title: "Platform Capabilities",
      description: "Active platform capability flags for this deployment.",
      mimeType: "application/json",
    },
    async (uri) => {
      const text = await withDataContext(async () => {
        const current = await revalidateActor();
        if (!current) throw new Error("Admin key revoked or invalid");
        return JSON.stringify(capabilities);
      });
      return {
        contents: [{ uri: uri.href, mimeType: "application/json", text }],
      };
    },
  );

  server.registerResource(
    "admin_schema",
    "sextant://admin/schema",
    {
      title: "Admin Operation Schema",
      description: "Visible admin operations, reports, and scopes for the authenticated actor.",
      mimeType: "application/json",
    },
    async (uri) => {
      const text = await withDataContext(async () => {
        const current = await revalidateActor();
        if (!current) throw new Error("Admin key revoked or invalid");
        return JSON.stringify(buildAdminSchemaPayload(current));
      });
      return {
        contents: [{ uri: uri.href, mimeType: "application/json", text }],
      };
    },
  );

  if (hasAdminScope(who, "overview")) {
    server.registerResource(
      "admin_overview",
      "sextant://admin/overview",
      {
        title: "Admin Overview (30d)",
        description: "30-day operational overview KPIs and pending attention counts.",
        mimeType: "application/json",
      },
      async (uri) => {
        const text = await withDataContext(async () => {
          const current = await revalidateActor();
          if (!current || !hasAdminScope(current, "overview")) {
            throw new Error("Admin key revoked or missing overview scope");
          }
          return JSON.stringify(await readAdminOverview(30));
        });
        return {
          contents: [{ uri: uri.href, mimeType: "application/json", text }],
        };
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
