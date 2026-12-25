import { z } from "zod";
import {
  adminCreditAdjustResultSchema,
  appSettingDefaults,
  appSettingRecordSchema,
  type AdminCreditAdjustInput,
  type AdminCreditAdjustResult,
  type AdminNotificationSendInput,
  type AppSettingKey,
  type AppSettingRecord,
} from "../lib/admin-contract";
import type { AdminActor, AdminMutationSpec } from "./admin-engine";
import {
  adminRedemptionCodeSchema,
  type AdminCreateRedemptionCode,
  type AdminRedemptionCode,
  type AdminUserAction,
} from "./api";
import { getStore } from "./data";
import { getEnv } from "./env";
import { cleanupFiles } from "./files";
import { hashApiKey } from "./http-context";
import { retryJob } from "./jobs";
import { retryNewsletter } from "./newsletter";
import { retryPaymentAlert } from "./payment-alerts";
import { generateRedemptionCode, normalizeRedemptionCode } from "./redemption-code";

export const pageOffset = z
  .string()
  .regex(/^[0-9]{1,7}$/)
  .default("0")
  .transform(Number);

export function extractDryRun(raw: unknown): { dryRun: boolean; rest: unknown } {
  if (raw && typeof raw === "object" && !Array.isArray(raw) && "dryRun" in raw) {
    const { dryRun, ...rest } = raw as Record<string, unknown>;
    return { dryRun: dryRun === true, rest };
  }
  return { dryRun: false, rest: raw };
}

export function extractControlFields(raw: unknown): {
  dryRun: boolean;
  reason?: string;
  rest: unknown;
} {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    const { dryRun, reason, ...rest } = record;
    return {
      dryRun: dryRun === true,
      reason: typeof reason === "string" && reason.trim().length > 0 ? reason.trim() : undefined,
      rest,
    };
  }
  return { dryRun: false, rest: raw };
}

type NonRoleAdminUserAction = Exclude<AdminUserAction, { action: "set-role" }>;

export async function executeCreditAdjustment(params: {
  actor: AdminActor;
  input: Pick<
    AdminCreditAdjustInput,
    "userId" | "delta" | "reason" | "expiresInDays" | "allowDebt"
  >;
  sourceKey: string;
  idempotencyKey: string | null;
  approvalId: string | null;
}): Promise<
  | { ok: true; result: AdminCreditAdjustResult }
  | { ok: false; reason: "user_not_found" | "insufficient_credits" }
> {
  const { actor, input, sourceKey, idempotencyKey, approvalId } = params;
  const expiresAt =
    input.expiresInDays != null ? Date.now() + input.expiresInDays * 86_400_000 : null;
  const adjusted = await getStore().adminControl.adjustCredits({
    targetUserId: input.userId,
    delta: input.delta,
    sourceKey,
    expiresAt,
    allowDebt: input.allowDebt,
    now: Date.now(),
    audit: {
      actorId: actor.actorId,
      keyId: actor.keyId,
      channel: actor.channel,
      operation: "credits.adjust",
      outcome: "ok",
      requestId: actor.requestId,
      targetType: "user",
      targetId: input.userId,
      reason: input.reason,
      idempotencyKey,
      approvalId,
    },
  });
  if (!adjusted.ok) {
    return { ok: false, reason: adjusted.reason };
  }
  return {
    ok: true,
    result: adminCreditAdjustResultSchema.parse({
      ok: true,
      userId: input.userId,
      delta: input.delta,
      ledgerId: adjusted.ledgerId,
      balanceAfter: adjusted.balanceAfter,
      debtAfter: adjusted.debtAfter,
      expiresAt,
    }),
  };
}

export async function executeSettingUpdate(params: {
  actor: AdminActor;
  key: AppSettingKey;
  value: unknown;
  expectedVersion?: number;
  reason: string;
  idempotencyKey: string | null;
  approvalId: string | null;
}): Promise<{ ok: true; record: AppSettingRecord } | { ok: false; reason: "version_conflict" }> {
  const { actor, key, value, expectedVersion, reason, idempotencyKey, approvalId } = params;
  const upserted = await getStore().adminControl.settings.upsert({
    key,
    valueJson: JSON.stringify(value),
    description: appSettingDefaults[key].description,
    expectedVersion,
    updatedBy: actor.actorId,
    now: Date.now(),
    audit: {
      actorId: actor.actorId,
      keyId: actor.keyId,
      channel: actor.channel,
      operation: "settings.update",
      outcome: "ok",
      requestId: actor.requestId,
      targetType: "setting",
      targetId: key,
      reason,
      idempotencyKey,
      approvalId,
    },
  });
  if (!upserted.ok) {
    return { ok: false, reason: "version_conflict" };
  }
  return { ok: true, record: appSettingRecordSchema.parse(upserted.record) };
}

export async function executeRedemptionCreate(params: {
  actorId: string;
  input: AdminCreateRedemptionCode;
}): Promise<{ rawCode: string; publicRecord: AdminRedemptionCode }> {
  const { actorId, input } = params;
  const rawCode = generateRedemptionCode();
  const codeHash = await hashApiKey(normalizeRedemptionCode(rawCode));
  const expiresAt =
    input.expiresInDays != null ? Date.now() + input.expiresInDays * 86_400_000 : null;
  const record = await getStore().redemptions.createCode({
    id: crypto.randomUUID(),
    name: input.name,
    codeHash,
    credits: input.credits,
    maxTotalClaims: input.maxTotalClaims,
    maxPerUser: input.maxPerUser,
    lotTtlDays: input.lotTtlDays ?? null,
    expiresAt,
    createdBy: actorId,
  });
  return {
    rawCode,
    publicRecord: adminRedemptionCodeSchema.parse(record),
  };
}

export function buildJobRetrySpec(params: {
  id: string;
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
}): AdminMutationSpec {
  const { id, dryRun, idempotencyKeyOverride } = params;
  return {
    operation: "jobs.retry",
    requiredScope: "ops:retry",
    targetType: "mail_job",
    targetId: id,
    reason: "retry_mail_job",
    payload: { id },
    dryRun,
    idempotencyKeyOverride,
    preview: async () => ({ id }),
    execute: async () => {
      try {
        const status = await retryJob(id);
        if (status === "missing") return { status: 404, body: { error: "not found" } };
        if (status !== "queued") {
          return { status: 409, body: { error: "job is active or expired" } };
        }
        return { status: 200, body: { status } };
      } catch {
        return { status: 503, body: { error: "retry temporarily unavailable" } };
      }
    },
  };
}

export function buildAlertRetrySpec(params: {
  id: string;
  acknowledgeDuplicateRisk: true;
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
}): AdminMutationSpec {
  const { id, acknowledgeDuplicateRisk, dryRun, idempotencyKeyOverride } = params;
  return {
    operation: "alerts.retry",
    capability: "billing",
    requiredScope: "ops:retry",
    targetType: "payment_alert",
    targetId: id,
    reason: "retry_payment_alert",
    payload: { id, acknowledgeDuplicateRisk },
    dryRun,
    idempotencyKeyOverride,
    preview: async () => {
      const alert = await getStore().paymentAlerts.find(id);
      return {
        found: Boolean(alert),
        id,
        status: alert?.status ?? null,
        attempts: alert?.attempts ?? null,
      };
    },
    execute: async () => {
      try {
        if (!(await retryPaymentAlert(id))) {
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
          body: { error: "Configure the original payment alert destination before retrying" },
        };
      }
      return { status: 200, body: { ok: true } };
    },
  };
}

export function buildNewsletterRetrySpec(params: {
  id: string;
  confirmation: "RETRY";
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
}): AdminMutationSpec {
  const { id, confirmation, dryRun, idempotencyKeyOverride } = params;
  return {
    operation: "newsletter.retry",
    capability: "newsletter",
    requiredScope: "ops:retry",
    targetType: "newsletter",
    targetId: id,
    reason: "retry_newsletter_sync",
    payload: { id, confirmation },
    dryRun,
    idempotencyKeyOverride,
    preview: async () => {
      const record = await getStore().newsletter.find(id);
      return {
        found: Boolean(record),
        id,
        syncStatus: record?.syncStatus ?? null,
        attempts: record?.syncAttempts ?? null,
      };
    },
    execute: async () => {
      try {
        return (await retryNewsletter(id))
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
  };
}

export function buildStorageCleanupSpec(params: {
  cursor?: string;
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
}): AdminMutationSpec {
  const { cursor, dryRun, idempotencyKeyOverride } = params;
  return {
    operation: "storage.cleanup",
    capability: "files",
    requiredScope: "ops:retry",
    targetType: "storage",
    targetId: cursor ?? "batch",
    reason: "storage_cleanup",
    payload: { cursor: cursor ?? null },
    dryRun,
    idempotencyKeyOverride,
    preview: async () => ({ cursor: cursor ?? null }),
    execute: async () => {
      try {
        const result = await cleanupFiles(getStore().files, getEnv().BUCKET, cursor);
        return { status: 200, body: result };
      } catch {
        return { status: 503, body: { error: "maintenance temporarily unavailable" } };
      }
    },
  };
}

export function buildNotificationSendSpec(params: {
  input: Pick<AdminNotificationSendInput, "userId" | "type" | "title" | "body" | "reason">;
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
}): AdminMutationSpec {
  const { input, dryRun, idempotencyKeyOverride } = params;
  return {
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
    dryRun,
    idempotencyKeyOverride,
    preview: async () => {
      const user = await getStore().users.find(input.userId);
      return {
        userFound: Boolean(user),
        userId: input.userId,
        type: input.type,
        title: input.title,
      };
    },
    execute: async () => {
      const store = getStore();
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
        body: { ok: true, id, userId: input.userId, type: input.type, title: input.title },
        afterJson: JSON.stringify({ id, type: input.type, title: input.title }),
      };
    },
  };
}

export function buildRedemptionCreateSpec(params: {
  actor: AdminActor;
  input: AdminCreateRedemptionCode;
  reason?: string;
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
}): AdminMutationSpec {
  const { actor, input, reason, dryRun, idempotencyKeyOverride } = params;
  return {
    operation: "redemptions.create",
    capability: "credits",
    requiredScope: "redemptions:write",
    riskContext: {
      credits: input.credits,
      maxTotalClaims: input.maxTotalClaims,
    },
    targetType: "redemption_code",
    targetId: input.name,
    reason: reason ?? `create_redemption_code:${input.name}`,
    payload: input,
    dryRun,
    idempotencyKeyOverride,
    preview: async () => ({
      name: input.name,
      credits: input.credits,
      maxTotalClaims: input.maxTotalClaims,
      totalCreditsExposure: input.credits * input.maxTotalClaims,
      maxPerUser: input.maxPerUser,
      lotTtlDays: input.lotTtlDays ?? null,
      expiresInDays: input.expiresInDays ?? null,
    }),
    // Never persist the raw redemption code in admin_idempotency cache.
    redactForCache: (res) => ({
      record: (res as { record?: unknown }).record,
      codeRedacted: true,
    }),
    execute: async () => {
      const { rawCode, publicRecord } = await executeRedemptionCreate({
        actorId: actor.actorId,
        input,
      });
      return {
        status: 201,
        body: { code: rawCode, record: publicRecord },
        afterJson: JSON.stringify({ record: publicRecord }),
      };
    },
  };
}

export function buildRedemptionRevokeSpec(params: {
  id: string;
  reason?: string;
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
}): AdminMutationSpec {
  const { id, reason, dryRun, idempotencyKeyOverride } = params;
  return {
    operation: "redemptions.revoke",
    capability: "credits",
    requiredScope: "redemptions:write",
    targetType: "redemption_code",
    targetId: id,
    reason: reason ?? "revoke_redemption_code",
    payload: { id },
    dryRun,
    idempotencyKeyOverride,
    preview: async () => ({ id }),
    execute: async () => {
      const revoked = await getStore().redemptions.revokeCode(id);
      return {
        status: 200,
        body: { ok: true, revoked },
        afterJson: JSON.stringify({ id, revoked }),
      };
    },
  };
}

export function buildSettingUpdateSpec(params: {
  actor: AdminActor;
  key: AppSettingKey;
  value: unknown;
  expectedVersion?: number;
  reason: string;
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
}): AdminMutationSpec {
  const { actor, key, value, expectedVersion, reason, dryRun, idempotencyKeyOverride } = params;
  return {
    operation: "settings.update",
    requiredScope: "settings:write",
    riskContext: { key },
    targetType: "setting",
    targetId: key,
    reason,
    payload: { key, value, expectedVersion },
    dryRun,
    idempotencyKeyOverride,
    preview: async () => {
      const current = await getStore().adminControl.settings.get(key);
      return {
        key,
        currentVersion: current?.version ?? 0,
        currentValue: current?.value ?? appSettingDefaults[key].value,
        nextValue: value,
      };
    },
    execute: async ({ idempotencyKey, approvalId }) => {
      const upserted = await executeSettingUpdate({
        actor,
        key,
        value,
        expectedVersion,
        reason,
        idempotencyKey,
        approvalId,
      });
      if (!upserted.ok) {
        return { status: 409, body: { error: "Setting version conflict" } };
      }
      return {
        status: 200,
        body: { ok: true, setting: upserted.record },
        skipAudit: true,
      };
    },
  };
}

export function buildCreditAdjustSpec(params: {
  actor: AdminActor;
  input: Pick<
    AdminCreditAdjustInput,
    "userId" | "delta" | "reason" | "expiresInDays" | "allowDebt"
  >;
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
  approvalOnly?: boolean;
}): AdminMutationSpec {
  const { actor, input, dryRun, idempotencyKeyOverride, approvalOnly } = params;
  return {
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
    dryRun,
    idempotencyKeyOverride,
    preview: async () => {
      const store = getStore();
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
    execute: approvalOnly
      ? async () => ({ status: 403, body: { error: "Human approval required" } })
      : async ({ idempotencyKey, approvalId }) => {
          const sourceKey = approvalId
            ? `approval:${approvalId}`
            : idempotencyKey
              ? `admin_adjust:${actor.actorId}:${idempotencyKey}`
              : `admin_adjust:${crypto.randomUUID()}`;
          const outcome = await executeCreditAdjustment({
            actor,
            input,
            sourceKey,
            idempotencyKey,
            approvalId,
          });
          if (!outcome.ok) {
            if (outcome.reason === "user_not_found") {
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
            body: outcome.result,
            skipAudit: true,
          };
        },
  };
}

export function buildUserActionSpec(params: {
  actor: AdminActor;
  targetId: string;
  action: NonRoleAdminUserAction;
  reason?: string;
  dryRun?: boolean;
  idempotencyKeyOverride?: string | null;
  approvalOnly?: boolean;
}): AdminMutationSpec {
  const { actor, targetId, action, reason, dryRun, idempotencyKeyOverride, approvalOnly } = params;
  return {
    operation: `users.${action.action}`,
    requiredScope: "users:write",
    targetType: "user",
    targetId,
    reason: reason ?? (action.action === "ban" ? action.reason : action.action),
    payload: action,
    dryRun,
    idempotencyKeyOverride,
    preview: async () => {
      const target = await getStore().admin.detail(targetId);
      return {
        userFound: Boolean(target),
        targetId,
        action: action.action,
        currentlyBanned: target?.banned ?? null,
      };
    },
    execute: approvalOnly
      ? async () => ({ status: 403, body: { error: "Human approval required" } })
      : async () => {
          const changed = await getStore().admin.act(
            actor.actorId,
            actor.sessionId!,
            targetId,
            action,
          );
          if (!changed) {
            return {
              status: 409,
              body: {
                error:
                  "Account unavailable or protected. Refresh the list; you cannot modify your own account.",
              },
            };
          }
          return {
            status: 200,
            body: { ok: true },
            afterJson: JSON.stringify({ action: action.action }),
          };
        },
  };
}
