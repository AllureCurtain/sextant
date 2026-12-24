import type { Capabilities, Capability } from "@sextant/site-config";
import { z } from "zod";
import {
  adminApprovalListQuerySchema,
  adminCreditAdjustSchema,
  adminNotificationSendSchema,
  adminOverviewQuerySchema,
  adminSettingUpdateSchema,
  appSettingHighRiskKeys,
  appSettingKeySchema,
  reportExportQuery,
  reportQuery,
  type AdminKeyScope,
  type AppSettingKey,
} from "./admin-contract";

export type AdminOperationKind = "read" | "safe_write" | "high_risk_write" | "human_only";

export const REDEMPTION_L2_MAX_CREDITS = 10_000;
export const REDEMPTION_L2_MAX_TOTAL_CREDITS = 100_000;

export interface AdminOperationDefinition {
  name: string;
  title: string;
  description: string;
  method: "GET" | "POST" | "PUT";
  path: string;
  kind: AdminOperationKind;
  capability: Capability | null;
  requiredScope: AdminKeyScope | null;
  supportsDryRun: boolean;
  inputSchema: z.ZodType;
}

const emptyObjectSchema = z.strictObject({});
const idInputSchema = z.strictObject({ id: z.string().min(1).max(128) });

export const ADMIN_OPERATIONS: Record<string, AdminOperationDefinition> = {
  "overview.get": {
    name: "overview.get",
    title: "Overview KPIs",
    description:
      "Read windowed user growth, contracted list MRR, cash receipts, credit flow/liability, AI task health, and pending operational items.",
    method: "GET",
    path: "/api/admin/overview",
    kind: "read",
    capability: null,
    requiredScope: "overview",
    supportsDryRun: false,
    inputSchema: adminOverviewQuerySchema,
  },
  "reports.read": {
    name: "reports.read",
    title: "Read operational report",
    description: "Read filtered, paginated rows from an enabled operational report.",
    method: "GET",
    path: "/api/admin/reports/:name",
    kind: "read",
    capability: null,
    requiredScope: null,
    supportsDryRun: false,
    inputSchema: reportQuery,
  },
  "reports.export": {
    name: "reports.export",
    title: "Export operational report",
    description: "Download bounded CSV or JSON rows for an enabled report.",
    method: "GET",
    path: "/api/admin/reports/:name/export",
    kind: "read",
    capability: null,
    requiredScope: "export",
    supportsDryRun: false,
    inputSchema: reportExportQuery,
  },
  "users.list": {
    name: "users.list",
    title: "List users",
    description: "Search and paginate user accounts.",
    method: "GET",
    path: "/api/admin/users",
    kind: "read",
    capability: null,
    requiredScope: "users:read",
    supportsDryRun: false,
    inputSchema: emptyObjectSchema,
  },
  "users.get": {
    name: "users.get",
    title: "Get user details",
    description: "Inspect a single user account.",
    method: "GET",
    path: "/api/admin/users/:id",
    kind: "read",
    capability: null,
    requiredScope: "users:read",
    supportsDryRun: false,
    inputSchema: idInputSchema,
  },
  "users.ban": {
    name: "users.ban",
    title: "Ban user account",
    description: "Ban a user account and revoke all active sessions and admin keys.",
    method: "POST",
    path: "/api/admin/users/:id/actions",
    kind: "high_risk_write",
    capability: null,
    requiredScope: "users:write",
    supportsDryRun: true,
    inputSchema: idInputSchema,
  },
  "users.unban": {
    name: "users.unban",
    title: "Unban user account",
    description: "Remove a ban from a user account.",
    method: "POST",
    path: "/api/admin/users/:id/actions",
    kind: "high_risk_write",
    capability: null,
    requiredScope: "users:write",
    supportsDryRun: true,
    inputSchema: idInputSchema,
  },
  "users.revoke-sessions": {
    name: "users.revoke-sessions",
    title: "Revoke user sessions",
    description: "Sign a user out of all active browser sessions.",
    method: "POST",
    path: "/api/admin/users/:id/actions",
    kind: "high_risk_write",
    capability: null,
    requiredScope: "users:write",
    supportsDryRun: true,
    inputSchema: idInputSchema,
  },
  "users.set-role": {
    name: "users.set-role",
    title: "Change user role",
    description: "Change a user's RBAC role. Human full administrator session only.",
    method: "POST",
    path: "/api/admin/users/:id/actions",
    kind: "human_only",
    capability: null,
    requiredScope: null,
    supportsDryRun: false,
    inputSchema: idInputSchema,
  },
  "credits.adjust": {
    name: "credits.adjust",
    title: "Adjust user credits",
    description:
      "Grant or debit integer credit units for an account with optional expiration and explicit debt policy.",
    method: "POST",
    path: "/api/admin/credits/adjust",
    kind: "high_risk_write",
    capability: "credits",
    requiredScope: "credits:adjust",
    supportsDryRun: true,
    inputSchema: adminCreditAdjustSchema,
  },
  "redemptions.list": {
    name: "redemptions.list",
    title: "List redemption codes",
    description: "List bounded credit redemption codes (metadata only; secrets excluded).",
    method: "GET",
    path: "/api/admin/redemption-codes",
    kind: "read",
    capability: "credits",
    requiredScope: "redemptions:read",
    supportsDryRun: false,
    inputSchema: emptyObjectSchema,
  },
  "redemptions.create": {
    name: "redemptions.create",
    title: "Create redemption code",
    description: "Mint a bounded credit redemption code. High-value mints require L3 approval.",
    method: "POST",
    path: "/api/admin/redemption-codes",
    kind: "safe_write",
    capability: "credits",
    requiredScope: "redemptions:write",
    supportsDryRun: true,
    inputSchema: emptyObjectSchema,
  },
  "redemptions.revoke": {
    name: "redemptions.revoke",
    title: "Revoke redemption code",
    description: "Revoke an active redemption code by UUID.",
    method: "POST",
    path: "/api/admin/redemption-codes/revoke",
    kind: "safe_write",
    capability: "credits",
    requiredScope: "redemptions:write",
    supportsDryRun: true,
    inputSchema: idInputSchema,
  },
  "jobs.retry": {
    name: "jobs.retry",
    title: "Retry failed mail job",
    description: "Re-queue a failed unexpired mail outbox job.",
    method: "POST",
    path: "/api/admin/jobs/:id/retry",
    kind: "safe_write",
    capability: null,
    requiredScope: "ops:retry",
    supportsDryRun: true,
    inputSchema: idInputSchema,
  },
  "alerts.retry": {
    name: "alerts.retry",
    title: "Retry failed payment alert",
    description: "Re-queue a failed payment alert after acknowledging duplicate delivery risk.",
    method: "POST",
    path: "/api/admin/payment-alerts/retry",
    kind: "safe_write",
    capability: "billing",
    requiredScope: "ops:retry",
    supportsDryRun: true,
    inputSchema: idInputSchema,
  },
  "newsletter.retry": {
    name: "newsletter.retry",
    title: "Retry failed newsletter sync",
    description: "Re-queue a failed newsletter subscriber synchronization.",
    method: "POST",
    path: "/api/admin/newsletter/:id/retry",
    kind: "safe_write",
    capability: "newsletter",
    requiredScope: "ops:retry",
    supportsDryRun: true,
    inputSchema: idInputSchema,
  },
  "storage.cleanup": {
    name: "storage.cleanup",
    title: "Run storage cleanup batch",
    description: "Sweep orphaned or stale R2 file objects.",
    method: "POST",
    path: "/api/admin/storage/cleanup",
    kind: "safe_write",
    capability: "files",
    requiredScope: "ops:retry",
    supportsDryRun: true,
    inputSchema: emptyObjectSchema,
  },
  "notifications.send": {
    name: "notifications.send",
    title: "Send user notification",
    description: "Create an in-app notification for a target user.",
    method: "POST",
    path: "/api/admin/notifications",
    kind: "safe_write",
    capability: null,
    requiredScope: "notifications:write",
    supportsDryRun: true,
    inputSchema: adminNotificationSendSchema,
  },
  "settings.list": {
    name: "settings.list",
    title: "List dynamic settings",
    description: "Read allowlisted non-secret operational business settings.",
    method: "GET",
    path: "/api/admin/settings",
    kind: "read",
    capability: null,
    requiredScope: "settings:read",
    supportsDryRun: false,
    inputSchema: emptyObjectSchema,
  },
  "settings.update": {
    name: "settings.update",
    title: "Update dynamic setting",
    description:
      "Update an allowlisted operational business setting. High-risk flags require L3 approval for agent keys.",
    method: "PUT",
    path: "/api/admin/settings/:key",
    kind: "safe_write",
    capability: null,
    requiredScope: "settings:write",
    supportsDryRun: true,
    inputSchema: adminSettingUpdateSchema,
  },
  "approvals.list": {
    name: "approvals.list",
    title: "List approval requests",
    description: "List pending and historical L3 approval requests.",
    method: "GET",
    path: "/api/admin/approvals",
    kind: "read",
    capability: null,
    requiredScope: "approvals:read",
    supportsDryRun: false,
    inputSchema: adminApprovalListQuerySchema,
  },
  "approvals.get": {
    name: "approvals.get",
    title: "Inspect approval request",
    description: "Read one approval request by ID.",
    method: "GET",
    path: "/api/admin/approvals/:id",
    kind: "read",
    capability: null,
    requiredScope: "approvals:read",
    supportsDryRun: false,
    inputSchema: idInputSchema,
  },
  "approvals.approve": {
    name: "approvals.approve",
    title: "Approve and execute L3 request",
    description: "Approve and atomically execute a pending L3 request. Human admin session only.",
    method: "POST",
    path: "/api/admin/approvals/:id/approve",
    kind: "human_only",
    capability: null,
    requiredScope: null,
    supportsDryRun: false,
    inputSchema: idInputSchema,
  },
  "approvals.reject": {
    name: "approvals.reject",
    title: "Reject L3 request",
    description: "Reject a pending L3 request with a note. Human admin session only.",
    method: "POST",
    path: "/api/admin/approvals/:id/reject",
    kind: "human_only",
    capability: null,
    requiredScope: null,
    supportsDryRun: false,
    inputSchema: idInputSchema,
  },
  "keys.manage": {
    name: "keys.manage",
    title: "Manage admin keys",
    description: "List, create, or revoke sk_admin_* keys. Human admin session only.",
    method: "POST",
    path: "/api/admin/keys",
    kind: "human_only",
    capability: null,
    requiredScope: null,
    supportsDryRun: false,
    inputSchema: emptyObjectSchema,
  },
};

export function resolveOperationRisk(
  operation: string,
  payload?: { key?: string; credits?: number; maxTotalClaims?: number },
): AdminOperationKind {
  if (operation === "settings.update" && payload?.key) {
    const parsedKey = appSettingKeySchema.safeParse(payload.key);
    if (parsedKey.success && appSettingHighRiskKeys.has(parsedKey.data as AppSettingKey)) {
      return "high_risk_write";
    }
    return "safe_write";
  }
  if (operation === "redemptions.create" && payload) {
    const credits = payload.credits ?? 0;
    const total = credits * (payload.maxTotalClaims ?? 1);
    if (credits > REDEMPTION_L2_MAX_CREDITS || total > REDEMPTION_L2_MAX_TOTAL_CREDITS) {
      return "high_risk_write";
    }
    return "safe_write";
  }
  return ADMIN_OPERATIONS[operation]?.kind ?? "human_only";
}

export function listVisibleOperations(
  capabilities: Capabilities,
  scopes?: readonly AdminKeyScope[],
): AdminOperationDefinition[] {
  return Object.values(ADMIN_OPERATIONS).filter((op) => {
    if (op.capability && !capabilities[op.capability]) return false;
    if (scopes === undefined) return true;
    if (op.kind === "human_only") return false;
    if (op.requiredScope === null) return true;
    return scopes.includes(op.requiredScope);
  });
}
