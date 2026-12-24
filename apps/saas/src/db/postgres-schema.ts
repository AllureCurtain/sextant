import { sql } from "drizzle-orm";
import {
  index,
  integer,
  bigint,
  boolean,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Drizzle schema for the SaaS PostgreSQL database.
 *
 * The `user`, `session`, `account`, and `verification` tables are the Better
 * Auth core schema (including the admin plugin's extra columns), generated to
 * match `better-auth/adapters/drizzle` with `provider: "pg"`. `stripeEvent`
 * is app-specific: it deduplicates incoming Stripe webhooks by event id.
 */

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .$onUpdate(() => new Date())
      .notNull(),
    role: text("role"),
    deletionStartedAt: bigint("deletion_started_at", { mode: "number" }),
    banned: boolean("banned").default(false),
    banReason: text("ban_reason"),
    banExpires: timestamp("ban_expires", { withTimezone: true, mode: "date" }),
  },
  (table) => [index("user_created_idx").on(table.createdAt, table.id)],
).enableRLS();

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    impersonatedBy: text("impersonated_by"),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
).enableRLS();

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
).enableRLS();

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
).enableRLS();

/**
 * App tables below.
 */

/** One row per user holding the app's own billing/usage state. */
export const entitlement = pgTable("entitlement", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Stripe customer id, once a checkout or subscription creates one. */
  stripeCustomerId: text("stripe_customer_id"),
  /** Active Stripe subscription id, if any. */
  stripeSubscriptionId: text("stripe_subscription_id"),
  /** Plan key, e.g. "pro". Null when on the free plan. */
  plan: text("plan"),
  /** Subscription status string reported by Stripe (e.g. "active"). */
  status: text("status").default("free").notNull(),
  /** Usage credits remaining. Integer minor units — 1 credit = 1 unit. */
  credits: bigint("credits", { mode: "number" }).default(0).notNull(),
  creditDebt: bigint("credit_debt", { mode: "number" }).default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .default(sql`now()`)
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

/** Deduplication for Stripe webhooks — one row per processed event id. */
export const stripeEvent = pgTable("stripe_event", {
  /** Stripe event id (e.g. `evt_...`), used as the dedup key. */
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true, mode: "date" })
    .default(sql`now()`)
    .notNull(),
}).enableRLS();

/**
 * User-generated API keys for Bearer auth against the JSON API.
 *
 * Only the SHA-256 hash of the key is stored — the raw key is returned once at
 * creation and never persisted. `prefix` holds the first 8 characters so the
 * settings UI can label each key without exposing it.
 */
export const apiKey = pgTable(
  "api_key",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Human label, e.g. "CI pipeline". */
    name: text("name").notNull(),
    /** SHA-256 hex digest of the raw key — never store the raw key itself. */
    keyHash: text("key_hash").notNull().unique(),
    /** First 8 characters of the raw key (e.g. `sk_live_`), display only. */
    prefix: text("prefix").notNull(),
    scopes: text("scopes"),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "date" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("api_key_userId_idx").on(table.userId)],
).enableRLS();

/** Audit trail of credit-consuming actions — one row per action. */
export const usageEvent = pgTable(
  "usage_event",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** What ran, e.g. "paywalled-action". */
    action: text("action").notNull(),
    /** Credits spent. Integer minor units — 1 credit = 1 unit. */
    creditsUsed: bigint("credits_used", { mode: "number" }).notNull(),
    /** JSON blob for extra context (request id, params, …). */
    metadata: text("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => [index("usage_event_userId_idx").on(table.userId)],
).enableRLS();

/** Newsletter subscribers — email + opt-in timestamp. */
export const newsletterSubscriber = pgTable(
  "newsletter_subscriber",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull().unique(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true, mode: "date" }),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true, mode: "date" }),
    syncProvider: text("sync_provider").notNull().default("local"),
    syncTarget: text("sync_target").notNull().default("local"),
    syncVersion: integer("sync_version").notNull().default(0),
    syncStatus: text("sync_status").notNull().default("synced"),
    syncAttempts: integer("sync_attempts").notNull().default(0),
    syncAvailableAt: bigint("sync_available_at", { mode: "number" }).notNull().default(0),
    syncLeaseUntil: bigint("sync_lease_until", { mode: "number" }).notNull().default(0),
    syncLease: text("sync_lease"),
    syncRemoteStatus: text("sync_remote_status"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => [index("newsletter_sync_due").on(table.syncStatus, table.syncAvailableAt)],
).enableRLS();

/** Waitlist signups — email + optional acquisition source. */
export const waitlistEntry = pgTable("waitlist_entry", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  /** Where the signup came from, e.g. "homepage". Null when omitted. */
  source: text("source"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .default(sql`now()`)
    .notNull(),
}).enableRLS();

/**
 * In-app notifications for the bell dropdown. `type` is a free-form label —
 * "info" | "success" | "warning" | "billing" | "system" — that the UI maps to
 * a left-border color. `readAt` doubles as the read flag (null = unread).
 */
export const notification = pgTable(
  "notification",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Category label: "info" | "success" | "warning" | "billing" | "system". */
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => [index("notification_userId_idx").on(table.userId)],
).enableRLS();

/** User-uploaded files stored in R2. */
export const userFile = pgTable(
  "user_file",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Original filename. */
    name: text("name").notNull(),
    /** R2 object key. */
    key: text("key").notNull().unique(),
    /** MIME type. */
    contentType: text("content_type").notNull(),
    /** Size in bytes. */
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    status: text("status", { enum: ["uploading", "ready", "deleting"] })
      .default("ready")
      .notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => [index("user_file_userId_idx").on(table.userId)],
).enableRLS();

export const product = pgTable("product", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  currency: text("currency").notNull(),
  mode: text("mode").notNull(),
  credits: bigint("credits", { mode: "number" }).notNull(),
  stripePriceId: text("stripe_price_id"),
  active: boolean("active").default(true).notNull(),
}).enableRLS();

/** Immutable product snapshot and owner; retained without identity after account deletion. */
export const billingOrder = pgTable(
  "billing_order",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    requestKey: text("request_key").notNull(),
    productCode: text("product_code").notNull(),
    productName: text("product_name").notNull(),
    planId: text("plan_id"),
    interval: text("interval").$type<"month" | "year" | null>(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    mode: text("mode").notNull(),
    credits: bigint("credits", { mode: "number" }).notNull(),
    stripePriceId: text("stripe_price_id").notNull(),
    checkoutExpiresAt: bigint("checkout_expires_at", { mode: "number" }),
    status: text("status").default("creating").notNull(),
    customerId: text("customer_id"),
    checkoutSessionId: text("checkout_session_id").unique(),
    checkoutUrl: text("checkout_url"),
    subscriptionId: text("subscription_id"),
    initialSettlementKey: text("initial_settlement_key"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("billing_order_user_idx").on(table.userId),
    uniqueIndex("billing_order_user_request_unique").on(table.userId, table.requestKey),
    index("billing_order_status_created_idx").on(table.status, table.createdAt, table.id),
    index("billing_order_created_idx").on(table.createdAt, table.id),
  ],
).enableRLS();

export const billingSubscription = pgTable(
  "billing_subscription",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => billingOrder.id),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    customerId: text("customer_id").notNull(),
    status: text("status").notNull(),
    /** Existing SQL name; covers both boolean and timestamp-based scheduled cancellation. */
    cancelScheduled: boolean("cancel_at_period_end").default(false).notNull(),
    eventCreated: bigint("event_created", { mode: "number" }).notNull(),
  },
  (table) => [
    index("billing_subscription_status_event_idx").on(table.status, table.eventCreated, table.id),
    index("billing_subscription_user_idx").on(table.userId, table.eventCreated),
    index("billing_subscription_order_idx").on(table.orderId),
  ],
).enableRLS();

/** One settled payment per intent or subscription invoice, independent of event ids. */
export const settledPayment = pgTable(
  "settled_payment",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => billingOrder.id),
    paymentIntentId: text("payment_intent_id").unique(),
    invoiceId: text("invoice_id").unique(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    credits: bigint("credits", { mode: "number" }).notNull(),
    refundedCents: bigint("refunded_cents", { mode: "number" }).default(0).notNull(),
    reversedCredits: bigint("reversed_credits", { mode: "number" }).default(0).notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("settled_payment_order_idx").on(table.orderId),
    index("settled_payment_created_idx").on(table.createdAt, table.id),
  ],
).enableRLS();

export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    kind: text("kind").notNull(),
    sourceKey: text("source_key").notNull().unique(),
    orderId: text("order_id").references(() => billingOrder.id),
    paymentId: text("payment_id"),
    expiresAt: bigint("expires_at", { mode: "number" }),
    action: text("action"),
    balanceAfter: bigint("balance_after", { mode: "number" }).default(0).notNull(),
    debtAfter: bigint("debt_after", { mode: "number" }).default(0).notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("credit_ledger_user_idx").on(table.userId, table.createdAt),
    index("credit_ledger_kind_created_idx").on(table.kind, table.createdAt, table.id),
    index("credit_ledger_created_idx").on(table.createdAt, table.id),
  ],
).enableRLS();

/** Individual credit lots with independent expiration and FIFO debit tracking. */
export const creditGrant = pgTable(
  "credit_grant",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    sourceLedgerId: text("source_ledger_id")
      .unique()
      .references(() => creditLedger.id, { onDelete: "no action" }),
    sourceKind: text("source_kind").notNull(),
    orderId: text("order_id").references(() => billingOrder.id, { onDelete: "no action" }),
    paymentId: text("payment_id").references(() => settledPayment.id, { onDelete: "no action" }),
    initialAmount: bigint("initial_amount", { mode: "number" }).notNull(),
    remainingAmount: bigint("remaining_amount", { mode: "number" }).notNull(),
    expiredAmount: bigint("expired_amount", { mode: "number" }).default(0).notNull(),
    expiresAt: bigint("expires_at", { mode: "number" }),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("credit_grant_fifo_idx").on(table.userId, table.expiresAt, table.createdAt, table.id),
    index("credit_grant_payment_idx").on(table.paymentId),
    index("credit_grant_active_exp_idx").on(table.expiresAt, table.remainingAmount),
  ],
).enableRLS();

/** Signed per-lot allocations linking ledger entries to affected credit grants. */
export const creditAllocation = pgTable(
  "credit_allocation",
  {
    id: text("id").primaryKey(),
    ledgerId: text("ledger_id")
      .notNull()
      .references(() => creditLedger.id, { onDelete: "no action" }),
    grantId: text("grant_id")
      .notNull()
      .references(() => creditGrant.id, { onDelete: "no action" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    uniqueIndex("credit_allocation_ledger_grant_unique").on(table.ledgerId, table.grantId),
    index("credit_allocation_user_idx").on(table.userId, table.createdAt),
    index("credit_allocation_grant_idx").on(table.grantId),
  ],
).enableRLS();

/** Hashed redemption codes granting promotional or voucher credit lots. */
export const creditRedemptionCode = pgTable(
  "credit_redemption_code",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    codeHash: text("code_hash").notNull().unique(),
    credits: bigint("credits", { mode: "number" }).notNull(),
    maxTotalClaims: bigint("max_total_claims", { mode: "number" }).notNull(),
    maxPerUser: bigint("max_per_user", { mode: "number" }).notNull(),
    claimedCount: bigint("claimed_count", { mode: "number" }).default(0).notNull(),
    lotTtlDays: bigint("lot_ttl_days", { mode: "number" }),
    expiresAt: bigint("expires_at", { mode: "number" }),
    revokedAt: bigint("revoked_at", { mode: "number" }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [index("credit_redemption_code_created_idx").on(table.createdAt, table.id)],
).enableRLS();

/** Per-user redemption receipts bound to their ledger entry and granted lot. */
export const creditRedemption = pgTable(
  "credit_redemption",
  {
    id: text("id").primaryKey(),
    codeId: text("code_id")
      .notNull()
      .references(() => creditRedemptionCode.id, { onDelete: "no action" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    requestKey: text("request_key").notNull(),
    ledgerId: text("ledger_id")
      .notNull()
      .unique()
      .references(() => creditLedger.id, { onDelete: "no action" }),
    grantId: text("grant_id")
      .notNull()
      .unique()
      .references(() => creditGrant.id, { onDelete: "no action" }),
    credits: bigint("credits", { mode: "number" }).notNull(),
    lotExpiresAt: bigint("lot_expires_at", { mode: "number" }),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    uniqueIndex("credit_redemption_user_request_unique").on(table.userId, table.requestKey),
    index("credit_redemption_code_user_idx").on(table.codeId, table.userId),
    index("credit_redemption_user_created_idx").on(table.userId, table.createdAt),
  ],
).enableRLS();

/** Durable work and its credit hold share one database transaction. */
export const generationTask = pgTable(
  "generation_task",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    requestKey: text("request_key").notNull(),
    inputHash: text("input_hash").notNull(),
    kind: text("kind").notNull(),
    model: text("model").notNull(),
    input: text("input").notNull(),
    status: text("status").notNull(),
    result: text("result"),
    error: text("error"),
    lease: text("lease"),
    cost: bigint("cost", { mode: "number" }).notNull(),
    attempts: bigint("attempts", { mode: "number" }).notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
    leaseUntil: bigint("lease_until", { mode: "number" }).notNull(),
  },
  (t) => [
    uniqueIndex("generation_task_user_request").on(t.userId, t.requestKey),
    index("generation_task_pending").on(t.status, t.createdAt),
    index("generation_task_created_idx").on(t.createdAt, t.status),
  ],
).enableRLS();

/** One durable operator alert per newly settled payment; webhook secrets stay in env. */
export const paymentAlert = pgTable(
  "payment_alert",
  {
    id: text("id")
      .primaryKey()
      .references(() => settledPayment.id),
    provider: text("provider").notNull(),
    target: text("target").notNull(),
    productName: text("product_name").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: bigint("available_at", { mode: "number" }).notNull(),
    leaseUntil: bigint("lease_until", { mode: "number" }).notNull().default(0),
    lease: text("lease"),
    error: text("error"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [index("payment_alert_due_idx").on(table.status, table.availableAt)],
).enableRLS();

/** Request aliases preserve idempotency when concurrent callers resume one order. */
export const checkoutRequest = pgTable(
  "checkout_request",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    requestKey: text("request_key").notNull(),
    orderId: text("order_id")
      .notNull()
      .references(() => billingOrder.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("checkout_request_user_key").on(t.userId, t.requestKey)],
).enableRLS();

export const analyticsPreference = pgTable("analytics_preference", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  granted: boolean("granted").notNull(),
  campaign: text("campaign"),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  activatedAt: bigint("activated_at", { mode: "number" }),
}).enableRLS();

export const analyticsEvent = pgTable("analytics_event", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
}).enableRLS();

export const adminApiKey = pgTable(
  "admin_api_key",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    scopes: text("scopes").notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
    revokedAt: bigint("revoked_at", { mode: "number" }),
    lastUsedAt: bigint("last_used_at", { mode: "number" }),
  },
  (t) => [index("admin_key_owner_idx").on(t.userId, t.createdAt)],
).enableRLS();

export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id").notNull(),
    keyId: text("key_id"),
    channel: text("channel").notNull(),
    operation: text("operation").notNull(),
    outcome: text("outcome").notNull(),
    requestId: text("request_id").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    reason: text("reason"),
    beforeJson: text("before_json"),
    afterJson: text("after_json"),
    idempotencyKey: text("idempotency_key"),
    approvalId: text("approval_id"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [
    index("admin_audit_time_idx").on(t.createdAt, t.id),
    index("admin_audit_actor_time_idx").on(t.actorId, t.createdAt, t.id),
    index("admin_audit_target_time_idx").on(t.targetType, t.targetId, t.createdAt),
    index("admin_audit_op_time_idx").on(t.operation, t.createdAt),
  ],
).enableRLS();

export const adminIdempotency = pgTable(
  "admin_idempotency",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id").notNull(),
    operation: text("operation").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    payloadHash: text("payload_hash").notNull(),
    status: text("status").notNull(),
    responseStatus: integer("response_status"),
    responseJson: text("response_json"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
  },
  (t) => [
    uniqueIndex("admin_idempotency_scope_unique").on(t.actorId, t.operation, t.idempotencyKey),
    index("admin_idempotency_expires_idx").on(t.expiresAt),
  ],
).enableRLS();

export const adminApproval = pgTable(
  "admin_approval",
  {
    id: text("id").primaryKey(),
    operation: text("operation").notNull(),
    riskTier: text("risk_tier").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    payloadJson: text("payload_json").notNull(),
    payloadHash: text("payload_hash").notNull(),
    reason: text("reason").notNull(),
    status: text("status").default("pending").notNull(),
    requesterId: text("requester_id").notNull(),
    requesterKeyId: text("requester_key_id"),
    requesterChannel: text("requester_channel").notNull(),
    idempotencyKey: text("idempotency_key"),
    reviewerId: text("reviewer_id"),
    reviewNote: text("review_note"),
    reviewedAt: bigint("reviewed_at", { mode: "number" }),
    executionLease: text("execution_lease"),
    executionLeaseUntil: bigint("execution_lease_until", { mode: "number" }),
    executedAt: bigint("executed_at", { mode: "number" }),
    resultJson: text("result_json"),
    errorText: text("error_text"),
    expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (t) => [
    index("admin_approval_status_created_idx").on(t.status, t.createdAt, t.id),
    index("admin_approval_requester_idx").on(t.requesterId, t.createdAt),
    index("admin_approval_target_idx").on(t.targetType, t.targetId, t.status),
    index("admin_approval_expires_idx").on(t.status, t.expiresAt),
    index("admin_approval_idem_idx").on(t.requesterId, t.operation, t.idempotencyKey),
  ],
).enableRLS();

export const appSetting = pgTable(
  "app_setting",
  {
    key: text("key").primaryKey(),
    valueJson: text("value_json").notNull(),
    version: integer("version").default(1).notNull(),
    description: text("description"),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (t) => [index("app_setting_updated_idx").on(t.updatedAt)],
).enableRLS();
