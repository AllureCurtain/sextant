import type { InvestigationStore } from "./investigations";
import type { FilePosition } from "../../lib/file-contract";
import type {
  AdminApprovalRecord,
  AdminApprovalStatus,
  AdminOverviewResponse,
  AppSettingKey,
  AppSettingRecord,
} from "../../lib/admin-contract";
import type { AdminUserRow, AdminUsersQuery, AdminUsersPage, AdminUserAction } from "../api";
import type { NormalizedPaymentEvent } from "../payments/types";

/** Application records: no database driver or schema types cross this boundary. */
export interface UserRecord {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: string | null;
  deletionStartedAt: number | null;
  banned: boolean | null;
  banExpires: Date | null;
  createdAt: Date;
}
export interface EntitlementRecord {
  userId: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  plan: string | null;
  status: string;
  credits: number;
  creditDebt: number;
  updatedAt: Date;
}
export interface ApiKeyRecord {
  id: string;
  userId: string;
  name: string;
  keyHash: string;
  prefix: string;
  scopes?: string | null;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
export type PublicApiKey = Pick<
  ApiKeyRecord,
  "id" | "name" | "prefix" | "scopes" | "lastUsedAt" | "revokedAt" | "createdAt"
>;
export interface UsageRecord {
  id: string;
  action: string;
  creditsUsed: number;
  metadata: string | null;
  createdAt: Date;
}
export interface NotificationRecord {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  readAt: Date | null;
  createdAt: Date;
}
export interface FileQuota {
  bytes: number;
  files: number;
}
export interface FileRecord {
  status: "uploading" | "ready" | "deleting";
  updatedAt: number;
  id: string;
  userId: string;
  name: string;
  key: string;
  contentType: string;
  sizeBytes: number;
  createdAt: Date;
}
export interface SubscriberRecord {
  email: string;
  confirmedAt: Date | null;
  unsubscribedAt: Date | null;
}
export interface ProductRecord {
  code: string;
  name: string;
  amountCents: number;
  currency: string;
  mode: string;
  credits: number;
  stripePriceId: string | null;
  active: boolean;
}
export interface OrderRecord {
  id: string;
  userId: string | null;
  requestKey: string;
  productCode: string;
  productName: string;
  planId: string | null;
  interval: "month" | "year" | null;
  amountCents: number;
  currency: string;
  mode: string;
  credits: number;
  stripePriceId: string;
  checkoutExpiresAt: number | null;
  status: string;
  customerId: string | null;
  checkoutSessionId: string | null;
  checkoutUrl: string | null;
  subscriptionId: string | null;
  initialSettlementKey: string | null;
  createdAt: number;
  updatedAt: number;
}
export type NewOrder = Omit<
  OrderRecord,
  | "status"
  | "customerId"
  | "checkoutSessionId"
  | "checkoutUrl"
  | "subscriptionId"
  | "initialSettlementKey"
  | "userId"
> & { userId: string };
export interface LedgerRecord {
  id: string;
  userId: string | null;
  amount: number;
  kind: string;
  sourceKey: string;
  orderId: string | null;
  paymentId?: string | null;
  expiresAt?: number | null;
  action: string | null;
  balanceAfter: number;
  debtAfter: number;
  createdAt: number;
}
export interface CreditGrantRecord {
  id: string;
  userId: string | null;
  sourceLedgerId: string | null;
  sourceKind: string;
  orderId: string | null;
  paymentId: string | null;
  initialAmount: number;
  remainingAmount: number;
  expiredAmount: number;
  expiresAt: number | null;
  createdAt: number;
}
export interface CreditAllocationRecord {
  id: string;
  ledgerId: string;
  grantId: string;
  userId: string | null;
  amount: number;
  createdAt: number;
}
export interface RedemptionCodeRecord {
  id: string;
  name: string;
  credits: number;
  maxTotalClaims: number;
  maxPerUser: number;
  claimedCount: number;
  lotTtlDays: number | null;
  expiresAt: number | null;
  revokedAt: number | null;
  createdBy: string | null;
  createdAt: number;
}
export interface CreditRedemptionRecord {
  id: string;
  codeId: string;
  codeName: string;
  userId: string | null;
  requestKey: string;
  ledgerId: string;
  grantId: string;
  credits: number;
  lotExpiresAt: number | null;
  createdAt: number;
}
export interface CreditGrantOptions {
  expiresAt?: number | null;
  orderId?: string | null;
  paymentId?: string | null;
}
export interface DebitResult {
  ok: boolean;
  credits: number;
  ledgerId: string;
}
export interface ReconciliationResult {
  grantApplied: boolean;
  order: OrderRecord | undefined;
}

export interface TaskRecord {
  id: string;
  userId: string;
  requestKey: string;
  inputHash: string;
  kind: string;
  model: string;
  input: string;
  status: "queued" | "running" | "succeeded" | "failed";
  result: string | null;
  error: string | null;
  lease: string | null;
  cost: number;
  attempts: number;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  leaseUntil: number;
}
export type NewTask = Pick<
  TaskRecord,
  | "id"
  | "userId"
  | "requestKey"
  | "inputHash"
  | "kind"
  | "model"
  | "input"
  | "cost"
  | "createdAt"
  | "expiresAt"
>;
export interface TaskStore {
  reserve(input: NewTask): Promise<{ task?: TaskRecord; reason?: "credits" | "capacity" }>;
  find(id: string, userId?: string): Promise<TaskRecord | undefined>;
  list(userId: string): Promise<TaskRecord[]>;
  claim(id: string, lease: string, now: number): Promise<TaskRecord | undefined>;
  settle(id: string, lease: string, result: string | null, error: string | null): Promise<boolean>;
  remove(id: string, userId: string): Promise<"deleted" | "active" | "missing">;
  maintain(now: number): Promise<TaskRecord[]>;
}

/** Atomic operations include all associated ledger, balance, usage and event writes. */
export interface AnalyticsPreference {
  userId: string;
  granted: boolean;
  campaign: string | null;
  updatedAt: number;
  activatedAt: number | null;
}
export interface AdminAuditInput {
  actorId: string;
  keyId: string | null;
  channel: "session" | "api" | "mcp";
  operation: string;
  outcome: "ok" | "denied" | "failed";
  requestId: string;
  targetType?: string | null;
  targetId?: string | null;
  reason?: string | null;
  beforeJson?: string | null;
  afterJson?: string | null;
  idempotencyKey?: string | null;
  approvalId?: string | null;
}

export interface AdminIdempotencyRecord {
  id: string;
  actorId: string;
  operation: string;
  idempotencyKey: string;
  payloadHash: string;
  status: "in_progress" | "completed" | "failed";
  responseStatus: number | null;
  responseJson: string | null;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

export type AdminIdempotencyClaimResult =
  { claimed: true; id: string } | { claimed: false; existing: AdminIdempotencyRecord };

export interface AdminCreditAdjustStoreInput {
  targetUserId: string;
  delta: number;
  sourceKey: string;
  expiresAt: number | null;
  allowDebt: boolean;
  now: number;
  audit: Omit<AdminAuditInput, "beforeJson" | "afterJson">;
}

export type AdminCreditAdjustStoreResult =
  | {
      ok: true;
      replayed: boolean;
      ledgerId: string;
      balanceAfter: number;
      debtAfter: number;
      before: { credits: number; creditDebt: number };
    }
  | { ok: false; reason: "user_not_found" | "insufficient_credits" };

export interface AdminControlStore {
  idempotency: {
    claim(input: {
      id: string;
      actorId: string;
      operation: string;
      idempotencyKey: string;
      payloadHash: string;
      now: number;
      expiresAt: number;
    }): Promise<AdminIdempotencyClaimResult>;
    complete(input: {
      id: string;
      status: "completed" | "failed";
      responseStatus: number;
      responseJson: string;
      now: number;
    }): Promise<void>;
    release(id: string): Promise<void>;
  };
  approvals: {
    create(
      input: {
        id: string;
        operation: string;
        riskTier: "L2" | "L3";
        targetType: string;
        targetId: string;
        payloadJson: string;
        payloadHash: string;
        reason: string;
        requesterId: string;
        requesterKeyId: string | null;
        requesterChannel: "session" | "api" | "mcp";
        idempotencyKey: string | null;
        expiresAt: number;
        now: number;
      },
      audit: AdminAuditInput,
    ): Promise<AdminApprovalRecord>;
    find(id: string): Promise<AdminApprovalRecord | undefined>;
    list(input: {
      status?: AdminApprovalStatus;
      requesterId?: string;
      limit: number;
      offset: number;
    }): Promise<{ approvals: AdminApprovalRecord[]; next: string | null }>;
    review(input: {
      id: string;
      decision: "approved" | "rejected";
      reviewerId: string;
      reviewerSessionId: string;
      note: string | null;
      now: number;
      audit: AdminAuditInput;
    }): Promise<AdminApprovalRecord | undefined>;
    claimExecution(input: {
      id: string;
      lease: string;
      leaseUntil: number;
      now: number;
    }): Promise<AdminApprovalRecord | undefined>;
    settleExecution(input: {
      id: string;
      lease: string;
      status: "executed" | "failed";
      resultJson: string | null;
      errorText: string | null;
      now: number;
      audit: AdminAuditInput;
    }): Promise<boolean>;
  };
  settings: {
    list(): Promise<AppSettingRecord[]>;
    get(key: AppSettingKey): Promise<AppSettingRecord | undefined>;
    upsert(input: {
      key: AppSettingKey;
      valueJson: string;
      description: string | null;
      expectedVersion?: number;
      updatedBy: string;
      now: number;
      audit: AdminAuditInput;
    }): Promise<{ ok: true; record: AppSettingRecord } | { ok: false; reason: "version_conflict" }>;
  };
  adjustCredits(input: AdminCreditAdjustStoreInput): Promise<AdminCreditAdjustStoreResult>;
  overview(input: {
    days: number;
    fromMs: number;
    toMs: number;
    nowMs: number;
    includeBilling: boolean;
    includeCredits: boolean;
    includeAi: boolean;
  }): Promise<
    Omit<AdminOverviewResponse, "attention"> & {
      attention: Omit<AdminOverviewResponse["attention"], "failedMailJobs">;
    }
  >;
}

export interface AppStore {
  analytics: {
    claimEvent(userId: string, id: string): Promise<boolean>;
    preference(userId: string): Promise<AnalyticsPreference | undefined>;
    setPreference(userId: string, granted: boolean, campaign: string | null): Promise<void>;
    activate(userId: string, now: number): Promise<boolean>;
  };
  investigations: InvestigationStore;
  adminControl: AdminControlStore;
  admin: {
    list(query: AdminUsersQuery): Promise<AdminUsersPage>;
    detail(id: string): Promise<AdminUserRow | undefined>;
    act(
      actorId: string,
      sessionId: string,
      targetId: string,
      action: AdminUserAction,
    ): Promise<boolean>;
  };
  tasks: TaskStore;
  health(): Promise<void>;
  accountDeletion: {
    begin(userId: string): Promise<boolean>;
    files(userId: string): Promise<FileRecord[]>;
    finish(userId: string): Promise<boolean>;
  };
  users: {
    find(id: string): Promise<UserRecord | undefined>;
    list(): Promise<UserRecord[]>;
    setAvatar(id: string, fileId: string | null): Promise<boolean>;
  };
  credits: {
    ensure(userId: string): Promise<EntitlementRecord>;
    consume(
      userId: string,
      amount: number,
      action: string,
      requestKey: string,
    ): Promise<DebitResult>;
    grant(
      userId: string,
      amount: number,
      sourceKey: string,
      kind: string,
      options?: CreditGrantOptions,
    ): Promise<void>;
    list(userId: string): Promise<LedgerRecord[]>;
    lots(userId: string, now?: number): Promise<CreditGrantRecord[]>;
    allocations(userId: string): Promise<CreditAllocationRecord[]>;
    expire(userId: string, now?: number): Promise<number>;
    accounts(): Promise<EntitlementRecord[]>;
  };
  redemptions: {
    createCode(input: {
      id: string;
      name: string;
      codeHash: string;
      credits: number;
      maxTotalClaims: number;
      maxPerUser: number;
      lotTtlDays: number | null;
      expiresAt: number | null;
      createdBy: string;
    }): Promise<RedemptionCodeRecord>;
    listCodes(offset: number): Promise<{ codes: RedemptionCodeRecord[]; next: string | null }>;
    revokeCode(id: string): Promise<boolean>;
    redeem(input: {
      userId: string;
      codeHash: string;
      requestKey: string;
      now: number;
    }): Promise<
      | { ok: true; replayed: boolean; receipt: CreditRedemptionRecord; credits: number }
      | { ok: false; reason: "invalid" }
    >;
    listUserRedemptions(userId: string): Promise<CreditRedemptionRecord[]>;
  };
  keys: {
    // Undefined means the current plan has no remaining active-key slots.
    create(
      input: Pick<ApiKeyRecord, "id" | "userId" | "name" | "keyHash" | "prefix"> & {
        scopes?: string | null;
      },
    ): Promise<ApiKeyRecord | undefined>;
    findByHash(hash: string): Promise<ApiKeyRecord | undefined>;
    findOwned(id: string, userId: string): Promise<ApiKeyRecord | undefined>;
    list(userId: string): Promise<PublicApiKey[]>;
    touch(id: string): Promise<void>;
    revoke(id: string, userId: string): Promise<void>;
  };
  usage: { list(userId: string): Promise<UsageRecord[]> };
  notifications: {
    create(input: Omit<NotificationRecord, "readAt" | "createdAt">): Promise<void>;
    list(userId: string): Promise<NotificationRecord[]>;
    findOwned(id: string, userId: string): Promise<NotificationRecord | undefined>;
    read(id: string, userId: string): Promise<void>;
    readAll(userId: string): Promise<void>;
  };
  files: {
    // Atomically apply current plan limits and the supplied deployment safety caps.
    reserve(
      input: Omit<FileRecord, "createdAt" | "status" | "updatedAt">,
      quota: FileQuota,
    ): Promise<boolean>;
    ready(id: string, userId: string): Promise<boolean>;
    beginDelete(
      id: string,
      userId: string,
      uploadingOnly?: boolean,
    ): Promise<FileRecord | undefined>;
    stale(before: number): Promise<FileRecord[]>;
    hasKey(key: string): Promise<boolean>;
    list(userId: string): Promise<FileRecord[]>;
    page(userId: string, limit: number, after?: FilePosition): Promise<FileRecord[]>;
    findOwned(id: string, userId: string): Promise<FileRecord | undefined>;
    delete(id: string, userId: string): Promise<void>;
  };
  waitlist: { join(email: string, source: string | null): Promise<boolean> };
  newsletter: NewsletterStore;
  products: {
    upsertPrice(product: Omit<ProductRecord, "active">): Promise<void>;
    list(): Promise<ProductRecord[]>;
  };
  orders: {
    findOwned(id: string, userId: string): Promise<OrderRecord | undefined>;
    list(userId: string): Promise<OrderRecord[]>;
    /** Atomically reserve or resume one pending subscription order per account. */
    create(input: NewOrder): Promise<OrderRecord | undefined>;
    expire(id: string, userId: string): Promise<void>;
    attachCustomer(userId: string, orderId: string, customerId: string): Promise<void>;
    markCheckout(id: string, sessionId: string, url: string): Promise<void>;
  };
  paymentAlerts: PaymentAlertStore;
  billing: {
    eventSeen(id: string): Promise<boolean>;
    applyEvent(
      event: NormalizedPaymentEvent,
      requestId: string,
      alert?: PaymentAlertTarget,
    ): Promise<ReconciliationResult>;
  };
}

export interface NewsletterRecord extends SubscriberRecord {
  id: string;
  syncProvider: string;
  syncTarget: string;
  syncVersion: number;
  syncStatus: string;
  syncAttempts: number;
  syncAvailableAt: number;
  syncLeaseUntil: number;
  syncLease: string | null;
  syncRemoteStatus: string | null;
}
export interface NewsletterStore {
  intent(
    email: string,
    subscribed: boolean,
    provider: string,
    target: string,
  ): Promise<NewsletterRecord>;
  find(id: string): Promise<NewsletterRecord | undefined>;
  claim(id: string, lease: string, now: number): Promise<NewsletterRecord | undefined>;
  settle(
    id: string,
    lease: string,
    version: number,
    success: boolean,
    remoteStatus: string | null,
    permanent?: boolean,
  ): Promise<void>;
  due(now: number): Promise<NewsletterRecord[]>;
  failures(): Promise<NewsletterRecord[]>;
  retry(id: string): Promise<boolean>;
}

export interface PaymentAlertTarget {
  provider: "discord" | "feishu";
  target: string;
}
export interface PaymentAlertRecord {
  id: string;
  provider: string;
  target: string;
  productName: string;
  amountCents: number;
  currency: string;
  status: string;
  attempts: number;
  availableAt: number;
  leaseUntil: number;
  lease: string | null;
  error: string | null;
  createdAt: number;
}
export interface PaymentAlertStore {
  find(id: string): Promise<PaymentAlertRecord | undefined>;
  claim(id: string, lease: string, now: number): Promise<PaymentAlertRecord | undefined>;
  settle(
    id: string,
    lease: string,
    outcome: "sent" | "retry" | "failed",
    error: string | null,
  ): Promise<void>;
  due(now: number): Promise<PaymentAlertRecord[]>;
  failures(): Promise<PaymentAlertRecord[]>;
  retry(id: string): Promise<boolean>;
}
