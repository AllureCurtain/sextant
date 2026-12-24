import { z } from "zod";
import type { Capabilities, Capability } from "@sextant/site-config";

const id = z.string();
const number = z.coerce.number().int();
const account = { id, userId: id.nullable(), createdAt: number };
const scope = (title: string, capability: Capability | null, row: z.ZodObject) => ({
  title,
  capability,
  row,
});

// A scope grants one metadata projection. Redacted rows are returned by default;
// optional operational/PII fields are only populated when projection="full" is authorized.
export const reports = {
  orders: scope(
    "Orders",
    "billing",
    z.object({
      orderId: id,
      userId: id.nullable(),
      product: id,
      status: id,
      currency: id,
      listCents: number,
      settlementId: id.nullable(),
      paidCents: number.nullable(),
      refundedCents: number.nullable(),
      settledAt: number.nullable(),
      createdAt: number,
      creditStatus: id.optional(),
      expectedCredits: number.optional(),
      grantId: id.nullable().optional(),
      granted: number.nullable().optional(),
      reversed: number.optional(),
      reversalId: id.nullable().optional(),
      // Full projection fields (omitted in redacted mode)
      userEmail: id.nullable().optional(),
      userName: id.nullable().optional(),
      productCode: id.optional(),
      customerId: id.nullable().optional(),
    }),
  ),
  revenue: scope(
    "Receipts by currency",
    "billing",
    z.object({
      currency: id,
      payments: number,
      paidCents: number,
      refundedCents: number,
      netCents: number,
    }),
  ),
  subscriptions: scope(
    "Subscriptions",
    "billing",
    z.object({
      id,
      orderId: id,
      userId: id.nullable(),
      plan: id.nullable(),
      interval: id.nullable(),
      status: id,
      cancellation: id,
      updatedAt: number,
      userEmail: id.nullable().optional(),
      userName: id.nullable().optional(),
    }),
  ),
  ledger: scope(
    "Credit ledger",
    "credits",
    z.object({
      ...account,
      kind: id,
      amount: number,
      balance: number,
      debt: number,
      orderId: id.nullable(),
      userEmail: id.nullable().optional(),
      action: id.nullable().optional(),
      expiresAt: number.nullable().optional(),
      paymentId: id.nullable().optional(),
    }),
  ),
  usage: scope(
    "Usage",
    "credits",
    z.object({
      ...account,
      credits: number,
      userEmail: id.nullable().optional(),
      action: id.optional(),
    }),
  ),
  tasks: scope(
    "AI tasks",
    "ai",
    z.object({
      ...account,
      kind: id,
      status: id,
      cost: number,
      attempts: number,
      userEmail: id.nullable().optional(),
      model: id.optional(),
      error: id.nullable().optional(),
    }),
  ),
  files: scope(
    "Storage",
    "files",
    z.object({
      ...account,
      status: id,
      bytes: number,
      userEmail: id.nullable().optional(),
      name: id.optional(),
      contentType: id.optional(),
    }),
  ),
  keys: scope(
    "User API keys",
    "apiKeys",
    z.object({
      ...account,
      status: id,
      userEmail: id.nullable().optional(),
      name: id.optional(),
      prefix: id.optional(),
      lastUsedAt: number.nullable().optional(),
    }),
  ),
  newsletter: scope(
    "Newsletter",
    "newsletter",
    z.object({
      id,
      status: id,
      attempts: number,
      subscription: id,
      createdAt: number,
      email: id.optional(),
      provider: id.optional(),
    }),
  ),
  waitlist: scope(
    "Waitlist",
    null,
    z.object({
      id,
      createdAt: number,
      email: id.optional(),
      source: id.nullable().optional(),
    }),
  ),
  alerts: scope(
    "Payment alerts",
    "billing",
    z.object({
      id,
      status: id,
      attempts: number,
      createdAt: number,
      provider: id.optional(),
      productName: id.optional(),
      amountCents: number.optional(),
      currency: id.optional(),
      error: id.nullable().optional(),
    }),
  ),
  jobs: scope(
    "Mail jobs",
    null,
    z.object({
      id,
      provider: id,
      status: id,
      attempts: number,
      createdAt: number,
      expiresAt: number,
    }),
  ),
  audit: scope(
    "Audit log",
    null,
    z.object({
      id: id.optional(),
      actorId: id,
      keyId: id.nullable(),
      operation: id,
      channel: id,
      outcome: id,
      requestId: id,
      createdAt: number,
      targetType: id.nullable().optional(),
      targetId: id.nullable().optional(),
      reason: id.nullable().optional(),
      beforeJson: id.nullable().optional(),
      afterJson: id.nullable().optional(),
      idempotencyKey: id.nullable().optional(),
      approvalId: id.nullable().optional(),
    }),
  ),
};

export type Report = keyof typeof reports;
export const reportNames = Object.keys(reports) as Report[];
export const reportName = z.enum(reportNames);

export const adminMachineReportScopes = [
  "orders",
  "revenue",
  "subscriptions",
  "ledger",
  "usage",
  "tasks",
  "files",
  "keys",
  "newsletter",
  "waitlist",
  "alerts",
  "jobs",
] as const;

export const adminExtraScopes = [
  "overview",
  "users:read",
  "users:write",
  "credits:adjust",
  "redemptions:read",
  "redemptions:write",
  "ops:retry",
  "notifications:write",
  "settings:read",
  "settings:write",
  "approvals:read",
  "audit:read",
  "pii:read",
  "export",
] as const;

export const adminKeyScopes = [...adminMachineReportScopes, ...adminExtraScopes] as const;
export type AdminKeyScope = (typeof adminKeyScopes)[number];
export const adminKeyScope = z.enum(adminKeyScopes);

export const adminScopeMeta: Record<
  AdminKeyScope,
  {
    label: string;
    group: "reports" | "read" | "write" | "sensitive";
    capability: Capability | null;
  }
> = {
  orders: { label: "Orders", group: "reports", capability: "billing" },
  revenue: { label: "Receipts by currency", group: "reports", capability: "billing" },
  subscriptions: { label: "Subscriptions", group: "reports", capability: "billing" },
  ledger: { label: "Credit ledger", group: "reports", capability: "credits" },
  usage: { label: "Usage", group: "reports", capability: "credits" },
  tasks: { label: "AI tasks", group: "reports", capability: "ai" },
  files: { label: "Storage", group: "reports", capability: "files" },
  keys: { label: "User API keys", group: "reports", capability: "apiKeys" },
  newsletter: { label: "Newsletter", group: "reports", capability: "newsletter" },
  waitlist: { label: "Waitlist", group: "reports", capability: null },
  alerts: { label: "Payment alerts", group: "reports", capability: "billing" },
  jobs: { label: "Mail jobs", group: "reports", capability: null },
  overview: { label: "Overview KPIs", group: "read", capability: null },
  "users:read": { label: "Users (read)", group: "read", capability: null },
  "redemptions:read": { label: "Redemption codes (read)", group: "read", capability: "credits" },
  "settings:read": { label: "Settings (read)", group: "read", capability: null },
  "approvals:read": { label: "Approvals (read)", group: "read", capability: null },
  "audit:read": { label: "Audit log (read)", group: "sensitive", capability: null },
  "pii:read": { label: "PII fields (read)", group: "sensitive", capability: null },
  export: { label: "CSV/JSON export", group: "read", capability: null },
  "ops:retry": { label: "Ops retry & cleanup", group: "write", capability: null },
  "notifications:write": { label: "Send notifications", group: "write", capability: null },
  "redemptions:write": {
    label: "Redemption codes (write)",
    group: "write",
    capability: "credits",
  },
  "credits:adjust": { label: "Adjust credits (L3)", group: "write", capability: "credits" },
  "users:write": { label: "User actions (L3)", group: "write", capability: null },
  "settings:write": { label: "Settings (write)", group: "write", capability: null },
};

export function adminScopeLabel(scopeValue: string): string {
  if (scopeValue in adminScopeMeta) {
    return adminScopeMeta[scopeValue as AdminKeyScope].label;
  }
  if (scopeValue in reports) {
    return reports[scopeValue as Report].title;
  }
  return scopeValue;
}

export function visibleAdminKeyScopes(
  capabilities: Capabilities,
  scopes?: readonly AdminKeyScope[],
): AdminKeyScope[] {
  const candidates = scopes ?? adminKeyScopes;
  return candidates.filter((item) => {
    const cap = adminScopeMeta[item]?.capability;
    return !cap || capabilities[cap];
  });
}

export const reportProjectionSchema = z.enum(["redacted", "full"]);
export type ReportProjection = z.infer<typeof reportProjectionSchema>;

export const reportQuery = z.strictObject({
  q: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .optional()
    .describe("Exact account or record ID (or email/name substring in full projection)"),
  status: z.string().trim().min(1).max(160).optional().describe("Comma-separated statuses"),
  kind: z.string().trim().min(1).max(160).optional().describe("Comma-separated kinds"),
  currency: z
    .string()
    .trim()
    .regex(/^[a-zA-Z]{3}$/)
    .transform((v) => v.toLowerCase())
    .optional()
    .describe("3-letter ISO currency code"),
  from: z.coerce.number().int().min(0).optional().describe("Inclusive start epoch ms"),
  to: z.coerce.number().int().min(0).optional().describe("Exclusive end epoch ms"),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Page size (default 20, max 100)"),
  cursor: z.string().min(1).max(2048).optional().describe("Next cursor from a previous result"),
  projection: reportProjectionSchema
    .optional()
    .describe("Field projection (full requires human full admin or pii:read)"),
});
export type ReportQuery = z.infer<typeof reportQuery>;

export const reportExportQuery = reportQuery.extend({
  format: z.enum(["csv", "json"]).default("csv"),
});
export type ReportExportQuery = z.infer<typeof reportExportQuery>;

export const reportPage = z.strictObject({
  rows: z.array(z.record(z.string(), z.union([z.string(), z.number().int(), z.null()]))).max(100),
  next: z.string().nullable(),
});
export type ReportPage = z.infer<typeof reportPage>;

export const keyRequest = z.strictObject({
  name: z.string().trim().min(1).max(64),
  scopes: z.array(adminKeyScope).min(1).max(adminKeyScopes.length),
  days: z.number().int().min(1).max(90),
});

export const keyDetails = z.object({
  id: z.uuid(),
  name: id,
  scopes: z.array(adminKeyScope),
  createdAt: number,
  expiresAt: number,
  revokedAt: number.nullable(),
  lastUsedAt: number.nullable().optional(),
});
export type KeyDetails = z.infer<typeof keyDetails>;
export const keyList = z.object({ keys: z.array(keyDetails), next: z.string().nullable() });
export const keyCreated = z.object({ id: z.uuid(), secret: z.string() });
export const reportList = z.object({ reports: z.array(reportName) });
export const revokeKey = z.strictObject({ id: z.uuid() });

export function visibleReports(capabilities: Capabilities, scopes?: readonly string[]) {
  return reportNames.filter((name) => {
    const capability = reports[name].capability;
    if (capability && !capabilities[capability]) return false;
    if (scopes === undefined) return true;
    if (name === "audit") return scopes.includes("audit:read");
    return scopes.includes(name);
  });
}

// ── Allowlisted L1 dynamic business settings (never secrets) ───────────────

export const appSettingSchemas = {
  announcement_banner: z.strictObject({
    enabled: z.boolean(),
    text: z.string().trim().max(240),
    href: z.string().trim().max(240).nullable().optional(),
  }),
  maintenance_mode: z.strictObject({
    enabled: z.boolean(),
    message: z.string().trim().max(240).optional(),
  }),
  registration_open: z.strictObject({
    enabled: z.boolean(),
  }),
  welcome_credits_enabled: z.strictObject({
    enabled: z.boolean(),
  }),
  welcome_credits_amount: z.strictObject({
    amount: z.number().int().min(0).max(10_000),
  }),
  welcome_credits_daily_cap: z.strictObject({
    cap: z.number().int().min(0).max(1_000_000),
  }),
} as const;

export type AppSettingKey = keyof typeof appSettingSchemas;
export const appSettingKeys = Object.keys(appSettingSchemas) as AppSettingKey[];
export const appSettingKeySchema = z.enum(appSettingKeys);
export const appSettingHighRiskKeys = new Set<AppSettingKey>([
  "maintenance_mode",
  "registration_open",
  "welcome_credits_enabled",
  "welcome_credits_amount",
  "welcome_credits_daily_cap",
]);

export const appSettingDefaults: Record<AppSettingKey, { value: unknown; description: string }> = {
  announcement_banner: {
    value: { enabled: false, text: "", href: null },
    description: "Public top-of-site announcement banner copy and optional link",
  },
  maintenance_mode: {
    value: { enabled: false, message: "" },
    description: "Operational maintenance flag and notice for non-admin traffic",
  },
  registration_open: {
    value: { enabled: true },
    description: "Controls whether new user registrations are accepted",
  },
  welcome_credits_enabled: {
    value: { enabled: true },
    description: "Enables automatic welcome credits for new accounts",
  },
  welcome_credits_amount: {
    value: { amount: 10 },
    description: "Integer credit units granted on initial account creation",
  },
  welcome_credits_daily_cap: {
    value: { cap: 100_000 },
    description: "Rolling daily cap on welcome credit grants across all new accounts",
  },
};

export const appSettingRecordSchema = z.object({
  key: appSettingKeySchema,
  value: z.unknown(),
  version: z.number().int().min(0),
  description: z.string().nullable(),
  updatedBy: z.string().nullable(),
  updatedAt: z.number().int().nullable(),
  riskTier: z.enum(["L2", "L3"]),
});
export type AppSettingRecord = z.infer<typeof appSettingRecordSchema>;

export const adminSettingUpdateSchema = z.strictObject({
  value: z.unknown(),
  expectedVersion: z.number().int().min(0).optional(),
  reason: z.string().trim().min(1).max(240),
  dryRun: z.boolean().optional().default(false),
});
export type AdminSettingUpdate = z.infer<typeof adminSettingUpdateSchema>;

// ── Control-plane mutations, approvals & Overview KPIs ─────────────────────

export const adminCreditAdjustSchema = z.strictObject({
  userId: z.string().trim().min(1).max(128),
  delta: z
    .number()
    .int()
    .refine(
      (value) => value !== 0 && Math.abs(value) <= 1_000_000,
      "delta must be a non-zero integer within ±1,000,000",
    ),
  reason: z.string().trim().min(1).max(240),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
  allowDebt: z.boolean().optional().default(false),
  dryRun: z.boolean().optional().default(false),
});
export type AdminCreditAdjustInput = z.infer<typeof adminCreditAdjustSchema>;

export const adminCreditAdjustResultSchema = z.object({
  ok: z.literal(true),
  userId: z.string(),
  delta: z.number().int(),
  ledgerId: z.string(),
  balanceAfter: z.number().int(),
  debtAfter: z.number().int(),
  expiresAt: z.number().int().nullable(),
});
export type AdminCreditAdjustResult = z.infer<typeof adminCreditAdjustResultSchema>;

export const adminNotificationSendSchema = z.strictObject({
  userId: z.string().trim().min(1).max(128),
  type: z.enum(["info", "success", "warning", "billing", "system"]),
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().max(1000).nullable().optional(),
  reason: z.string().trim().min(1).max(240),
  dryRun: z.boolean().optional().default(false),
});
export type AdminNotificationSendInput = z.infer<typeof adminNotificationSendSchema>;

export const adminApprovalStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "expired",
  "executing",
  "executed",
  "failed",
]);
export type AdminApprovalStatus = z.infer<typeof adminApprovalStatusSchema>;

export const adminApprovalRecordSchema = z.object({
  id: z.string(),
  operation: z.string(),
  riskTier: z.enum(["L2", "L3"]),
  targetType: z.string(),
  targetId: z.string(),
  payloadJson: z.string(),
  payloadHash: z.string(),
  reason: z.string(),
  status: adminApprovalStatusSchema,
  requesterId: z.string(),
  requesterKeyId: z.string().nullable(),
  requesterChannel: z.enum(["session", "api", "mcp"]),
  idempotencyKey: z.string().nullable(),
  reviewerId: z.string().nullable(),
  reviewNote: z.string().nullable(),
  reviewedAt: z.number().int().nullable(),
  executedAt: z.number().int().nullable(),
  resultJson: z.string().nullable(),
  errorText: z.string().nullable(),
  expiresAt: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
});
export type AdminApprovalRecord = z.infer<typeof adminApprovalRecordSchema>;

export const adminApprovalListQuerySchema = z.strictObject({
  status: adminApprovalStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).max(2048).optional(),
});
export type AdminApprovalListQuery = z.infer<typeof adminApprovalListQuerySchema>;

export const adminApprovalApproveSchema = z.strictObject({
  note: z.string().trim().max(240).optional(),
});
export const adminApprovalRejectSchema = z.strictObject({
  note: z.string().trim().min(1).max(240),
});

export const adminPendingApprovalResponseSchema = z.object({
  status: z.literal("pending_approval"),
  approvalId: z.string(),
  operation: z.string(),
  riskTier: z.enum(["L2", "L3"]),
  expiresAt: z.number().int(),
  reviewPath: z.string(),
});
export type AdminPendingApprovalResponse = z.infer<typeof adminPendingApprovalResponseSchema>;

export const adminOverviewQuerySchema = z.strictObject({
  days: z.coerce
    .number()
    .int()
    .refine((value) => value === 7 || value === 30 || value === 90, "days must be 7, 30, or 90")
    .default(30),
});
export type AdminOverviewQuery = z.infer<typeof adminOverviewQuerySchema>;

export const adminOverviewResponseSchema = z.object({
  window: z.object({
    days: z.number().int(),
    fromMs: z.number().int(),
    toMs: z.number().int(),
  }),
  users: z.object({
    total: z.number().int(),
    newInWindow: z.number().int(),
    verified: z.number().int(),
    banned: z.number().int(),
    dailySignups: z.array(z.object({ day: z.string(), count: z.number().int() })),
  }),
  subscriptions: z
    .array(
      z.object({
        currency: z.string(),
        activeCount: z.number().int(),
        contractedListMrrCents: z.number().int(),
        cancelScheduledCount: z.number().int(),
      }),
    )
    .optional(),
  revenue: z
    .object({
      byCurrency: z.array(
        z.object({
          currency: z.string(),
          payments: z.number().int(),
          grossCents: z.number().int(),
          refundedCents: z.number().int(),
          netCents: z.number().int(),
        }),
      ),
      daily: z.array(
        z.object({
          day: z.string(),
          currency: z.string(),
          grossCents: z.number().int(),
          netCents: z.number().int(),
        }),
      ),
    })
    .optional(),
  credits: z
    .object({
      flow: z.object({
        granted: z.number().int(),
        directConsumed: z.number().int(),
        aiReserved: z.number().int(),
        aiReleased: z.number().int(),
        aiNetConsumed: z.number().int(),
        totalNetConsumed: z.number().int(),
        expired: z.number().int(),
        refunded: z.number().int(),
        netAdminAdjustments: z.number().int(),
      }),
      liability: z.object({
        activeSpendable: z.number().int(),
        expiringNext7d: z.number().int(),
        totalDebt: z.number().int(),
      }),
      dailyFlow: z.array(
        z.object({
          day: z.string(),
          granted: z.number().int(),
          consumed: z.number().int(),
          expired: z.number().int(),
        }),
      ),
    })
    .optional(),
  ai: z
    .object({
      totalTasks: z.number().int(),
      succeeded: z.number().int(),
      failed: z.number().int(),
      inFlight: z.number().int(),
      successRate: z.number().nullable(),
    })
    .optional(),
  attention: z.object({
    pendingApprovals: z.number().int(),
    failedPaymentAlerts: z.number().int(),
    failedNewsletterSyncs: z.number().int(),
    failedMailJobs: z.number().int(),
  }),
});
export type AdminOverviewResponse = z.infer<typeof adminOverviewResponseSchema>;

// Better Auth stores comma-separated role tokens. Restricted operators carry
// the admin token for console access plus a read-only profile.
export const adminRoles = [
  "user",
  "admin",
  "admin,support",
  "admin,billing_ops",
  "admin,readonly_admin",
] as const;
export type AdminRole = (typeof adminRoles)[number];
export function adminProfile(role: string | null | undefined) {
  const roles = role?.split(",") ?? [];
  if (!roles.includes("admin")) return null;
  if (roles.includes("support")) return "support";
  if (roles.includes("billing_ops")) return "billing_ops";
  if (roles.includes("readonly_admin")) return "readonly_admin";
  return "admin";
}
export function operatorReports(role: string | null | undefined, capabilities: Capabilities) {
  switch (adminProfile(role)) {
    case "admin":
      return visibleReports(capabilities);
    case "support":
      return visibleReports(capabilities, [
        "orders",
        "subscriptions",
        "ledger",
        "usage",
        "tasks",
        "files",
        "jobs",
      ]);
    case "billing_ops":
      return visibleReports(capabilities, [
        "orders",
        "subscriptions",
        "revenue",
        "ledger",
        "alerts",
      ]);
    case "readonly_admin":
      return visibleReports(capabilities, adminMachineReportScopes);
    default:
      return [];
  }
}
