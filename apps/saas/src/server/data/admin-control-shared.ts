import type {
  AdminApprovalRecord,
  AdminApprovalStatus,
  AdminOverviewResponse,
  AppSettingKey,
  AppSettingRecord,
} from "../../lib/admin-contract";
import { appSettingDefaults, appSettingHighRiskKeys } from "../../lib/admin-contract";
import type { AdminIdempotencyRecord } from "./contracts";

export const SEVEN_DAYS_MS = 7 * 86_400_000;

export type NumericValue = string | number;

export type RawIdempotencyRow = {
  id: string;
  actor_id: string;
  operation: string;
  idempotency_key: string;
  payload_hash: string;
  status: "in_progress" | "completed" | "failed";
  response_status: NumericValue | null;
  response_json: string | null;
  created_at: NumericValue;
  updated_at: NumericValue;
  expires_at: NumericValue;
};

export type RawApprovalRow = {
  id: string;
  operation: string;
  risk_tier: "L2" | "L3";
  target_type: string;
  target_id: string;
  payload_json: string;
  payload_hash: string;
  reason: string;
  status: AdminApprovalStatus;
  requester_id: string;
  requester_key_id: string | null;
  requester_channel: "session" | "api" | "mcp";
  idempotency_key: string | null;
  reviewer_id: string | null;
  review_note: string | null;
  reviewed_at: NumericValue | null;
  executed_at: NumericValue | null;
  result_json: string | null;
  error_text: string | null;
  expires_at: NumericValue;
  created_at: NumericValue;
  updated_at: NumericValue;
};

export type RawSettingRow = {
  key: string;
  value_json: string;
  version: NumericValue;
  description: string | null;
  updated_by: string | null;
  updated_at: NumericValue | null;
};

export function toNullableNumber(value: NumericValue | null | undefined): number | null {
  return value === null || value === undefined ? null : Number(value);
}

export function mapIdempotencyRow(row: RawIdempotencyRow): AdminIdempotencyRecord {
  return {
    id: row.id,
    actorId: row.actor_id,
    operation: row.operation,
    idempotencyKey: row.idempotency_key,
    payloadHash: row.payload_hash,
    status: row.status,
    responseStatus: toNullableNumber(row.response_status),
    responseJson: row.response_json ?? null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    expiresAt: Number(row.expires_at),
  };
}

export function mapApprovalRow(row: RawApprovalRow): AdminApprovalRecord {
  return {
    id: row.id,
    operation: row.operation,
    riskTier: row.risk_tier,
    targetType: row.target_type,
    targetId: row.target_id,
    payloadJson: row.payload_json,
    payloadHash: row.payload_hash,
    reason: row.reason,
    status: row.status,
    requesterId: row.requester_id,
    requesterKeyId: row.requester_key_id ?? null,
    requesterChannel: row.requester_channel,
    idempotencyKey: row.idempotency_key ?? null,
    reviewerId: row.reviewer_id ?? null,
    reviewNote: row.review_note ?? null,
    reviewedAt: toNullableNumber(row.reviewed_at),
    executedAt: toNullableNumber(row.executed_at),
    resultJson: row.result_json ?? null,
    errorText: row.error_text ?? null,
    expiresAt: Number(row.expires_at),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export function mapSettingRow(key: AppSettingKey, row?: RawSettingRow): AppSettingRecord {
  const riskTier = appSettingHighRiskKeys.has(key) ? "L3" : "L2";
  if (!row) {
    return {
      key,
      value: appSettingDefaults[key].value,
      version: 0,
      description: appSettingDefaults[key].description,
      updatedBy: null,
      updatedAt: null,
      riskTier,
    };
  }
  return {
    key,
    value: JSON.parse(row.value_json),
    version: Number(row.version),
    description: row.description ?? appSettingDefaults[key].description,
    updatedBy: row.updated_by ?? null,
    updatedAt: toNullableNumber(row.updated_at),
    riskTier,
  };
}

export interface OverviewRawInput {
  days: number;
  fromMs: number;
  toMs: number;
  userRow?: {
    total?: NumericValue;
    newInWindow?: NumericValue;
    verified?: NumericValue;
    banned?: NumericValue;
  };
  dailySignups: { day: string; count: NumericValue }[];
  attentionRow?: {
    pendingApprovals?: NumericValue;
    failedNewsletterSyncs?: NumericValue;
  };
  billing?: {
    subscriptions: {
      currency: string;
      activeCount: NumericValue;
      contractedListMrrCents: NumericValue;
      cancelScheduledCount: NumericValue;
    }[];
    revenueByCurrency: {
      currency: string;
      payments: NumericValue;
      grossCents: NumericValue;
      refundedCents: NumericValue;
      netCents: NumericValue;
    }[];
    revenueDaily: {
      day: string;
      currency: string;
      grossCents: NumericValue;
      netCents: NumericValue;
    }[];
    failedPaymentAlerts?: NumericValue;
  };
  credits?: {
    flowRow?: {
      granted?: NumericValue;
      directConsumed?: NumericValue;
      aiReserved?: NumericValue;
      aiReleased?: NumericValue;
      expired?: NumericValue;
      refunded?: NumericValue;
      netAdminAdjustments?: NumericValue;
    };
    liabilityRow?: {
      activeSpendable?: NumericValue;
      expiringNext7d?: NumericValue;
      totalDebt?: NumericValue;
    };
    dailyFlow: {
      day: string;
      granted: NumericValue;
      consumed: NumericValue;
      expired: NumericValue;
    }[];
  };
  ai?: {
    row?: {
      totalTasks?: NumericValue;
      succeeded?: NumericValue;
      failed?: NumericValue;
      inFlight?: NumericValue;
    };
  };
}

export type StoredOverviewResponse = Omit<AdminOverviewResponse, "attention"> & {
  attention: Omit<AdminOverviewResponse["attention"], "failedMailJobs">;
};

export function assembleOverviewResponse(input: OverviewRawInput): StoredOverviewResponse {
  const { days, fromMs, toMs, userRow, dailySignups, attentionRow, billing, credits, ai } = input;
  const failedPaymentAlerts = billing ? Number(billing.failedPaymentAlerts ?? 0) : 0;

  const response: StoredOverviewResponse = {
    window: { days, fromMs, toMs },
    users: {
      total: Number(userRow?.total ?? 0),
      newInWindow: Number(userRow?.newInWindow ?? 0),
      verified: Number(userRow?.verified ?? 0),
      banned: Number(userRow?.banned ?? 0),
      dailySignups: dailySignups.map((r) => ({
        day: r.day,
        count: Number(r.count),
      })),
    },
    attention: {
      pendingApprovals: Number(attentionRow?.pendingApprovals ?? 0),
      failedPaymentAlerts,
      failedNewsletterSyncs: Number(attentionRow?.failedNewsletterSyncs ?? 0),
    },
  };

  if (billing) {
    response.subscriptions = billing.subscriptions.map((r) => ({
      currency: r.currency,
      activeCount: Number(r.activeCount),
      contractedListMrrCents: Number(r.contractedListMrrCents),
      cancelScheduledCount: Number(r.cancelScheduledCount),
    }));
    response.revenue = {
      byCurrency: billing.revenueByCurrency.map((r) => ({
        currency: r.currency,
        payments: Number(r.payments),
        grossCents: Number(r.grossCents),
        refundedCents: Number(r.refundedCents),
        netCents: Number(r.netCents),
      })),
      daily: billing.revenueDaily.map((r) => ({
        day: r.day,
        currency: r.currency,
        grossCents: Number(r.grossCents),
        netCents: Number(r.netCents),
      })),
    };
  }

  if (credits) {
    const flowRow = credits.flowRow;
    const granted = Number(flowRow?.granted ?? 0);
    const directConsumed = Number(flowRow?.directConsumed ?? 0);
    const aiReserved = Number(flowRow?.aiReserved ?? 0);
    const aiReleased = Number(flowRow?.aiReleased ?? 0);
    const aiNetConsumed = aiReserved - aiReleased;
    const totalNetConsumed = directConsumed + aiNetConsumed;

    const liabilityRow = credits.liabilityRow;
    response.credits = {
      flow: {
        granted,
        directConsumed,
        aiReserved,
        aiReleased,
        aiNetConsumed,
        totalNetConsumed,
        expired: Number(flowRow?.expired ?? 0),
        refunded: Number(flowRow?.refunded ?? 0),
        netAdminAdjustments: Number(flowRow?.netAdminAdjustments ?? 0),
      },
      liability: {
        activeSpendable: Number(liabilityRow?.activeSpendable ?? 0),
        expiringNext7d: Number(liabilityRow?.expiringNext7d ?? 0),
        totalDebt: Number(liabilityRow?.totalDebt ?? 0),
      },
      dailyFlow: credits.dailyFlow.map((r) => ({
        day: r.day,
        granted: Number(r.granted),
        consumed: Number(r.consumed),
        expired: Number(r.expired),
      })),
    };
  }

  if (ai) {
    const aiRow = ai.row;
    const succeeded = Number(aiRow?.succeeded ?? 0);
    const failed = Number(aiRow?.failed ?? 0);
    const terminal = succeeded + failed;
    response.ai = {
      totalTasks: Number(aiRow?.totalTasks ?? 0),
      succeeded,
      failed,
      inFlight: Number(aiRow?.inFlight ?? 0),
      successRate: terminal > 0 ? succeeded / terminal : null,
    };
  }

  return response;
}
