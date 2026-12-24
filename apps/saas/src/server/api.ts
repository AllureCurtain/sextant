import { adminRoles } from "../lib/admin-contract";
export {
  adminApprovalApproveSchema,
  adminApprovalListQuerySchema,
  adminApprovalRecordSchema,
  adminApprovalRejectSchema,
  adminApprovalStatusSchema,
  adminCreditAdjustResultSchema,
  adminCreditAdjustSchema,
  adminKeyScope,
  adminKeyScopes,
  adminNotificationSendSchema,
  adminOverviewQuerySchema,
  adminOverviewResponseSchema,
  adminPendingApprovalResponseSchema,
  adminSettingUpdateSchema,
  appSettingDefaults,
  appSettingKeySchema,
  appSettingKeys,
  appSettingRecordSchema,
  appSettingSchemas,
  reportExportQuery,
  type AdminApprovalRecord,
  type AdminCreditAdjustInput,
  type AdminKeyScope,
  type AdminNotificationSendInput,
  type AdminOverviewResponse,
  type AppSettingKey,
  type AppSettingRecord,
} from "../lib/admin-contract";
import { chatConfigSchema } from "../lib/chat-config";
export {
  fileFolderSchema,
  filePageQuerySchema,
  filePolicySchema,
  filePageSchema,
} from "../lib/file-contract";
import { z } from "zod";
import { enabledProduct } from "../config/products";
import { IMAGE_MODEL_VALUES, EDIT_STYLE_VALUES } from "../lib/ai-image";

import { searchProviderSchema } from "../lib/ai-search";
import { translationLanguageSchema, sourceLanguageSchema } from "../lib/ai-translation";
import { speechTextLimit, speechVoiceSchema } from "../lib/ai-speech";

import { CAPTION_STYLE_VALUES } from "../lib/ai-caption";

/**
 * API contract for the SaaS app's own JSON and SSE endpoints (auth lives under
 * `/api/auth/*` and is owned by Better Auth; payment webhooks verify raw bodies).
 * Zod schemas come first; handlers validate against them. No undocumented endpoint.
 */

export const deleteAccountRequestSchema = z.strictObject({
  confirmation: z.literal("DELETE"),
  password: z.string().min(8).max(256).optional(),
});

export const avatarRequestSchema = z.strictObject({ fileId: z.uuid().nullable() });
export const avatarResponseSchema = z.object({
  fileId: z.uuid().nullable(),
  url: z.string().nullable(),
});
export type AvatarResponse = z.infer<typeof avatarResponseSchema>;

// Opt-in product analytics. These endpoints never authorize product access.
export const analyticsPreferenceSchema = z.strictObject({
  granted: z.boolean(),
  campaign: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(100)
    .nullable()
    .optional(),
});
export const analyticsHandoffSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    anonymousId: z.uuid(),
    campaign: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(100),
  }),
  z.strictObject({ action: z.literal("redeem"), token: z.string().min(20).max(1500) }),
]);

// ── Schemas ───────────────────────────────────────────────────────────────

export const publicUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.string().nullable().optional(),
  image: z.string().nullable().optional(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

export const planLimitsSchema = z.object({
  apiKeys: z.number().int().nonnegative(),
  storageBytes: z.number().int().nonnegative(),
  storageFiles: z.number().int().nonnegative(),
});
export const entitlementSchema = z.object({
  limits: planLimitsSchema,
  plan: z.string().nullable(),
  status: z.string(),
  credits: z.number().int(),
  creditDebt: z.number().int().nonnegative(),
  stripeCustomerId: z.string().nullable(),
});
export type Entitlement = z.infer<typeof entitlementSchema>;

export const sessionPayloadSchema = z.object({
  user: publicUserSchema,
  isAdmin: z.boolean(),
});
export type SessionPayload = z.infer<typeof sessionPayloadSchema>;

// Subscription requests resume one pending order; every supplied UUID stays bound
// to that order. Closed/expired checkout and existing subscriptions return 409.
export const checkoutRequestSchema = z.strictObject({
  productCode: z.string().refine(enabledProduct, "Unknown or retired product"),
});
export const idempotencyKeySchema = z.uuid();
export type CheckoutRequest = z.infer<typeof checkoutRequestSchema>;

/** Only explicit expiry permits a client to replace its retained request key. */
export const checkoutConflictSchema = z.object({
  error: z.string(),
  retryWithNewKey: z.boolean(),
});
export type CheckoutConflictResponse = z.infer<typeof checkoutConflictSchema>;

export const checkoutResponseSchema = z.object({
  url: z.string().min(1),
  orderId: z.string(),
});
export type CheckoutResponse = z.infer<typeof checkoutResponseSchema>;

export const productSchema = z.object({
  code: z.string(),
  planId: z.string().nullable(),
  interval: z.enum(["month", "year"]).nullable(),
  name: z.string(),
  amountCents: z.number().int().positive(),
  currency: z.string(),
  mode: z.enum(["payment", "subscription"]),
  credits: z.number().int().nonnegative(),
  available: z.boolean(),
});
export const orderSchema = z.object({
  id: z.string(),
  productCode: z.string(),
  productName: z.string(),
  planId: z.string().nullable(),
  interval: z.enum(["month", "year"]).nullable(),
  amountCents: z.number().int(),
  currency: z.string(),
  credits: z.number().int(),
  status: z.enum([
    "creating",
    "pending",
    "paid",
    "failed",
    "expired",
    "partially_refunded",
    "refunded",
  ]),
  createdAt: z.number().int(),
});
export type BillingOrder = z.infer<typeof orderSchema>;
export const ledgerEntrySchema = z.object({
  id: z.string(),
  amount: z.number().int(),
  kind: z.string(),
  orderId: z.string().nullable(),
  action: z.string().nullable(),
  balanceAfter: z.number().int(),
  debtAfter: z.number().int(),
  createdAt: z.number().int(),
});
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;

export const creditLotSchema = z.object({
  id: z.string(),
  sourceKind: z.string(),
  orderId: z.string().nullable(),
  paymentId: z.string().nullable(),
  initialAmount: z.number().int(),
  remainingAmount: z.number().int(),
  expiredAmount: z.number().int(),
  expiresAt: z.number().int().nullable(),
  createdAt: z.number().int(),
});
export type CreditLot = z.infer<typeof creditLotSchema>;

export const creditLotsResponseSchema = z.object({
  credits: z.number().int(),
  creditDebt: z.number().int().nonnegative(),
  lots: z.array(creditLotSchema),
});
export type CreditLotsResponse = z.infer<typeof creditLotsResponseSchema>;

export const redeemCodeRequestSchema = z.strictObject({
  code: z.string().trim().min(6).max(64),
});
export type RedeemCodeRequest = z.infer<typeof redeemCodeRequestSchema>;

export const creditRedemptionReceiptSchema = z.object({
  id: z.string(),
  codeId: z.string(),
  codeName: z.string(),
  ledgerId: z.string(),
  grantId: z.string(),
  credits: z.number().int().positive(),
  lotExpiresAt: z.number().int().nullable(),
  createdAt: z.number().int(),
});
export type CreditRedemptionReceipt = z.infer<typeof creditRedemptionReceiptSchema>;

export const redeemCodeResponseSchema = z.object({
  ok: z.literal(true),
  replayed: z.boolean(),
  credits: z.number().int(),
  receipt: creditRedemptionReceiptSchema,
});
export type RedeemCodeResponse = z.infer<typeof redeemCodeResponseSchema>;

export const creditRedemptionsResponseSchema = z.object({
  redemptions: z.array(creditRedemptionReceiptSchema),
});
export type CreditRedemptionsResponse = z.infer<typeof creditRedemptionsResponseSchema>;

export const adminCreateRedemptionCodeSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(64),
    credits: z.number().int().min(1).max(1_000_000),
    maxTotalClaims: z.number().int().min(1).max(100_000),
    maxPerUser: z.number().int().min(1).max(100),
    lotTtlDays: z.number().int().min(1).max(3650).nullable().optional(),
    expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
  })
  .refine((v) => v.maxPerUser <= v.maxTotalClaims, {
    message: "maxPerUser cannot exceed maxTotalClaims",
  });
export type AdminCreateRedemptionCode = z.infer<typeof adminCreateRedemptionCodeSchema>;

export const adminRevokeRedemptionCodeSchema = z.strictObject({
  id: z.uuid(),
});
export type AdminRevokeRedemptionCode = z.infer<typeof adminRevokeRedemptionCodeSchema>;

export const adminRedemptionCodeSchema = z.object({
  id: z.string(),
  name: z.string(),
  credits: z.number().int().positive(),
  maxTotalClaims: z.number().int().positive(),
  maxPerUser: z.number().int().positive(),
  claimedCount: z.number().int().nonnegative(),
  lotTtlDays: z.number().int().positive().nullable(),
  expiresAt: z.number().int().nullable(),
  revokedAt: z.number().int().nullable(),
  createdBy: z.string().nullable(),
  createdAt: z.number().int(),
});
export type AdminRedemptionCode = z.infer<typeof adminRedemptionCodeSchema>;

export const userApiScopes = ["read", "ai", "files", "credits"] as const;
export type UserApiScope = (typeof userApiScopes)[number];
export const userApiScopeSchema = z.enum(userApiScopes);

// Creation returns 409 when the current plan has no remaining active-key slots.
export const createKeyRequestSchema = z.object({
  name: z.string().min(1).max(64),
  scopes: z.array(userApiScopeSchema).min(1).max(userApiScopes.length).nullable().optional(),
});
export type CreateKeyRequest = z.infer<typeof createKeyRequestSchema>;

/** Returned once at creation — the only time the raw key is ever exposed. */
export const createKeyResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  key: z.string(),
  prefix: z.string(),
  scopes: z.array(userApiScopeSchema).nullable().optional(),
  createdAt: z.number(),
});
export type CreateKeyResponse = z.infer<typeof createKeyResponseSchema>;

export const apiKeyRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  prefix: z.string(),
  scopes: z.array(userApiScopeSchema).nullable().optional(),
  lastUsedAt: z.number().nullable(),
  createdAt: z.number(),
  revokedAt: z.number().nullable(),
});
export type ApiKeyRow = z.infer<typeof apiKeyRowSchema>;

export const usageEventRowSchema = z.object({
  id: z.string(),
  action: z.string(),
  creditsUsed: z.number().int(),
  metadata: z.string().nullable(),
  createdAt: z.number(),
});
export type UsageEventRow = z.infer<typeof usageEventRowSchema>;

export const adminUserRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.string().nullable(),
  banned: z.boolean(),
  banReason: z.string().nullable(),
  banExpires: z.number().nullable(),
  emailVerified: z.boolean(),
  deletionStartedAt: z.number().nullable(),
  plan: z.string().nullable(),
  credits: z.number().int(),
  createdAt: z.number(),
});
export type AdminUserRow = z.infer<typeof adminUserRowSchema>;

export const adminUsersQuerySchema = z.strictObject({
  q: z.string().trim().max(100).default(""),
  role: z.enum(["all", "admin", "user"]).default("all"),
  status: z.enum(["all", "active", "banned"]).default("all"),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;
export const adminUsersPageSchema = z.object({
  users: z.array(adminUserRowSchema),
  hasMore: z.boolean(),
});
export type AdminUsersPage = z.infer<typeof adminUsersPageSchema>;
export const adminUserActionSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("set-role"),
    role: z.enum(adminRoles),
    confirmation: z.literal("CONFIRM"),
  }),
  z.strictObject({
    action: z.literal("ban"),
    reason: z
      .string()
      .trim()
      .min(1)
      .max(240)
      .refine((value) =>
        [...value].every((letter) => letter.charCodeAt(0) >= 32 && letter.charCodeAt(0) !== 127),
      ),
    expiresInDays: z.number().int().min(1).max(365).nullable(),
    confirmation: z.literal("CONFIRM"),
  }),
  z.strictObject({ action: z.literal("unban"), confirmation: z.literal("CONFIRM") }),
  z.strictObject({ action: z.literal("revoke-sessions"), confirmation: z.literal("CONFIRM") }),
]);
export type AdminUserAction = z.infer<typeof adminUserActionSchema>;

export const apiErrorSchema = z.object({
  error: z.string(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const healthSchema = z.object({
  environment: z.string(),
  revision: z.string(),
  bindings: z.object({ database: z.boolean(), files: z.boolean(), cache: z.boolean() }),
});

export const readinessSchema = z.object({
  features: z.object({
    ai: z.enum(["disabled", "configured", "unconfigured"]),
    billing: z.enum(["disabled", "configured", "unconfigured"]),
  }),
  capabilities: z.record(z.string(), z.boolean()),
  ready: z.boolean(),
  revision: z.string(),
  checks: z.object({
    jobs: z.enum(["ok", "failed"]),
    database: z.enum(["ok", "failed", "timeout"]),
    files: z.enum(["ok", "failed", "timeout"]),
    cache: z.enum(["ok", "failed", "timeout"]),
  }),
});
export const retryJobRequestSchema = z.strictObject({});
export const retryJobResponseSchema = z.object({ status: z.literal("queued") });

/** Billing availability requires the selected provider (Stripe or Creem), API mode/key and webhook
 * signing-secret configuration. Incomplete configuration returns 503 before any order/provider write. */
export const appConfigSchema = z.object({
  googleOAuth: z.boolean(),
  githubOAuth: z.boolean(),
  stripe: z.boolean(),
  paymentProvider: z.enum(["stripe", "creem", "alipay", "wechat"]).nullable().optional(),
  paymentMode: z.enum(["test", "live"]).nullable().default(null),
  resend: z.boolean(),
  crisp: z.string().nullable(),
  chat: chatConfigSchema.default({ provider: "none" }),
  prices: z.record(z.string(), z.string().nullable()),
});

export const waitlistRequestSchema = z.object({
  email: z.email(),
  source: z.string().max(64).optional(),
});

export const cacheKeySchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_.:-]+$/);
export const cachePutRequestSchema = z.strictObject({
  value: z
    .string()
    .max(65_536)
    .refine((value) => new TextEncoder().encode(value).byteLength <= 65_536),
});
export const cacheGetResponseSchema = z.object({ value: z.string().nullable() });

// Multipart upload contract: exactly one file, 10 MiB maximum, bounded metadata.
export const uploadMetadataSchema = z.strictObject({
  name: z
    .string()
    .min(1)
    .max(255)
    .refine((value) =>
      [...value].every((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127),
    ),
  contentType: z
    .string()
    .max(127)
    .regex(/^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+$/),
  sizeBytes: z
    .number()
    .int()
    .min(0)
    .max(10 * 1024 * 1024),
});
export const fileCleanupRequestSchema = z.strictObject({ cursor: z.string().max(2048).optional() });
export const fileCleanupResponseSchema = z.object({
  removed: z.number().int(),
  failed: z.number().int(),
  cursor: z.string().nullable(),
});
export const uploadResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  sizeBytes: z.number().int(),
});

// ── Notifications ─────────────────────────────────────────────────────────

export const notificationRowSchema = z.object({
  id: z.string(),
  type: z.enum(["info", "success", "warning", "billing", "system"]),
  title: z.string(),
  body: z.string().nullable(),
  readAt: z.number().nullable(),
  createdAt: z.number(),
});
export type NotificationRow = z.infer<typeof notificationRowSchema>;

export const notificationListSchema = z.object({
  notifications: z.array(notificationRowSchema),
  unreadCount: z.number().int(),
});
export type NotificationList = z.infer<typeof notificationListSchema>;

// Multi-turn SSE streaming chat messages (reserves 1 credit via generation_task triggers).
export const chatStreamMessageSchema = z.strictObject({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(8000),
});
export type ChatStreamMessage = z.infer<typeof chatStreamMessageSchema>;

export const chatPersonaSchema = z.enum(["general", "architect", "product", "custom"]);
export type ChatPersona = z.infer<typeof chatPersonaSchema>;

export const chatStreamRequestSchema = z
  .strictObject({
    messages: z.array(chatStreamMessageSchema).min(1).max(24),
    persona: chatPersonaSchema.optional(),
    systemPrompt: z.string().trim().max(2000).optional(),
  })
  .refine((val) => val.messages.at(-1)?.role === "user", {
    message: "The latest conversation message must come from the user",
  })
  .refine((val) => val.messages.reduce((sum, m) => sum + m.content.length, 0) <= 16000, {
    message: "Conversation context exceeds 16,000 characters; clear or shorten earlier turns",
  });
export type ChatStreamRequest = z.infer<typeof chatStreamRequestSchema>;

// Durable generation jobs cost one reserved credit; terminal failure releases it.
export const generationKindSchema = z.enum([
  "summarize",
  "translate",
  "chat",
  "image",
  "taglines",
  "decision",
  "speech",

  "caption",
  "edit-image",

  "search",
]);
export const generationRequestSchema = z
  .strictObject({
    kind: generationKindSchema,
    text: z.string().trim().min(1).max(16000),
    voice: speechVoiceSchema.optional(),

    fileId: z.uuid().optional(),
    imageModel: z.enum(IMAGE_MODEL_VALUES).optional(),
    editStyle: z.enum(EDIT_STYLE_VALUES).optional(),
    captionStyle: z.enum(CAPTION_STYLE_VALUES).optional(),

    searchProvider: searchProviderSchema.optional(),
    decisionModel: z.enum(["clef", "clef-flash"]).optional(),
    targetLang: translationLanguageSchema.optional(),
    sourceLang: sourceLanguageSchema.optional(),
  })
  .refine((value) => value.kind !== "image" || value.text.length <= 1000, {
    message: "Image prompt is too long",
  })
  .refine((value) => value.kind !== "translate" || Boolean(value.targetLang), {
    message: "Translation requires a target language",
  })
  .refine((value) => value.kind === "translate" || (!value.sourceLang && !value.targetLang), {
    message: "Language controls are only supported for translation",
  })
  .refine(
    (value) =>
      value.kind !== "translate" ||
      !value.sourceLang ||
      value.sourceLang === "auto" ||
      value.sourceLang !== value.targetLang,
    { message: "Choose different source and target languages" },
  )
  .refine((value) => value.kind !== "taglines" || value.text.length <= 2000, {
    message: "Product description must contain at most 2000 characters",
  })
  .refine(
    (value) => value.kind !== "decision" || (value.text.length >= 10 && value.text.length <= 4000),
    {
      message: "Support ticket must contain 10–4000 characters",
    },
  )
  .refine(
    (value) => value.kind !== "caption" || (Boolean(value.fileId) && value.text.length <= 1000),
    {
      message: "Caption requires an uploaded image and at most 1000 instruction characters",
    },
  )
  .refine((value) => value.kind === "caption" || value.kind === "edit-image" || !value.fileId, {
    message: "Image input is only supported for captions or image editing",
  })
  .refine((value) => !value.captionStyle || value.kind === "caption", {
    message: "Caption style is only supported for captions",
  })
  .refine((value) => !value.editStyle || value.kind === "edit-image", {
    message: "Edit style is only supported for image editing",
  })
  .refine((value) => !value.imageModel || value.kind === "image" || value.kind === "edit-image", {
    message: "Image model is only supported for image tasks",
  })
  .refine(
    (value) =>
      value.kind !== "edit-image" ||
      (Boolean(value.fileId) && value.text.length <= 1000 && value.imageModel !== "schnell"),
    {
      message:
        "Editing requires an uploaded image, a Klein model and at most 1000 instruction characters",
    },
  )
  .refine((value) => !value.decisionModel || value.kind === "decision", {
    message: "Decision model is only supported for decisions",
  })
  .refine((value) => value.kind !== "speech" || value.text.length <= speechTextLimit, {
    message: "Speech requires at most 1000 characters",
  })
  .refine((value) => value.kind !== "search" || value.text.length <= 1024, {
    message: "Search requires at most 1024 characters",
  })
  .refine((value) => !value.searchProvider || value.kind === "search", {
    message: "Search provider is only supported for search",
  })
  .refine((value) => !value.voice || value.kind === "speech", {
    message: "Voice is only supported for speech",
  });
export type GenerationRequest = z.infer<typeof generationRequestSchema>;
export const generationTaskSchema = z.object({
  id: z.uuid(),
  kind: generationKindSchema,
  status: z.enum(["queued", "running", "succeeded", "failed"]),
  cost: z.literal(1),
  result: z.string().nullable(),
  error: z.string().nullable(),
  createdAt: z.number().int(),
});
export type GenerationTask = z.infer<typeof generationTaskSchema>;

// ── Routes table ──────────────────────────────────────────────────────────

export const API_ROUTES = {
  paymentAlerts: { method: "GET", path: "/api/admin/payment-alerts" },
  paymentAlertRetry: { method: "POST", path: "/api/admin/payment-alerts/retry" },
  products: { method: "GET", path: "/api/products" },
  orders: { method: "GET", path: "/api/orders" },
  order: { method: "GET", path: "/api/orders/:id" },
  ledger: { method: "GET", path: "/api/credits/ledger" },
  creditLots: { method: "GET", path: "/api/credits/lots" },
  creditRedeem: { method: "POST", path: "/api/credits/redeem" },
  creditRedemptions: { method: "GET", path: "/api/credits/redemptions" },
  adminRedemptionCodes: { method: "GET", path: "/api/admin/redemption-codes" },
  adminRedemptionCodeCreate: { method: "POST", path: "/api/admin/redemption-codes" },
  adminRedemptionCodeRevoke: { method: "POST", path: "/api/admin/redemption-codes/revoke" },
  readiness: { method: "GET", path: "/api/ready" },
  health: { method: "GET", path: "/api/health" },
  openapiPublic: { method: "GET", path: "/api/openapi.json" },
  openapiAdmin: { method: "GET", path: "/api/admin/openapi.json" },
  analyticsPreferences: { method: "GET", path: "/api/analytics/preferences" },
  analyticsPreferenceUpdate: { method: "POST", path: "/api/analytics/preferences" },
  analyticsHandoff: { method: "POST", path: "/api/analytics/handoff" },
  config: { method: "GET", path: "/api/config" },
  waitlist: { method: "POST", path: "/api/waitlist" },
  session: { method: "GET", path: "/api/session" },
  entitlement: { method: "GET", path: "/api/entitlement" },
  checkout: { method: "POST", path: "/api/checkout" },
  billingPortal: { method: "POST", path: "/api/billing-portal" },
  consumeCredit: { method: "POST", path: "/api/credits/consume" },
  createKey: { method: "POST", path: "/api/keys" },
  listKeys: { method: "GET", path: "/api/keys" },
  revokeKey: { method: "DELETE", path: "/api/keys/:id" },
  listUsage: { method: "GET", path: "/api/usage" },
  listNotifications: { method: "GET", path: "/api/notifications" },
  markNotificationRead: { method: "POST", path: "/api/notifications/:id/read" },
  markAllNotificationsRead: { method: "POST", path: "/api/notifications/read-all" },
  retryJob: { method: "POST", path: "/api/admin/jobs/:id/retry" },
  deleteAccount: { method: "POST", path: "/api/account/delete" },
  avatar: { method: "GET", path: "/api/account/avatar" },
  updateAvatar: { method: "POST", path: "/api/account/avatar" },
  avatarImage: { method: "GET", path: "/api/account/avatar/image?fileId=<uuid>" },
  adminReports: { method: "GET", path: "/api/admin/reports" },
  adminReport: { method: "GET", path: "/api/admin/reports/:name" },
  adminReportExport: { method: "GET", path: "/api/admin/reports/:name/export" },
  adminOverview: { method: "GET", path: "/api/admin/overview" },
  adminCreditsAdjust: { method: "POST", path: "/api/admin/credits/adjust" },
  adminNotificationsSend: { method: "POST", path: "/api/admin/notifications" },
  adminSettingsList: { method: "GET", path: "/api/admin/settings" },
  adminSettingUpdate: { method: "PUT", path: "/api/admin/settings/:key" },
  adminApprovalsList: { method: "GET", path: "/api/admin/approvals" },
  adminApprovalGet: { method: "GET", path: "/api/admin/approvals/:id" },
  adminApprovalApprove: { method: "POST", path: "/api/admin/approvals/:id/approve" },
  adminApprovalReject: { method: "POST", path: "/api/admin/approvals/:id/reject" },
  adminKeys: { method: "GET", path: "/api/admin/keys" },
  adminKeyCreate: { method: "POST", path: "/api/admin/keys" },
  adminKeyRevoke: { method: "POST", path: "/api/admin/keys/revoke" },
  adminSchema: { method: "GET", path: "/api/admin/schema" },
  adminMcp: { method: "POST", path: "/api/admin/mcp" },
  userMcp: { method: "POST", path: "/api/mcp" },
  adminUsers: { method: "GET", path: "/api/admin/users" },
  adminUser: { method: "GET", path: "/api/admin/users/:id" },
  adminUserAction: { method: "POST", path: "/api/admin/users/:id/actions" },
  stripeWebhook: { method: "POST", path: "/api/webhooks/stripe" },
  creemWebhook: { method: "POST", path: "/api/webhooks/creem" },
  alipayWebhook: { method: "POST", path: "/api/webhooks/alipay" },
  wechatWebhook: { method: "POST", path: "/api/webhooks/wechat" },
  newsletterSyncList: { method: "GET", path: "/api/admin/newsletter" },
  newsletterSyncRetry: { method: "POST", path: "/api/admin/newsletter/:id/retry" },
  newsletterSubscribe: { method: "POST", path: "/api/newsletter/subscribe" },
  newsletterUnsubscribe: { method: "POST", path: "/api/newsletter/unsubscribe" },
  cacheGet: { method: "GET", path: "/api/cache/:key" },
  cachePut: { method: "PUT", path: "/api/cache/:key" },
  cleanupFiles: { method: "POST", path: "/api/admin/storage/cleanup" },
  uploadFile: { method: "POST", path: "/api/files/upload" },
  listFiles: { method: "GET", path: "/api/files" },
  downloadFile: { method: "GET", path: "/api/files/:id/download" },
  deleteFile: { method: "DELETE", path: "/api/files/:id" },
  createGeneration: { method: "POST", path: "/api/ai/tasks" },
  listGenerations: { method: "GET", path: "/api/ai/tasks" },
  getGeneration: { method: "GET", path: "/api/ai/tasks/:id" },
  deleteGeneration: { method: "DELETE", path: "/api/ai/tasks/:id" },
  streamChat: { method: "POST", path: "/api/ai/chat/stream" },
  aiSummarize: { method: "POST", path: "/api/ai/summarize" },
  aiTranslate: { method: "POST", path: "/api/ai/translate" },
  aiChat: { method: "POST", path: "/api/ai/chat" },
  aiImage: { method: "POST", path: "/api/ai/image" },
  aiEditImage: { method: "POST", path: "/api/ai/edit-image" },
} as const;

export const newsletterRequestSchema = z.strictObject({
  email: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  source: z.string().max(64).optional(),
});
export const newsletterResultSchema = z.object({
  ok: z.literal(true),
  status: z.enum(["saved", "pending", "synced", "failed"]),
});
export const newsletterRetrySchema = z.strictObject({ confirmation: z.literal("RETRY") });
export const newsletterSyncRowSchema = z.object({
  id: z.string(),
  email: z.string(),
  provider: z.string(),
  status: z.string(),
  attempts: z.number().int(),
  subscribed: z.boolean(),
});

export const capabilitiesSchema = z.object({
  billing: z.boolean(),
  credits: z.boolean(),
  apiKeys: z.boolean(),
  files: z.boolean(),
  ai: z.boolean(),
  cache: z.boolean(),
  newsletter: z.boolean(),
});
export const publicConfigSchema = z.object({
  capabilities: capabilitiesSchema,
  ai: z.boolean(),
  credentialLogin: z.boolean(),
  aiSearch: z.boolean(),
  googleOAuth: z.boolean(),
  githubOAuth: z.boolean(),
  stripe: z.boolean(),
  paymentProvider: z.enum(["stripe", "creem", "alipay", "wechat"]).nullable().optional(),
  paymentMode: z.enum(["test", "live"]).nullable().default(null),
  resend: z.boolean(),
  requireEmailVerification: z.boolean(),
  crisp: z.string().nullable(),
  chat: chatConfigSchema.default({ provider: "none" }),
  prices: z.record(z.string(), z.string().nullable()),
});

export const paymentAlertIdSchema = z.string().min(1).max(255);
export const paymentAlertRetrySchema = z.strictObject({
  id: paymentAlertIdSchema,
  acknowledgeDuplicateRisk: z.literal(true),
});
export const paymentAlertPublicSchema = z.object({
  id: paymentAlertIdSchema,
  provider: z.string(),
  productName: z.string(),
  amountCents: z.number().int(),
  currency: z.string(),
  status: z.string(),
  attempts: z.number().int(),
  error: z.string().nullable(),
  createdAt: z.number().int(),
});
