import { capabilities } from "@sextant/site-config";
import { z } from "zod";
import {
  adminApprovalListQuerySchema,
  adminCreditAdjustSchema,
  adminNotificationSendSchema,
  adminOverviewQuerySchema,
  adminOverviewResponseSchema,
  appSettingKeySchema,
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
  buildAlertRetrySpec,
  buildCreditAdjustSpec,
  buildJobRetrySpec,
  buildNewsletterRetrySpec,
  buildNotificationSendSpec,
  buildRedemptionCreateSpec,
  buildRedemptionRevokeSpec,
  buildSettingUpdateSpec,
  buildStorageCleanupSpec,
  buildUserActionSpec,
  pageOffset,
} from "./admin-handlers";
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
import type { AppContext } from "./http-context";
import { listJobMetadata } from "./jobs";
import { toolError, toolOk } from "./mcp-shared";
import { toOpenApiSchema } from "./openapi";
import { allowedReportsFor, readReport } from "./routes/investigations";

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
            const settings = (await getStore().adminControl.settings.list()).map((item) =>
              appSettingRecordSchema.parse(item),
            );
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
            return runAdminMutation(
              current,
              buildJobRetrySpec({
                id: input.id,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
              }),
            );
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
            return runAdminMutation(
              current,
              buildAlertRetrySpec({
                id: input.id,
                acknowledgeDuplicateRisk: input.acknowledgeDuplicateRisk,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
              }),
            );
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
            return runAdminMutation(
              current,
              buildNewsletterRetrySpec({
                id: input.id,
                confirmation: input.confirmation,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
              }),
            );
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
            return runAdminMutation(
              current,
              buildStorageCleanupSpec({
                cursor: input.cursor,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
              }),
            );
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
            return runAdminMutation(
              current,
              buildNotificationSendSpec({
                input,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
              }),
            );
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
            return runAdminMutation(
              current,
              buildRedemptionCreateSpec({
                actor: current,
                input: parsed.data,
                reason: input.reason,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
              }),
            );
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
            return runAdminMutation(
              current,
              buildRedemptionRevokeSpec({
                id: input.id,
                reason: input.reason,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
              }),
            );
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
            return runAdminMutation(
              current,
              buildSettingUpdateSpec({
                actor: current,
                key: input.key,
                value: valueParsed.data,
                expectedVersion: input.expectedVersion,
                reason: input.reason,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
              }),
            );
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
            return runAdminMutation(
              current,
              buildCreditAdjustSpec({
                actor: current,
                input,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
                approvalOnly: true,
              }),
            );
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
        if (!parsedAction.success || parsedAction.data.action !== "ban") {
          return toolError("Invalid ban parameters");
        }
        const banAction = parsedAction.data;
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(
              current,
              buildUserActionSpec({
                actor: current,
                targetId: input.userId,
                action: banAction,
                reason: input.reason,
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
                approvalOnly: true,
              }),
            );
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
        if (parsedAction.action === "set-role") return toolError("Invalid action");
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(
              current,
              buildUserActionSpec({
                actor: current,
                targetId: input.userId,
                action: parsedAction,
                reason: input.reason ?? "unban",
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
                approvalOnly: true,
              }),
            );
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
        if (parsedAction.action === "set-role") return toolError("Invalid action");
        try {
          const outcome = await withDataContext(async () => {
            const current = await revalidateActor();
            if (!current) return null;
            return runAdminMutation(
              current,
              buildUserActionSpec({
                actor: current,
                targetId: input.userId,
                action: parsedAction,
                reason: input.reason ?? "revoke-sessions",
                dryRun: input.dryRun,
                idempotencyKeyOverride: input.idempotencyKey,
                approvalOnly: true,
              }),
            );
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
