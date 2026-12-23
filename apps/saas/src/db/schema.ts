import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Drizzle schema for the SaaS D1 database.
 *
 * The `user`, `session`, `account`, and `verification` tables are the Better
 * Auth core schema (including the admin plugin's extra columns), generated to
 * match `better-auth/adapters/drizzle` with `provider: "sqlite"`. `stripeEvent`
 * is app-specific: it deduplicates incoming Stripe webhooks by event id.
 */

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).default(false).notNull(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
  role: text("role"),
  deletionStartedAt: integer("deletion_started_at"),
  banned: integer("banned", { mode: "boolean" }).default(false),
  banReason: text("ban_reason"),
  banExpires: integer("ban_expires", { mode: "timestamp_ms" }),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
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
);

export const account = sqliteTable(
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
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

/**
 * App tables below.
 */

/** One row per user holding the app's own billing/usage state. */
export const entitlement = sqliteTable("entitlement", {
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
  credits: integer("credits").default(0).notNull(),
  creditDebt: integer("credit_debt").default(0).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
});

/** Deduplication for Stripe webhooks — one row per processed event id. */
export const stripeEvent = sqliteTable("stripe_event", {
  /** Stripe event id (e.g. `evt_...`), used as the dedup key. */
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  processedAt: integer("processed_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
});

/**
 * User-generated API keys for Bearer auth against the JSON API.
 *
 * Only the SHA-256 hash of the key is stored — the raw key is returned once at
 * creation and never persisted. `prefix` holds the first 8 characters so the
 * settings UI can label each key without exposing it.
 */
export const apiKey = sqliteTable(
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
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("api_key_userId_idx").on(table.userId)],
);

/** Audit trail of credit-consuming actions — one row per action. */
export const usageEvent = sqliteTable(
  "usage_event",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** What ran, e.g. "paywalled-action". */
    action: text("action").notNull(),
    /** Credits spent. Integer minor units — 1 credit = 1 unit. */
    creditsUsed: integer("credits_used").notNull(),
    /** JSON blob for extra context (request id, params, …). */
    metadata: text("metadata"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [index("usage_event_userId_idx").on(table.userId)],
);

/** Newsletter subscribers — email + opt-in timestamp. */
export const newsletterSubscriber = sqliteTable(
  "newsletter_subscriber",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull().unique(),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    unsubscribedAt: integer("unsubscribed_at", { mode: "timestamp_ms" }),
    syncProvider: text("sync_provider").notNull().default("local"),
    syncTarget: text("sync_target").notNull().default("local"),
    syncVersion: integer("sync_version").notNull().default(0),
    syncStatus: text("sync_status").notNull().default("synced"),
    syncAttempts: integer("sync_attempts").notNull().default(0),
    syncAvailableAt: integer("sync_available_at").notNull().default(0),
    syncLeaseUntil: integer("sync_lease_until").notNull().default(0),
    syncLease: text("sync_lease"),
    syncRemoteStatus: text("sync_remote_status"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [index("newsletter_sync_due").on(table.syncStatus, table.syncAvailableAt)],
);

/** Waitlist signups — email + optional acquisition source. */
export const waitlistEntry = sqliteTable("waitlist_entry", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  /** Where the signup came from, e.g. "homepage". Null when omitted. */
  source: text("source"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
});

/**
 * In-app notifications for the bell dropdown. `type` is a free-form label —
 * "info" | "success" | "warning" | "billing" | "system" — that the UI maps to
 * a left-border color. `readAt` doubles as the read flag (null = unread).
 */
export const notification = sqliteTable(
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
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [index("notification_userId_idx").on(table.userId)],
);

/** User-uploaded files stored in R2. */
export const userFile = sqliteTable(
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
    sizeBytes: integer("size_bytes").notNull(),
    status: text("status", { enum: ["uploading", "ready", "deleting"] })
      .default("ready")
      .notNull(),
    updatedAt: integer("updated_at").default(0).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [index("user_file_userId_idx").on(table.userId)],
);

export const product = sqliteTable("product", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  amountCents: integer("amount_cents").notNull(),
  currency: text("currency").notNull(),
  mode: text("mode").notNull(),
  credits: integer("credits").notNull(),
  stripePriceId: text("stripe_price_id"),
  active: integer("active", { mode: "boolean" }).default(true).notNull(),
});

/** Immutable product snapshot and owner; retained without identity after account deletion. */
export const billingOrder = sqliteTable(
  "billing_order",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    requestKey: text("request_key").notNull(),
    productCode: text("product_code").notNull(),
    productName: text("product_name").notNull(),
    planId: text("plan_id"),
    interval: text("interval").$type<"month" | "year" | null>(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    mode: text("mode").notNull(),
    credits: integer("credits").notNull(),
    stripePriceId: text("stripe_price_id").notNull(),
    checkoutExpiresAt: integer("checkout_expires_at"),
    status: text("status").default("creating").notNull(),
    customerId: text("customer_id"),
    checkoutSessionId: text("checkout_session_id").unique(),
    checkoutUrl: text("checkout_url"),
    subscriptionId: text("subscription_id"),
    initialSettlementKey: text("initial_settlement_key"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("billing_order_user_idx").on(table.userId),
    uniqueIndex("billing_order_user_request_unique").on(table.userId, table.requestKey),
  ],
);

export const billingSubscription = sqliteTable("billing_subscription", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => billingOrder.id),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  customerId: text("customer_id").notNull(),
  status: text("status").notNull(),
  /** Existing SQL name; covers both boolean and timestamp-based scheduled cancellation. */
  cancelScheduled: integer("cancel_at_period_end", { mode: "boolean" }).default(false).notNull(),
  eventCreated: integer("event_created").notNull(),
});

/** One settled payment per intent or subscription invoice, independent of event ids. */
export const settledPayment = sqliteTable("settled_payment", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => billingOrder.id),
  paymentIntentId: text("payment_intent_id").unique(),
  invoiceId: text("invoice_id").unique(),
  amountCents: integer("amount_cents").notNull(),
  credits: integer("credits").notNull(),
  refundedCents: integer("refunded_cents").default(0).notNull(),
  reversedCredits: integer("reversed_credits").default(0).notNull(),
  createdAt: integer("created_at").notNull(),
});

export const creditLedger = sqliteTable(
  "credit_ledger",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    amount: integer("amount").notNull(),
    kind: text("kind").notNull(),
    sourceKey: text("source_key").notNull().unique(),
    orderId: text("order_id").references(() => billingOrder.id),
    paymentId: text("payment_id"),
    expiresAt: integer("expires_at"),
    action: text("action"),
    balanceAfter: integer("balance_after").default(0).notNull(),
    debtAfter: integer("debt_after").default(0).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("credit_ledger_user_idx").on(table.userId, table.createdAt)],
);

/** Individual credit lots with independent expiration and FIFO debit tracking. */
export const creditGrant = sqliteTable(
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
    initialAmount: integer("initial_amount").notNull(),
    remainingAmount: integer("remaining_amount").notNull(),
    expiredAmount: integer("expired_amount").default(0).notNull(),
    expiresAt: integer("expires_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("credit_grant_fifo_idx").on(table.userId, table.expiresAt, table.createdAt, table.id),
    index("credit_grant_payment_idx").on(table.paymentId),
  ],
);

/** Signed per-lot allocations linking ledger entries to affected credit grants. */
export const creditAllocation = sqliteTable(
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
    amount: integer("amount").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("credit_allocation_ledger_grant_unique").on(table.ledgerId, table.grantId),
    index("credit_allocation_user_idx").on(table.userId, table.createdAt),
    index("credit_allocation_grant_idx").on(table.grantId),
  ],
);

/** Hashed redemption codes granting promotional or voucher credit lots. */
export const creditRedemptionCode = sqliteTable(
  "credit_redemption_code",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    codeHash: text("code_hash").notNull().unique(),
    credits: integer("credits").notNull(),
    maxTotalClaims: integer("max_total_claims").notNull(),
    maxPerUser: integer("max_per_user").notNull(),
    claimedCount: integer("claimed_count").default(0).notNull(),
    lotTtlDays: integer("lot_ttl_days"),
    expiresAt: integer("expires_at"),
    revokedAt: integer("revoked_at"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("credit_redemption_code_created_idx").on(table.createdAt, table.id)],
);

/** Per-user redemption receipts bound to their ledger entry and granted lot. */
export const creditRedemption = sqliteTable(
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
    credits: integer("credits").notNull(),
    lotExpiresAt: integer("lot_expires_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("credit_redemption_user_request_unique").on(table.userId, table.requestKey),
    index("credit_redemption_code_user_idx").on(table.codeId, table.userId),
    index("credit_redemption_user_created_idx").on(table.userId, table.createdAt),
  ],
);

/** Durable work and its credit hold share one database transaction. */
export const generationTask = sqliteTable(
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
    cost: integer("cost").notNull(),
    attempts: integer("attempts").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    leaseUntil: integer("lease_until").notNull(),
  },
  (t) => [
    uniqueIndex("generation_task_user_request").on(t.userId, t.requestKey),
    index("generation_task_pending").on(t.status, t.createdAt),
  ],
);

/** One durable operator alert per newly settled payment; webhook secrets stay in env. */
export const paymentAlert = sqliteTable(
  "payment_alert",
  {
    id: text("id")
      .primaryKey()
      .references(() => settledPayment.id),
    provider: text("provider").notNull(),
    target: text("target").notNull(),
    productName: text("product_name").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: integer("available_at").notNull(),
    leaseUntil: integer("lease_until").notNull().default(0),
    lease: text("lease"),
    error: text("error"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("payment_alert_due_idx").on(table.status, table.availableAt)],
);

/** Request aliases preserve idempotency when concurrent callers resume one order. */
export const checkoutRequest = sqliteTable(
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
);

export const analyticsPreference = sqliteTable("analytics_preference", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  granted: integer("granted", { mode: "boolean" }).notNull(),
  campaign: text("campaign"),
  updatedAt: integer("updated_at").notNull(),
  activatedAt: integer("activated_at"),
});

export const analyticsEvent = sqliteTable("analytics_event", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: integer("created_at").notNull(),
});

export const adminApiKey = sqliteTable(
  "admin_api_key",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    scopes: text("scopes").notNull(),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    revokedAt: integer("revoked_at"),
  },
  (t) => [index("admin_key_owner_idx").on(t.userId, t.createdAt)],
);

export const adminAuditLog = sqliteTable(
  "admin_audit_log",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id").notNull(),
    keyId: text("key_id"),
    channel: text("channel").notNull(),
    operation: text("operation").notNull(),
    outcome: text("outcome").notNull(),
    requestId: text("request_id").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("admin_audit_time_idx").on(t.createdAt, t.id)],
);
