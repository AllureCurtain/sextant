import { apiCapability, type Capabilities, type Capability } from "@sextant/site-config";
import { z } from "zod";
import {
  appSettingKeys,
  keyCreated,
  keyList,
  keyRequest,
  reportList,
  reportPage,
  reportQuery,
  revokeKey,
  visibleReports,
  type AdminKeyScope,
  type Report,
} from "../lib/admin-contract";
import {
  API_ROUTES,
  adminApprovalApproveSchema,
  adminApprovalListQuerySchema,
  adminApprovalRecordSchema,
  adminApprovalRejectSchema,
  adminCreateRedemptionCodeSchema,
  adminCreditAdjustResultSchema,
  adminCreditAdjustSchema,
  adminNotificationSendSchema,
  adminOverviewQuerySchema,
  adminOverviewResponseSchema,
  adminRedemptionCodeSchema,
  adminRevokeRedemptionCodeSchema,
  adminSettingUpdateSchema,
  adminUserActionSchema,
  adminUserRowSchema,
  adminUsersPageSchema,
  adminUsersQuerySchema,
  analyticsHandoffSchema,
  analyticsPreferenceSchema,
  apiErrorSchema,
  apiKeyRowSchema,
  appSettingRecordSchema,
  avatarRequestSchema,
  avatarResponseSchema,
  cacheGetResponseSchema,
  cachePutRequestSchema,
  chatStreamRequestSchema,
  checkoutRequestSchema,
  checkoutResponseSchema,
  createKeyRequestSchema,
  createKeyResponseSchema,
  creditLotsResponseSchema,
  creditRedemptionsResponseSchema,
  deleteAccountRequestSchema,
  entitlementSchema,
  fileCleanupRequestSchema,
  fileCleanupResponseSchema,
  filePageQuerySchema,
  filePageSchema,
  generationRequestSchema,
  generationTaskSchema,
  healthSchema,
  ledgerEntrySchema,
  newsletterRequestSchema,
  newsletterResultSchema,
  newsletterRetrySchema,
  newsletterSyncRowSchema,
  notificationListSchema,
  orderSchema,
  paymentAlertPublicSchema,
  paymentAlertRetrySchema,
  productSchema,
  publicConfigSchema,
  readinessSchema,
  redeemCodeRequestSchema,
  redeemCodeResponseSchema,
  reportExportQuery,
  retryJobRequestSchema,
  retryJobResponseSchema,
  sessionPayloadSchema,
  uploadResponseSchema,
  usageEventRowSchema,
  waitlistRequestSchema,
  type UserApiScope,
} from "./api";

export type RoutePlane = "public" | "admin";

export type RouteAuth =
  | "none"
  | "session"
  | "user_api_key"
  | "user_bearer"
  | "admin_session"
  | "admin_key"
  | "admin_bearer"
  | "ops_token"
  | "webhook";

export interface RouteOpenApiMeta {
  summary: string;
  description?: string;
  tag: string;
  plane: RoutePlane;
  auth: RouteAuth;
  deprecated?: boolean;
  requiredUserScopes?: UserApiScope[];
  requiredAdminScope?: AdminKeyScope | null;
  humanOnly?: boolean;
  idempotencyHeader?: boolean;
  capability?: Capability | null;
  requestSchema?: z.ZodType;
  querySchema?: z.ZodType;
  responseSchema?: z.ZodType;
  responseStatus?: number;
  contentType?: string;
}

const okSchema = z.object({ ok: z.literal(true) });
const urlResponseSchema = z.object({ url: z.string() });
const avatarImageQuerySchema = z.object({ fileId: z.uuid() });
const jsonRecordSchema = z.record(z.string(), z.unknown());

export const API_ROUTE_SPECS: Record<keyof typeof API_ROUTES, RouteOpenApiMeta> = {
  // ── System ──────────────────────────────────────────────────────────────
  health: {
    summary: "Liveness probe and binding summary",
    tag: "System",
    plane: "public",
    auth: "none",
    responseSchema: healthSchema,
  },
  readiness: {
    summary: "Readiness probe across database, storage, cache, and jobs",
    tag: "System",
    plane: "public",
    auth: "ops_token",
    responseSchema: readinessSchema,
  },
  config: {
    summary: "Public runtime feature and provider configuration",
    tag: "System",
    plane: "public",
    auth: "none",
    responseSchema: publicConfigSchema,
  },
  openapiPublic: {
    summary: "OpenAPI 3.1.0 specification for public and user APIs",
    tag: "System",
    plane: "public",
    auth: "none",
    responseSchema: jsonRecordSchema,
  },
  userMcp: {
    summary: "Product User JSON-RPC MCP endpoint (Streamable HTTP) for scoped sk_live_* keys",
    tag: "System",
    plane: "public",
    auth: "user_bearer",
    requiredUserScopes: ["read", "ai", "files", "credits"],
    capability: "apiKeys",
    requestSchema: jsonRecordSchema,
    responseSchema: jsonRecordSchema,
  },
  openapiAdmin: {
    summary: "OpenAPI 3.1.0 specification scoped to the authenticated admin caller",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: null,
    responseSchema: jsonRecordSchema,
  },
  adminSchema: {
    summary: "Machine-discoverable admin capabilities, caller scopes, and operation JSON Schemas",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: null,
    responseSchema: jsonRecordSchema,
  },

  // ── Account ─────────────────────────────────────────────────────────────
  session: {
    summary: "Get the authenticated user session",
    tag: "Account",
    plane: "public",
    auth: "session",
    responseSchema: sessionPayloadSchema,
  },
  entitlement: {
    summary: "Get the caller's plan limits, subscription status, and credit balance",
    tag: "Account",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read", "credits", "ai", "files"],
    responseSchema: entitlementSchema,
  },
  deleteAccount: {
    summary: "Permanently delete the authenticated user account",
    tag: "Account",
    plane: "public",
    auth: "session",
    requestSchema: deleteAccountRequestSchema,
    responseSchema: z.object({ deleted: z.literal(true) }),
  },
  avatar: {
    summary: "Get the authenticated user's avatar metadata",
    tag: "Account",
    plane: "public",
    auth: "session",
    capability: "files",
    responseSchema: avatarResponseSchema,
  },
  updateAvatar: {
    summary: "Set or clear the authenticated user's avatar file",
    tag: "Account",
    plane: "public",
    auth: "session",
    capability: "files",
    requestSchema: avatarRequestSchema,
    responseSchema: avatarResponseSchema,
  },
  avatarImage: {
    summary: "Stream the authenticated user's avatar image binary",
    tag: "Account",
    plane: "public",
    auth: "session",
    capability: "files",
    querySchema: avatarImageQuerySchema,
    contentType: "application/octet-stream",
  },
  createKey: {
    summary: "Create a scoped user API key",
    description: "Returns the raw `sk_live_` secret once at creation time.",
    tag: "Account",
    plane: "public",
    auth: "session",
    capability: "apiKeys",
    requestSchema: createKeyRequestSchema,
    responseSchema: createKeyResponseSchema,
    responseStatus: 201,
  },
  listKeys: {
    summary: "List user API keys",
    tag: "Account",
    plane: "public",
    auth: "session",
    capability: "apiKeys",
    responseSchema: z.object({ keys: z.array(apiKeyRowSchema) }),
  },
  revokeKey: {
    summary: "Revoke a user API key by ID",
    tag: "Account",
    plane: "public",
    auth: "session",
    capability: "apiKeys",
    responseSchema: okSchema,
  },

  // ── Billing ─────────────────────────────────────────────────────────────
  products: {
    summary: "List enabled billing products",
    tag: "Billing",
    plane: "public",
    auth: "none",
    capability: "billing",
    responseSchema: z.object({ products: z.array(productSchema) }),
  },
  orders: {
    summary: "List billing orders for the authenticated user",
    tag: "Billing",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read"],
    capability: "billing",
    responseSchema: z.object({ orders: z.array(orderSchema) }),
  },
  order: {
    summary: "Get a single billing order by ID",
    tag: "Billing",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read"],
    capability: "billing",
    responseSchema: z.object({ order: orderSchema }),
  },
  checkout: {
    summary: "Create or resume a hosted checkout session",
    tag: "Billing",
    plane: "public",
    auth: "session",
    idempotencyHeader: true,
    capability: "billing",
    requestSchema: checkoutRequestSchema,
    responseSchema: checkoutResponseSchema,
  },
  billingPortal: {
    summary: "Create a customer billing portal session URL",
    tag: "Billing",
    plane: "public",
    auth: "session",
    capability: "billing",
    responseSchema: urlResponseSchema,
  },

  // ── Credits ─────────────────────────────────────────────────────────────
  ledger: {
    summary: "List credit ledger entries for the authenticated user",
    tag: "Credits",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read", "credits"],
    capability: "credits",
    responseSchema: z.object({ entries: z.array(ledgerEntrySchema) }),
  },
  creditLots: {
    summary: "List active credit lots and current balance",
    tag: "Credits",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read", "credits"],
    capability: "credits",
    responseSchema: creditLotsResponseSchema,
  },
  creditRedeem: {
    summary: "Redeem a promotional or voucher credit code",
    tag: "Credits",
    plane: "public",
    auth: "session",
    idempotencyHeader: true,
    capability: "credits",
    requestSchema: redeemCodeRequestSchema,
    responseSchema: redeemCodeResponseSchema,
  },
  creditRedemptions: {
    summary: "List credit redemption receipts for the authenticated user",
    tag: "Credits",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read", "credits"],
    capability: "credits",
    responseSchema: creditRedemptionsResponseSchema,
  },
  consumeCredit: {
    summary: "Consume credits for a paywalled action",
    tag: "Credits",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["credits"],
    idempotencyHeader: true,
    capability: "credits",
    responseSchema: z.object({ ok: z.literal(true), credits: z.number().int() }),
  },
  listUsage: {
    summary: "List credit usage events for the authenticated user",
    tag: "Credits",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read", "credits"],
    capability: "credits",
    responseSchema: z.object({ events: z.array(usageEventRowSchema) }),
  },

  // ── Files ───────────────────────────────────────────────────────────────
  uploadFile: {
    summary: "Upload a private file",
    tag: "Files",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["files"],
    capability: "files",
    contentType: "multipart/form-data",
    responseSchema: uploadResponseSchema,
    responseStatus: 201,
  },
  listFiles: {
    summary: "List private files with cursor pagination",
    tag: "Files",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read", "files"],
    capability: "files",
    querySchema: filePageQuerySchema,
    responseSchema: filePageSchema,
  },
  downloadFile: {
    summary: "Download a private file binary by ID",
    tag: "Files",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read", "files"],
    capability: "files",
    contentType: "application/octet-stream",
  },
  deleteFile: {
    summary: "Delete a private file by ID",
    tag: "Files",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["files"],
    capability: "files",
    responseSchema: okSchema,
  },

  // ── AI ──────────────────────────────────────────────────────────────────
  createGeneration: {
    summary: "Queue a durable AI generation task",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["ai"],
    idempotencyHeader: true,
    capability: "ai",
    requestSchema: generationRequestSchema,
    responseSchema: generationTaskSchema,
    responseStatus: 202,
  },
  listGenerations: {
    summary: "List recent AI generation tasks",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read", "ai"],
    capability: "ai",
    responseSchema: z.array(generationTaskSchema),
  },
  getGeneration: {
    summary: "Get an AI generation task by ID",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read", "ai"],
    capability: "ai",
    responseSchema: generationTaskSchema,
  },
  deleteGeneration: {
    summary: "Delete a finished AI generation task",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["ai"],
    capability: "ai",
    responseSchema: okSchema,
  },
  streamChat: {
    summary: "Stream a multi-turn AI chat completion via SSE",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["ai"],
    idempotencyHeader: true,
    capability: "ai",
    requestSchema: chatStreamRequestSchema,
    contentType: "text/event-stream",
  },
  aiSummarize: {
    summary: "Removed legacy synchronous AI summarize endpoint",
    description:
      "Removed legacy endpoint that always returns 410 Gone. Use POST /api/ai/tasks or POST /api/ai/chat/stream instead.",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    deprecated: true,
    requiredUserScopes: ["ai"],
    capability: "ai",
    requestSchema: z.object({ text: z.string().min(1) }),
    responseSchema: apiErrorSchema,
    responseStatus: 410,
  },
  aiTranslate: {
    summary: "Removed legacy synchronous AI translate endpoint",
    description:
      "Removed legacy endpoint that always returns 410 Gone. Use POST /api/ai/tasks or POST /api/ai/chat/stream instead.",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    deprecated: true,
    requiredUserScopes: ["ai"],
    capability: "ai",
    requestSchema: z.object({ text: z.string().min(1), targetLang: z.string().min(1) }),
    responseSchema: apiErrorSchema,
    responseStatus: 410,
  },
  aiChat: {
    summary: "Removed legacy synchronous AI chat endpoint",
    description:
      "Removed legacy endpoint that always returns 410 Gone. Use POST /api/ai/tasks or POST /api/ai/chat/stream instead.",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    deprecated: true,
    requiredUserScopes: ["ai"],
    capability: "ai",
    requestSchema: z.object({ text: z.string().min(1) }),
    responseSchema: apiErrorSchema,
    responseStatus: 410,
  },
  aiImage: {
    summary: "Removed legacy synchronous AI image endpoint",
    description:
      "Removed legacy endpoint that always returns 410 Gone. Use POST /api/ai/tasks or POST /api/ai/chat/stream instead.",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    deprecated: true,
    requiredUserScopes: ["ai"],
    capability: "ai",
    requestSchema: z.object({ text: z.string().min(1) }),
    responseSchema: apiErrorSchema,
    responseStatus: 410,
  },
  aiEditImage: {
    summary: "Removed legacy synchronous AI image edit endpoint",
    description:
      "Removed legacy endpoint that always returns 410 Gone. Use POST /api/ai/tasks or POST /api/ai/chat/stream instead.",
    tag: "AI",
    plane: "public",
    auth: "user_api_key",
    deprecated: true,
    requiredUserScopes: ["ai"],
    capability: "ai",
    requestSchema: z.object({ fileId: z.uuid(), text: z.string().min(1) }),
    responseSchema: apiErrorSchema,
    responseStatus: 410,
  },

  // ── Notifications ───────────────────────────────────────────────────────
  listNotifications: {
    summary: "List in-app notifications and unread count",
    tag: "Notifications",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read"],
    responseSchema: notificationListSchema,
  },
  markNotificationRead: {
    summary: "Mark a single notification as read",
    tag: "Notifications",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read"],
    responseSchema: okSchema,
  },
  markAllNotificationsRead: {
    summary: "Mark all notifications as read",
    tag: "Notifications",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read"],
    responseSchema: okSchema,
  },

  // ── Cache ───────────────────────────────────────────────────────────────
  cacheGet: {
    summary: "Read a value from the user-scoped KV cache",
    tag: "Cache",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read"],
    capability: "cache",
    responseSchema: cacheGetResponseSchema,
  },
  cachePut: {
    summary: "Write a value to the user-scoped KV cache",
    tag: "Cache",
    plane: "public",
    auth: "user_api_key",
    requiredUserScopes: ["read"],
    capability: "cache",
    requestSchema: cachePutRequestSchema,
    responseSchema: okSchema,
  },

  // ── Growth ──────────────────────────────────────────────────────────────
  waitlist: {
    summary: "Join the public waitlist",
    tag: "Growth",
    plane: "public",
    auth: "none",
    requestSchema: waitlistRequestSchema,
    responseSchema: okSchema,
  },
  newsletterSubscribe: {
    summary: "Subscribe an email address to the newsletter",
    tag: "Growth",
    plane: "public",
    auth: "none",
    capability: "newsletter",
    requestSchema: newsletterRequestSchema,
    responseSchema: newsletterResultSchema,
  },
  newsletterUnsubscribe: {
    summary: "Unsubscribe an email address from the newsletter",
    tag: "Growth",
    plane: "public",
    auth: "none",
    capability: "newsletter",
    requestSchema: newsletterRequestSchema,
    responseSchema: newsletterResultSchema,
  },
  analyticsPreferences: {
    summary: "Get the user's product analytics consent preference",
    tag: "Growth",
    plane: "public",
    auth: "session",
    responseSchema: jsonRecordSchema,
  },
  analyticsPreferenceUpdate: {
    summary: "Update the user's product analytics consent preference",
    tag: "Growth",
    plane: "public",
    auth: "session",
    requestSchema: analyticsPreferenceSchema,
    responseSchema: okSchema,
  },
  analyticsHandoff: {
    summary: "Create or redeem a cross-origin analytics attribution handoff token",
    tag: "Growth",
    plane: "public",
    auth: "none",
    requestSchema: analyticsHandoffSchema,
    responseSchema: jsonRecordSchema,
  },

  // ── Webhooks ────────────────────────────────────────────────────────────
  stripeWebhook: {
    summary: "Stripe payment webhook receiver",
    tag: "Webhooks",
    plane: "public",
    auth: "webhook",
    capability: "billing",
    responseSchema: okSchema,
  },
  creemWebhook: {
    summary: "Creem MoR payment webhook receiver",
    tag: "Webhooks",
    plane: "public",
    auth: "webhook",
    capability: "billing",
    responseSchema: okSchema,
  },
  alipayWebhook: {
    summary: "Alipay OpenAPI V3 payment webhook receiver",
    tag: "Webhooks",
    plane: "public",
    auth: "webhook",
    capability: "billing",
    responseSchema: okSchema,
  },
  wechatWebhook: {
    summary: "WeChat Pay API V3 payment webhook receiver",
    tag: "Webhooks",
    plane: "public",
    auth: "webhook",
    capability: "billing",
    responseSchema: okSchema,
  },

  // ── Admin Overview ──────────────────────────────────────────────────────
  adminOverview: {
    summary: "Read windowed admin overview KPIs",
    tag: "Admin Overview",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "overview",
    querySchema: adminOverviewQuerySchema,
    responseSchema: adminOverviewResponseSchema,
  },

  // ── Admin Reports ───────────────────────────────────────────────────────
  adminReports: {
    summary: "List enabled operational reports available to the caller",
    tag: "Admin Reports",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: null,
    responseSchema: reportList,
  },
  adminReport: {
    summary: "Query filtered, paginated rows from an operational report",
    tag: "Admin Reports",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: null,
    querySchema: reportQuery,
    responseSchema: reportPage,
  },
  adminReportExport: {
    summary: "Export bounded CSV or JSON rows for an operational report",
    tag: "Admin Reports",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "export",
    querySchema: reportExportQuery,
    contentType: "text/csv",
  },

  // ── Admin Users ─────────────────────────────────────────────────────────
  adminUsers: {
    summary: "Search and paginate user accounts",
    tag: "Admin Users",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "users:read",
    querySchema: adminUsersQuerySchema,
    responseSchema: adminUsersPageSchema,
  },
  adminUser: {
    summary: "Get detailed information for a single user",
    tag: "Admin Users",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "users:read",
    responseSchema: z.object({ user: adminUserRowSchema }),
  },
  adminUserAction: {
    summary: "Perform an administrative user action (ban, unban, revoke sessions, or set role)",
    description:
      "Role changes are human-session only; ban/unban/revoke via API key queue an L3 approval.",
    tag: "Admin Users",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "users:write",
    idempotencyHeader: true,
    requestSchema: adminUserActionSchema,
    responseSchema: jsonRecordSchema,
  },

  // ── Admin Credits ───────────────────────────────────────────────────────
  adminCreditsAdjust: {
    summary: "Grant or debit user credits with audit logging",
    description:
      "API/MCP callers queue an L3 approval request (202); human full admins execute directly.",
    tag: "Admin Credits",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "credits:adjust",
    idempotencyHeader: true,
    capability: "credits",
    requestSchema: adminCreditAdjustSchema,
    responseSchema: adminCreditAdjustResultSchema,
  },
  adminRedemptionCodes: {
    summary: "List credit redemption codes",
    tag: "Admin Credits",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "redemptions:read",
    capability: "credits",
    responseSchema: z.object({
      codes: z.array(adminRedemptionCodeSchema),
      next: z.string().nullable(),
    }),
  },
  adminRedemptionCodeCreate: {
    summary: "Create a bounded credit redemption code",
    tag: "Admin Credits",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "redemptions:write",
    idempotencyHeader: true,
    capability: "credits",
    requestSchema: adminCreateRedemptionCodeSchema,
    responseSchema: z.object({ code: z.string(), record: adminRedemptionCodeSchema }),
    responseStatus: 201,
  },
  adminRedemptionCodeRevoke: {
    summary: "Revoke an active credit redemption code",
    tag: "Admin Credits",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "redemptions:write",
    idempotencyHeader: true,
    capability: "credits",
    requestSchema: adminRevokeRedemptionCodeSchema,
    responseSchema: okSchema,
  },

  // ── Admin Operations ────────────────────────────────────────────────────
  paymentAlerts: {
    summary: "List failed payment alerts",
    tag: "Admin Operations",
    plane: "admin",
    auth: "admin_session",
    requiredAdminScope: null,
    humanOnly: true,
    capability: "billing",
    responseSchema: z.object({ entries: z.array(paymentAlertPublicSchema) }),
  },
  paymentAlertRetry: {
    summary: "Retry a failed payment alert",
    tag: "Admin Operations",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "ops:retry",
    idempotencyHeader: true,
    capability: "billing",
    requestSchema: paymentAlertRetrySchema,
    responseSchema: okSchema,
  },
  retryJob: {
    summary: "Retry a failed mail outbox job",
    tag: "Admin Operations",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "ops:retry",
    idempotencyHeader: true,
    requestSchema: retryJobRequestSchema,
    responseSchema: retryJobResponseSchema,
  },
  newsletterSyncList: {
    summary: "List failed newsletter synchronization records",
    tag: "Admin Operations",
    plane: "admin",
    auth: "admin_session",
    requiredAdminScope: null,
    humanOnly: true,
    capability: "newsletter",
    responseSchema: z.object({ entries: z.array(newsletterSyncRowSchema) }),
  },
  newsletterSyncRetry: {
    summary: "Retry a failed newsletter synchronization record",
    tag: "Admin Operations",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "ops:retry",
    idempotencyHeader: true,
    capability: "newsletter",
    requestSchema: newsletterRetrySchema,
    responseSchema: okSchema,
  },
  cleanupFiles: {
    summary: "Sweep orphaned or stale storage objects",
    tag: "Admin Operations",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "ops:retry",
    idempotencyHeader: true,
    capability: "files",
    requestSchema: fileCleanupRequestSchema,
    responseSchema: fileCleanupResponseSchema,
  },
  adminNotificationsSend: {
    summary: "Send an in-app notification to a target user",
    tag: "Admin Operations",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "notifications:write",
    idempotencyHeader: true,
    requestSchema: adminNotificationSendSchema,
    responseSchema: okSchema,
  },

  // ── Admin Governance ────────────────────────────────────────────────────
  adminSettingsList: {
    summary: "List allowlisted dynamic operational settings",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "settings:read",
    responseSchema: z.object({ settings: z.array(appSettingRecordSchema) }),
  },
  adminSettingUpdate: {
    summary: "Update an allowlisted dynamic operational setting",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "settings:write",
    idempotencyHeader: true,
    requestSchema: adminSettingUpdateSchema,
    responseSchema: z.object({ ok: z.literal(true), setting: appSettingRecordSchema }),
  },
  adminApprovalsList: {
    summary: "List L3 approval requests",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "approvals:read",
    querySchema: adminApprovalListQuerySchema,
    responseSchema: z.object({
      approvals: z.array(adminApprovalRecordSchema),
      next: z.string().nullable(),
    }),
  },
  adminApprovalGet: {
    summary: "Get a single L3 approval request by ID",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_key",
    requiredAdminScope: "approvals:read",
    responseSchema: z.object({ approval: adminApprovalRecordSchema }),
  },
  adminApprovalApprove: {
    summary: "Approve and atomically execute a pending L3 approval request",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_session",
    requiredAdminScope: null,
    humanOnly: true,
    requestSchema: adminApprovalApproveSchema,
    responseSchema: z.object({
      ok: z.literal(true),
      approval: adminApprovalRecordSchema,
      result: jsonRecordSchema,
    }),
  },
  adminApprovalReject: {
    summary: "Reject a pending L3 approval request",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_session",
    requiredAdminScope: null,
    humanOnly: true,
    requestSchema: adminApprovalRejectSchema,
    responseSchema: z.object({ ok: z.literal(true), approval: adminApprovalRecordSchema }),
  },
  adminKeys: {
    summary: "List admin API keys",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_session",
    requiredAdminScope: null,
    humanOnly: true,
    responseSchema: keyList,
  },
  adminKeyCreate: {
    summary: "Create a scoped admin API key",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_session",
    requiredAdminScope: null,
    humanOnly: true,
    requestSchema: keyRequest,
    responseSchema: keyCreated,
    responseStatus: 201,
  },
  adminKeyRevoke: {
    summary: "Revoke an admin API key",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_session",
    requiredAdminScope: null,
    humanOnly: true,
    requestSchema: revokeKey,
    responseSchema: okSchema,
  },
  adminMcp: {
    summary: "Admin JSON-RPC MCP endpoint for scoped machine keys",
    tag: "Admin Governance",
    plane: "admin",
    auth: "admin_bearer",
    requiredAdminScope: null,
    requestSchema: jsonRecordSchema,
    responseSchema: jsonRecordSchema,
  },
};

export const OPENAPI_ROUTE_KEYS = Object.keys(API_ROUTE_SPECS) as (keyof typeof API_ROUTES)[];

function stripSchemaKey(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripSchemaKey);
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      if (k === "$schema") continue;
      cleaned[k] = stripSchemaKey(v);
    }
    return cleaned;
  }
  return value;
}

export function toOpenApiSchema(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema, { unrepresentable: "any" });
  return stripSchemaKey(raw) as Record<string, unknown>;
}

function toOpenApiPath(rawPath: string): { path: string; pathParams: string[] } {
  const withoutQuery = rawPath.split("?")[0]!;
  const pathParams: string[] = [];
  const converted = withoutQuery.replace(/:([A-Za-z0-9_]+)/g, (_match, name: string) => {
    pathParams.push(name);
    return `{${name}}`;
  });
  return { path: converted, pathParams };
}

function buildQueryParameters(querySchema: z.ZodType): Record<string, unknown>[] {
  const jsonSchema = toOpenApiSchema(querySchema);
  const properties = jsonSchema.properties as Record<string, Record<string, unknown>> | undefined;
  if (!properties) return [];
  const requiredSet = new Set(
    Array.isArray(jsonSchema.required) ? (jsonSchema.required as string[]) : [],
  );
  return Object.entries(properties).map(([name, propSchema]) => {
    const { description, ...schemaWithoutDescription } = propSchema;
    const param: Record<string, unknown> = {
      name,
      in: "query",
      required: requiredSet.has(name),
      schema: schemaWithoutDescription,
    };
    if (typeof description === "string" && description.length > 0) {
      param.description = description;
    }
    return param;
  });
}

function buildSecurity(auth: RouteAuth, plane: RoutePlane): Record<string, string[]>[] | undefined {
  switch (auth) {
    case "none":
    case "webhook":
      return undefined;
    case "session":
      return [{ cookieAuth: [] }];
    case "user_api_key":
      return [{ cookieAuth: [] }, { bearerUserKey: [] }];
    case "user_bearer":
      return [{ bearerUserKey: [] }];
    case "ops_token":
      return [{ opsToken: [] }];
    case "admin_session":
      return [{ cookieAuth: [] }];
    case "admin_key":
      return plane === "admin"
        ? [{ cookieAuth: [] }, { bearerAdminKey: [] }]
        : [{ bearerAdminKey: [] }];
    case "admin_bearer":
      return [{ bearerAdminKey: [] }];
  }
}

function resolveRouteCapability(rawPath: string, spec: RouteOpenApiMeta): Capability | null {
  if (spec.capability !== undefined) return spec.capability;
  return apiCapability(rawPath.split("?")[0]!);
}

function buildOperation(
  key: keyof typeof API_ROUTES,
  spec: RouteOpenApiMeta,
  pathParams: string[],
  options: { reportEnum?: Report[] } = {},
): Record<string, unknown> {
  const parameters: Record<string, unknown>[] = [];

  for (const paramName of pathParams) {
    let paramSchema: Record<string, unknown> = { type: "string" };
    if (
      (key === "adminReport" || key === "adminReportExport") &&
      paramName === "name" &&
      options.reportEnum
    ) {
      paramSchema = { type: "string", enum: options.reportEnum };
    } else if (key === "adminSettingUpdate" && paramName === "key") {
      paramSchema = { type: "string", enum: [...appSettingKeys] };
    }
    parameters.push({
      name: paramName,
      in: "path",
      required: true,
      schema: paramSchema,
    });
  }

  if (spec.querySchema) {
    parameters.push(...buildQueryParameters(spec.querySchema));
  }

  if (spec.idempotencyHeader) {
    parameters.push({
      name: "Idempotency-Key",
      in: "header",
      required: false,
      description:
        "Idempotency key for safe retries (required for API/MCP key callers on admin mutations).",
      schema: { type: "string" },
    });
  }

  const operation: Record<string, unknown> = {
    operationId: key,
    summary: spec.summary,
    tags: [spec.tag],
  };

  if (spec.deprecated) {
    operation.deprecated = true;
  }
  if (spec.description) {
    operation.description = spec.description;
  }
  if (parameters.length > 0) {
    operation.parameters = parameters;
  }

  const security = buildSecurity(spec.auth, spec.plane);
  if (security) {
    operation.security = security;
  }

  if (spec.requiredUserScopes && spec.requiredUserScopes.length > 0) {
    operation["x-required-user-scopes"] = spec.requiredUserScopes;
  }
  if (spec.requiredAdminScope) {
    operation["x-required-admin-scope"] = spec.requiredAdminScope;
  }
  if (spec.humanOnly) {
    operation["x-human-only"] = true;
  }

  if (spec.contentType === "multipart/form-data") {
    operation.requestBody = {
      required: true,
      content: {
        "multipart/form-data": {
          schema: {
            type: "object",
            properties: {
              file: { type: "string", format: "binary" },
            },
            required: ["file"],
          },
        },
      },
    };
  } else if (spec.requestSchema) {
    operation.requestBody = {
      required: true,
      content: {
        "application/json": {
          schema: toOpenApiSchema(spec.requestSchema),
        },
      },
    };
  }

  const statusCode = String(spec.responseStatus ?? 200);
  const responseContentType =
    spec.contentType && spec.contentType !== "multipart/form-data"
      ? spec.contentType
      : "application/json";

  const responseContent: Record<string, unknown> = {};
  if (responseContentType === "application/json") {
    responseContent["application/json"] = {
      schema: spec.responseSchema ? toOpenApiSchema(spec.responseSchema) : { type: "object" },
    };
  } else if (responseContentType === "text/event-stream") {
    responseContent["text/event-stream"] = {
      schema: { type: "string" },
    };
  } else if (responseContentType === "text/csv") {
    responseContent["text/csv"] = {
      schema: { type: "string" },
    };
    responseContent["application/json"] = {
      schema: toOpenApiSchema(reportPage),
    };
  } else {
    responseContent[responseContentType] = {
      schema: { type: "string", format: "binary" },
    };
  }

  const errorSchema = toOpenApiSchema(apiErrorSchema);
  const responses: Record<string, unknown> = {
    [statusCode]: {
      description: statusCode === "410" ? "Gone" : "Success",
      content: responseContent,
    },
    "400": {
      description: "Bad request",
      content: { "application/json": { schema: errorSchema } },
    },
  };
  if (spec.auth !== "none") {
    responses["401"] = {
      description: "Unauthorized",
      content: { "application/json": { schema: errorSchema } },
    };
    responses["403"] = {
      description: "Forbidden",
      content: { "application/json": { schema: errorSchema } },
    };
  }
  operation.responses = responses;

  return operation;
}

export interface OpenApiDocument {
  openapi: "3.1.0";
  info: {
    title: string;
    version: string;
    description: string;
  };
  servers: { url: string }[];
  tags: { name: string }[];
  components: {
    securitySchemes: Record<string, Record<string, unknown>>;
  };
  paths: Record<string, Record<string, Record<string, unknown>>>;
}

export function buildPublicOpenApi(input: {
  origin: string;
  capabilities: Capabilities;
}): OpenApiDocument {
  const paths: Record<string, Record<string, Record<string, unknown>>> = {};
  const tagSet = new Set<string>();

  for (const key of OPENAPI_ROUTE_KEYS) {
    const spec = API_ROUTE_SPECS[key];
    if (spec.plane !== "public") continue;

    const route = API_ROUTES[key];
    const cap = resolveRouteCapability(route.path, spec);
    if (cap && !input.capabilities[cap]) continue;

    const { path, pathParams } = toOpenApiPath(route.path);
    const method = route.method.toLowerCase();
    paths[path] ??= {};
    paths[path][method] = buildOperation(key, spec, pathParams);
    tagSet.add(spec.tag);
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Sextant Public & User API",
      version: "1.0.0",
      description:
        "Machine-readable OpenAPI 3.1.0 contract for public, session, and scoped sk_live_* user API endpoints.",
    },
    servers: [{ url: input.origin }],
    tags: [...tagSet].map((name) => ({ name })),
    components: {
      securitySchemes: {
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "better-auth.session_token",
          description: "Browser session cookie managed by Better Auth.",
        },
        bearerUserKey: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "sk_live_*",
          description: "User-generated scoped API key (Authorization: Bearer sk_live_...).",
        },
        opsToken: {
          type: "http",
          scheme: "bearer",
          description: "Operational probe token for health and readiness checks.",
        },
      },
    },
    paths,
  };
}

export function buildAdminOpenApi(input: {
  origin: string;
  capabilities: Capabilities;
  isFullSession: boolean;
  allowedReports: Report[];
  allowedScopes: AdminKeyScope[];
  includeMcp?: boolean;
}): OpenApiDocument {
  const paths: Record<string, Record<string, Record<string, unknown>>> = {};
  const tagSet = new Set<string>();
  const enabledReports = visibleReports(input.capabilities, input.allowedReports);
  const scopeSet = new Set<AdminKeyScope>(input.allowedScopes);

  for (const key of OPENAPI_ROUTE_KEYS) {
    const spec = API_ROUTE_SPECS[key];
    if (spec.plane !== "admin") continue;

    const route = API_ROUTES[key];
    const cap = resolveRouteCapability(route.path, spec);
    if (cap && !input.capabilities[cap]) continue;

    if (!input.isFullSession) {
      if (spec.humanOnly) continue;
      if (key === "openapiAdmin" || key === "adminSchema") {
        // Always visible to any authenticated admin caller.
      } else if (key === "adminMcp") {
        if (!input.includeMcp) continue;
      } else if (key === "adminReports" || key === "adminReport") {
        if (enabledReports.length === 0) continue;
      } else if (key === "adminReportExport") {
        if (enabledReports.length === 0 || !scopeSet.has("export")) continue;
      } else if (!spec.requiredAdminScope || !scopeSet.has(spec.requiredAdminScope)) {
        continue;
      }
    }

    const { path, pathParams } = toOpenApiPath(route.path);
    const method = route.method.toLowerCase();
    paths[path] ??= {};
    paths[path][method] = buildOperation(key, spec, pathParams, {
      reportEnum: enabledReports,
    });
    tagSet.add(spec.tag);
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Sextant Admin Control Plane API",
      version: "1.0.0",
      description:
        "Role- and scope-filtered OpenAPI 3.1.0 contract for administrative operations and reporting.",
    },
    servers: [{ url: input.origin }],
    tags: [...tagSet].map((name) => ({ name })),
    components: {
      securitySchemes: {
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "better-auth.session_token",
          description: "Human administrator browser session cookie.",
        },
        bearerAdminKey: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "sk_admin_*",
          description: "Scoped admin machine key (Authorization: Bearer sk_admin_...).",
        },
      },
    },
    paths,
  };
}
