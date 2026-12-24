import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import * as s from "../../../db/postgres-schema";
import type {
  AdminApprovalRecord,
  AdminApprovalStatus,
  AdminOverviewResponse,
  AppSettingKey,
  AppSettingRecord,
} from "../../../lib/admin-contract";
import {
  adminProfile,
  appSettingDefaults,
  appSettingHighRiskKeys,
  appSettingKeys,
} from "../../../lib/admin-contract";
import type { AdminAuditInput, AdminControlStore, AdminIdempotencyRecord } from "../contracts";
import { getDb, type PostgresTransaction } from "./client";
import { ensureCredits } from "./credits";

const SEVEN_DAYS_MS = 7 * 86_400_000;

type RawIdempotencyRow = {
  id: string;
  actor_id: string;
  operation: string;
  idempotency_key: string;
  payload_hash: string;
  status: "in_progress" | "completed" | "failed";
  response_status: string | number | null;
  response_json: string | null;
  created_at: string | number;
  updated_at: string | number;
  expires_at: string | number;
};

type RawApprovalRow = {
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
  reviewed_at: string | number | null;
  executed_at: string | number | null;
  result_json: string | null;
  error_text: string | null;
  expires_at: string | number;
  created_at: string | number;
  updated_at: string | number;
};

type RawSettingRow = {
  key: string;
  value_json: string;
  version: string | number;
  description: string | null;
  updated_by: string | null;
  updated_at: string | number | null;
};

function toNullableNumber(value: string | number | null | undefined): number | null {
  return value === null || value === undefined ? null : Number(value);
}

async function insertAudit(tx: PostgresTransaction, audit: AdminAuditInput, now: number) {
  await tx.execute(
    sql`INSERT INTO admin_audit_log (
      id, actor_id, key_id, channel, operation, outcome, request_id,
      target_type, target_id, reason, before_json, after_json, idempotency_key, approval_id,
      created_at
    ) VALUES (
      ${crypto.randomUUID()},
      ${audit.actorId},
      ${audit.keyId},
      ${audit.channel},
      ${audit.operation},
      ${audit.outcome},
      ${audit.requestId},
      ${audit.targetType ?? null},
      ${audit.targetId ?? null},
      ${audit.reason ?? null},
      ${audit.beforeJson ?? null},
      ${audit.afterJson ?? null},
      ${audit.idempotencyKey ?? null},
      ${audit.approvalId ?? null},
      ${now}
    )`,
  );
}

function mapIdempotencyRow(row: RawIdempotencyRow): AdminIdempotencyRecord {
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

function mapApprovalRow(row: RawApprovalRow): AdminApprovalRecord {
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

function mapSettingRow(key: AppSettingKey, row?: RawSettingRow): AppSettingRecord {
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

export function adminControlStore(): AdminControlStore {
  const db = getDb();

  return {
    idempotency: {
      async claim({ id, actorId, operation, idempotencyKey, payloadHash, now, expiresAt }) {
        return db.transaction(async (tx) => {
          await tx.execute(
            sql`DELETE FROM admin_idempotency
              WHERE actor_id = ${actorId}
                AND operation = ${operation}
                AND idempotency_key = ${idempotencyKey}
                AND expires_at <= ${now}`,
          );
          const inserted = await tx.execute<{ id: string }>(
            sql`INSERT INTO admin_idempotency (
                id, actor_id, operation, idempotency_key, payload_hash,
                status, created_at, updated_at, expires_at
              ) VALUES (
                ${id}, ${actorId}, ${operation}, ${idempotencyKey}, ${payloadHash},
                'in_progress', ${now}, ${now}, ${expiresAt}
              )
              ON CONFLICT (actor_id, operation, idempotency_key) DO NOTHING
              RETURNING id`,
          );
          if (inserted.rows.length === 1) {
            return { claimed: true as const, id };
          }
          const existingResult = await tx.execute<RawIdempotencyRow>(
            sql`SELECT * FROM admin_idempotency
              WHERE actor_id = ${actorId}
                AND operation = ${operation}
                AND idempotency_key = ${idempotencyKey}
              LIMIT 1`,
          );
          const existingRow = existingResult.rows[0];
          if (!existingRow) {
            throw new Error("Idempotency claim failed to locate existing record");
          }
          return { claimed: false as const, existing: mapIdempotencyRow(existingRow) };
        });
      },

      async complete({ id, status, responseStatus, responseJson, now }) {
        await db.execute(
          sql`UPDATE admin_idempotency
            SET status = ${status},
                response_status = ${responseStatus},
                response_json = ${responseJson},
                updated_at = ${now}
            WHERE id = ${id}`,
        );
      },

      async release(id) {
        await db.execute(
          sql`DELETE FROM admin_idempotency WHERE id = ${id} AND status = 'in_progress'`,
        );
      },
    },

    approvals: {
      async create(input, audit) {
        return db.transaction(async (tx) => {
          const inserted = await tx.execute<RawApprovalRow>(
            sql`INSERT INTO admin_approval (
                id, operation, risk_tier, target_type, target_id,
                payload_json, payload_hash, reason, status,
                requester_id, requester_key_id, requester_channel, idempotency_key,
                expires_at, created_at, updated_at
              ) VALUES (
                ${input.id}, ${input.operation}, ${input.riskTier}, ${input.targetType}, ${input.targetId},
                ${input.payloadJson}, ${input.payloadHash}, ${input.reason}, 'pending',
                ${input.requesterId}, ${input.requesterKeyId}, ${input.requesterChannel}, ${input.idempotencyKey},
                ${input.expiresAt}, ${input.now}, ${input.now}
              )
              RETURNING *`,
          );
          const created = inserted.rows[0];
          if (!created) {
            throw new Error("Failed to create admin approval record");
          }
          await insertAudit(tx, audit, input.now);
          return mapApprovalRow(created);
        });
      },

      async find(id) {
        const result = await db.execute<RawApprovalRow>(
          sql`SELECT * FROM admin_approval WHERE id = ${id} LIMIT 1`,
        );
        const row = result.rows[0];
        return row ? mapApprovalRow(row) : undefined;
      },

      async list({ status, requesterId, limit, offset }) {
        const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
        const safeOffset = Math.max(0, Math.floor(offset));
        const conditions: SQL[] = [];
        if (status) {
          conditions.push(sql`status = ${status}`);
        }
        if (requesterId) {
          conditions.push(sql`requester_id = ${requesterId}`);
        }
        const whereClause =
          conditions.length > 0 ? sql`WHERE ${sql.join(conditions, sql` AND `)}` : sql.empty();
        const result = await db.execute<RawApprovalRow>(
          sql`SELECT * FROM admin_approval ${whereClause}
            ORDER BY created_at DESC, id DESC
            LIMIT ${safeLimit + 1} OFFSET ${safeOffset}`,
        );
        const rows = result.rows;
        return {
          approvals: rows.slice(0, safeLimit).map(mapApprovalRow),
          next: rows.length > safeLimit ? String(safeOffset + safeLimit) : null,
        };
      },

      async review({ id, decision, reviewerId, reviewerSessionId, note, now, audit }) {
        return db.transaction(async (tx) => {
          const [actor] = await tx.select().from(s.user).where(eq(s.user.id, reviewerId)).limit(1);
          const [auth] = await tx
            .select({ id: s.session.id })
            .from(s.session)
            .where(
              and(
                eq(s.session.id, reviewerSessionId),
                eq(s.session.userId, reviewerId),
                sql`${s.session.expiresAt} > now()`,
              ),
            )
            .limit(1);
          if (
            !auth ||
            !actor ||
            actor.deletionStartedAt !== null ||
            adminProfile(actor.role) !== "admin" ||
            (actor.banned && (!actor.banExpires || actor.banExpires.getTime() > now))
          ) {
            return undefined;
          }

          // Enforce channel-aware self-review guard atomically on the pending row.
          const updated = await tx.execute<RawApprovalRow>(
            sql`UPDATE admin_approval
              SET status = ${decision},
                  reviewer_id = ${reviewerId},
                  review_note = ${note},
                  reviewed_at = ${now},
                  updated_at = ${now}
              WHERE id = ${id}
                AND status = 'pending'
                AND expires_at > ${now}
                AND (requester_channel IN ('api', 'mcp') OR requester_id <> ${reviewerId})
              RETURNING *`,
          );
          const row = updated.rows[0];
          if (!row) {
            return undefined;
          }
          await insertAudit(tx, audit, now);
          return mapApprovalRow(row);
        });
      },

      async claimExecution({ id, lease, leaseUntil, now }) {
        const result = await db.execute<RawApprovalRow>(
          sql`UPDATE admin_approval
            SET status = 'executing',
                execution_lease = ${lease},
                execution_lease_until = ${leaseUntil},
                updated_at = ${now}
            WHERE id = ${id}
              AND (
                (status = 'approved' AND expires_at > ${now})
                OR (status = 'executing' AND execution_lease_until <= ${now})
              )
            RETURNING *`,
        );
        const row = result.rows[0];
        return row ? mapApprovalRow(row) : undefined;
      },

      async settleExecution({ id, lease, status, resultJson, errorText, now, audit }) {
        return db.transaction(async (tx) => {
          const updated = await tx.execute<{ id: string }>(
            sql`UPDATE admin_approval
              SET status = ${status},
                  executed_at = ${now},
                  result_json = ${resultJson},
                  error_text = ${errorText},
                  execution_lease = NULL,
                  execution_lease_until = NULL,
                  updated_at = ${now}
              WHERE id = ${id}
                AND status = 'executing'
                AND execution_lease = ${lease}
              RETURNING id`,
          );
          if (updated.rows.length !== 1) {
            return false;
          }
          await insertAudit(tx, audit, now);
          return true;
        });
      },
    },

    settings: {
      async list() {
        const result = await db.execute<RawSettingRow>(
          sql`SELECT key, value_json, version, description, updated_by, updated_at FROM app_setting`,
        );
        const rowsByKey = new Map<string, RawSettingRow>();
        for (const row of result.rows) {
          rowsByKey.set(row.key, row);
        }
        return appSettingKeys.map((key) => mapSettingRow(key, rowsByKey.get(key)));
      },

      async get(key) {
        if (!appSettingKeys.includes(key)) return undefined;
        const result = await db.execute<RawSettingRow>(
          sql`SELECT key, value_json, version, description, updated_by, updated_at
            FROM app_setting
            WHERE key = ${key}
            LIMIT 1`,
        );
        return mapSettingRow(key, result.rows[0]);
      },

      async upsert({ key, valueJson, description, expectedVersion, updatedBy, now, audit }) {
        return db.transaction(async (tx) => {
          let updated: RawSettingRow | undefined;
          if (expectedVersion === 0) {
            const result = await tx.execute<RawSettingRow>(
              sql`INSERT INTO app_setting (key, value_json, version, description, updated_by, updated_at)
                VALUES (${key}, ${valueJson}, 1, ${description ?? appSettingDefaults[key].description}, ${updatedBy}, ${now})
                ON CONFLICT (key) DO NOTHING
                RETURNING key, value_json, version, description, updated_by, updated_at`,
            );
            updated = result.rows[0];
          } else if (expectedVersion === undefined) {
            const result = await tx.execute<RawSettingRow>(
              sql`INSERT INTO app_setting (key, value_json, version, description, updated_by, updated_at)
                VALUES (${key}, ${valueJson}, 1, ${description ?? appSettingDefaults[key].description}, ${updatedBy}, ${now})
                ON CONFLICT (key) DO UPDATE SET
                  value_json = EXCLUDED.value_json,
                  description = COALESCE(${description}, app_setting.description),
                  version = app_setting.version + 1,
                  updated_by = EXCLUDED.updated_by,
                  updated_at = EXCLUDED.updated_at
                RETURNING key, value_json, version, description, updated_by, updated_at`,
            );
            updated = result.rows[0];
          } else {
            const result = await tx.execute<RawSettingRow>(
              sql`UPDATE app_setting
                SET value_json = ${valueJson},
                    description = COALESCE(${description}, description),
                    version = version + 1,
                    updated_by = ${updatedBy},
                    updated_at = ${now}
                WHERE key = ${key} AND version = ${expectedVersion}
                RETURNING key, value_json, version, description, updated_by, updated_at`,
            );
            updated = result.rows[0];
          }

          if (!updated) {
            return { ok: false as const, reason: "version_conflict" as const };
          }
          await insertAudit(tx, audit, now);
          return { ok: true as const, record: mapSettingRow(key, updated) };
        });
      },
    },

    async adjustCredits({ targetUserId, delta, sourceKey, expiresAt, allowDebt, now, audit }) {
      return db.transaction(async (tx) => {
        const [targetUser] = await tx
          .select({ id: s.user.id })
          .from(s.user)
          .where(and(eq(s.user.id, targetUserId), isNull(s.user.deletionStartedAt)))
          .limit(1);
        if (!targetUser) {
          return { ok: false as const, reason: "user_not_found" as const };
        }

        const account = await ensureCredits(tx, targetUserId, now);
        const before = { credits: Number(account.credits), creditDebt: Number(account.creditDebt) };

        const existingResult = await tx.execute<{
          id: string;
          balance_after: string | number;
          debt_after: string | number;
        }>(
          sql`SELECT id, balance_after, debt_after
            FROM credit_ledger
            WHERE source_key = ${sourceKey}
            LIMIT 1`,
        );
        const existing = existingResult.rows[0];
        if (existing) {
          return {
            ok: true as const,
            replayed: true,
            ledgerId: existing.id,
            balanceAfter: Number(existing.balance_after),
            debtAfter: Number(existing.debt_after),
            before,
          };
        }

        if (delta < 0 && !allowDebt && (account.creditDebt > 0 || account.credits < -delta)) {
          return { ok: false as const, reason: "insufficient_credits" as const };
        }

        const ledgerId = crypto.randomUUID();
        const kind = delta > 0 ? "admin_grant" : "admin_debit";
        const inserted = await tx.execute<{ id: string }>(
          sql`INSERT INTO credit_ledger (id, user_id, amount, kind, source_key, expires_at, created_at)
            VALUES (${ledgerId}, ${targetUserId}, ${delta}, ${kind}, ${sourceKey}, ${delta > 0 ? expiresAt : null}, ${now})
            ON CONFLICT DO NOTHING
            RETURNING id`,
        );

        if (inserted.rows.length === 0) {
          const replayResult = await tx.execute<{
            id: string;
            balance_after: string | number;
            debt_after: string | number;
          }>(
            sql`SELECT id, balance_after, debt_after
              FROM credit_ledger
              WHERE source_key = ${sourceKey}
              LIMIT 1`,
          );
          const replay = replayResult.rows[0];
          if (!replay) {
            throw new Error("Credit adjustment failed to persist ledger entry");
          }
          return {
            ok: true as const,
            replayed: true,
            ledgerId: replay.id,
            balanceAfter: Number(replay.balance_after),
            debtAfter: Number(replay.debt_after),
            before,
          };
        }

        // Read back balance_after and debt_after populated by the AFTER INSERT trigger.
        const settledResult = await tx.execute<{
          id: string;
          balance_after: string | number;
          debt_after: string | number;
        }>(
          sql`SELECT id, balance_after, debt_after
            FROM credit_ledger
            WHERE id = ${inserted.rows[0].id}
            LIMIT 1`,
        );
        const settled = settledResult.rows[0];
        const balanceAfter = Number(settled.balance_after);
        const debtAfter = Number(settled.debt_after);

        await insertAudit(
          tx,
          {
            ...audit,
            beforeJson: JSON.stringify(before),
            afterJson: JSON.stringify({ credits: balanceAfter, creditDebt: debtAfter }),
          },
          now,
        );

        return {
          ok: true as const,
          replayed: false,
          ledgerId: settled.id,
          balanceAfter,
          debtAfter,
          before,
        };
      });
    },

    async overview({ days, fromMs, toMs, nowMs, includeBilling, includeCredits, includeAi }) {
      const fromDate = new Date(fromMs);
      const toDate = new Date(toMs);
      const nowDate = new Date(nowMs);

      const [
        userKpiResult,
        dailySignupsResult,
        attentionResult,
        billingResults,
        creditsResults,
        aiResult,
      ] = await Promise.all([
        db.execute<{
          total: string | number;
          newInWindow: string | number;
          verified: string | number;
          banned: string | number;
        }>(
          sql`SELECT
              COUNT(*)::bigint AS total,
              COALESCE(SUM(CASE WHEN created_at >= ${fromDate} AND created_at < ${toDate} THEN 1 ELSE 0 END), 0)::bigint AS "newInWindow",
              COALESCE(SUM(CASE WHEN COALESCE(email_verified, false) THEN 1 ELSE 0 END), 0)::bigint AS verified,
              COALESCE(SUM(CASE WHEN COALESCE(banned, false) AND (ban_expires IS NULL OR ban_expires > ${nowDate}) THEN 1 ELSE 0 END), 0)::bigint AS banned
            FROM "user"
            WHERE deletion_started_at IS NULL`,
        ),
        db.execute<{ day: string; count: string | number }>(
          sql`SELECT
              to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
              COUNT(*)::bigint AS count
            FROM "user"
            WHERE deletion_started_at IS NULL AND created_at >= ${fromDate} AND created_at < ${toDate}
            GROUP BY 1
            ORDER BY 1 ASC`,
        ),
        db.execute<{
          pendingApprovals: string | number;
          failedNewsletterSyncs: string | number;
        }>(
          sql`SELECT
              (SELECT COUNT(*)::bigint FROM admin_approval WHERE status = 'pending' AND expires_at > ${nowMs}) AS "pendingApprovals",
              (SELECT COUNT(*)::bigint FROM newsletter_subscriber WHERE sync_status = 'failed') AS "failedNewsletterSyncs"`,
        ),
        includeBilling
          ? Promise.all([
              db.execute<{
                currency: string;
                activeCount: string | number;
                contractedListMrrCents: string | number;
                cancelScheduledCount: string | number;
              }>(
                sql`SELECT
                    o.currency AS currency,
                    COUNT(*)::bigint AS "activeCount",
                    COALESCE(SUM(
                      CASE
                        WHEN o.interval = 'year' THEN (o.amount_cents / 12)::bigint
                        WHEN o.interval = 'month' THEN o.amount_cents
                        ELSE 0
                      END
                    ), 0)::bigint AS "contractedListMrrCents",
                    COALESCE(SUM(CASE WHEN COALESCE(s.cancel_at_period_end, false) THEN 1 ELSE 0 END), 0)::bigint AS "cancelScheduledCount"
                  FROM billing_subscription s
                  JOIN billing_order o ON o.id = s.order_id
                  WHERE s.status IN ('active', 'trialing')
                    AND EXISTS (SELECT 1 FROM settled_payment p WHERE p.order_id = s.order_id)
                  GROUP BY o.currency
                  ORDER BY o.currency ASC`,
              ),
              db.execute<{
                currency: string;
                payments: string | number;
                grossCents: string | number;
                refundedCents: string | number;
                netCents: string | number;
              }>(
                sql`SELECT
                    o.currency AS currency,
                    COUNT(*)::bigint AS payments,
                    COALESCE(SUM(p.amount_cents), 0)::bigint AS "grossCents",
                    COALESCE(SUM(p.refunded_cents), 0)::bigint AS "refundedCents",
                    COALESCE(SUM(p.amount_cents - p.refunded_cents), 0)::bigint AS "netCents"
                  FROM settled_payment p
                  JOIN billing_order o ON o.id = p.order_id
                  WHERE p.created_at >= ${fromMs} AND p.created_at < ${toMs}
                  GROUP BY o.currency
                  ORDER BY o.currency ASC`,
              ),
              db.execute<{
                day: string;
                currency: string;
                grossCents: string | number;
                netCents: string | number;
              }>(
                sql`SELECT
                    to_char(date_trunc('day', to_timestamp(p.created_at / 1000.0) AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
                    o.currency AS currency,
                    COALESCE(SUM(p.amount_cents), 0)::bigint AS "grossCents",
                    COALESCE(SUM(p.amount_cents - p.refunded_cents), 0)::bigint AS "netCents"
                  FROM settled_payment p
                  JOIN billing_order o ON o.id = p.order_id
                  WHERE p.created_at >= ${fromMs} AND p.created_at < ${toMs}
                  GROUP BY 1, o.currency
                  ORDER BY 1 ASC, o.currency ASC`,
              ),
              db.execute<{ failedPaymentAlerts: string | number }>(
                sql`SELECT COUNT(*)::bigint AS "failedPaymentAlerts"
                  FROM payment_alert
                  WHERE status = 'failed'`,
              ),
            ])
          : Promise.resolve(null),
        includeCredits
          ? Promise.all([
              db.execute<{
                granted: string | number;
                directConsumed: string | number;
                aiReserved: string | number;
                aiReleased: string | number;
                expired: string | number;
                refunded: string | number;
                netAdminAdjustments: string | number;
              }>(
                sql`SELECT
                    COALESCE(SUM(CASE WHEN amount > 0 AND kind <> 'release' THEN amount ELSE 0 END), 0)::bigint AS granted,
                    COALESCE(SUM(CASE WHEN kind = 'consume' THEN -amount ELSE 0 END), 0)::bigint AS "directConsumed",
                    COALESCE(SUM(CASE WHEN kind = 'reserve' THEN -amount ELSE 0 END), 0)::bigint AS "aiReserved",
                    COALESCE(SUM(CASE WHEN kind = 'release' THEN amount ELSE 0 END), 0)::bigint AS "aiReleased",
                    COALESCE(SUM(CASE WHEN kind = 'expire' THEN -amount ELSE 0 END), 0)::bigint AS expired,
                    COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE 0 END), 0)::bigint AS refunded,
                    COALESCE(SUM(CASE WHEN kind IN ('admin_grant', 'admin_debit') THEN amount ELSE 0 END), 0)::bigint AS "netAdminAdjustments"
                  FROM credit_ledger
                  WHERE created_at >= ${fromMs} AND created_at < ${toMs}`,
              ),
              db.execute<{
                day: string;
                granted: string | number;
                consumed: string | number;
                expired: string | number;
              }>(
                sql`SELECT
                    to_char(date_trunc('day', to_timestamp(created_at / 1000.0) AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
                    COALESCE(SUM(CASE WHEN amount > 0 AND kind <> 'release' THEN amount ELSE 0 END), 0)::bigint AS granted,
                    COALESCE(SUM(CASE WHEN kind IN ('consume', 'reserve', 'release') THEN -amount ELSE 0 END), 0)::bigint AS consumed,
                    COALESCE(SUM(CASE WHEN kind = 'expire' THEN -amount ELSE 0 END), 0)::bigint AS expired
                  FROM credit_ledger
                  WHERE created_at >= ${fromMs} AND created_at < ${toMs}
                  GROUP BY 1
                  ORDER BY 1 ASC`,
              ),
              db.execute<{
                activeSpendable: string | number;
                expiringNext7d: string | number;
                totalDebt: string | number;
              }>(
                sql`SELECT
                    COALESCE((
                      SELECT SUM(remaining_amount)
                      FROM credit_grant
                      WHERE remaining_amount > 0 AND (expires_at IS NULL OR expires_at > ${nowMs})
                    ), 0)::bigint AS "activeSpendable",
                    COALESCE((
                      SELECT SUM(remaining_amount)
                      FROM credit_grant
                      WHERE remaining_amount > 0 AND expires_at IS NOT NULL AND expires_at > ${nowMs} AND expires_at <= ${nowMs + SEVEN_DAYS_MS}
                    ), 0)::bigint AS "expiringNext7d",
                    COALESCE((
                      SELECT SUM(credit_debt)
                      FROM entitlement
                      WHERE credit_debt > 0
                    ), 0)::bigint AS "totalDebt"`,
              ),
            ])
          : Promise.resolve(null),
        includeAi
          ? db.execute<{
              totalTasks: string | number;
              succeeded: string | number;
              failed: string | number;
              inFlight: string | number;
            }>(
              sql`SELECT
                  COUNT(*)::bigint AS "totalTasks",
                  COALESCE(SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END), 0)::bigint AS succeeded,
                  COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0)::bigint AS failed,
                  COALESCE(SUM(CASE WHEN status IN ('queued', 'running') THEN 1 ELSE 0 END), 0)::bigint AS "inFlight"
                FROM generation_task
                WHERE created_at >= ${fromMs} AND created_at < ${toMs}`,
            )
          : Promise.resolve(null),
      ]);

      const userRow = userKpiResult.rows[0];
      const attentionRow = attentionResult.rows[0];
      const failedPaymentAlerts = billingResults
        ? Number(billingResults[3].rows[0]?.failedPaymentAlerts ?? 0)
        : 0;

      const response: Omit<AdminOverviewResponse, "attention"> & {
        attention: Omit<AdminOverviewResponse["attention"], "failedMailJobs">;
      } = {
        window: { days, fromMs, toMs },
        users: {
          total: Number(userRow?.total ?? 0),
          newInWindow: Number(userRow?.newInWindow ?? 0),
          verified: Number(userRow?.verified ?? 0),
          banned: Number(userRow?.banned ?? 0),
          dailySignups: dailySignupsResult.rows.map((r) => ({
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

      if (billingResults) {
        const [subsRes, revByCurrRes, revDailyRes] = billingResults;
        response.subscriptions = subsRes.rows.map((r) => ({
          currency: r.currency,
          activeCount: Number(r.activeCount),
          contractedListMrrCents: Number(r.contractedListMrrCents),
          cancelScheduledCount: Number(r.cancelScheduledCount),
        }));
        response.revenue = {
          byCurrency: revByCurrRes.rows.map((r) => ({
            currency: r.currency,
            payments: Number(r.payments),
            grossCents: Number(r.grossCents),
            refundedCents: Number(r.refundedCents),
            netCents: Number(r.netCents),
          })),
          daily: revDailyRes.rows.map((r) => ({
            day: r.day,
            currency: r.currency,
            grossCents: Number(r.grossCents),
            netCents: Number(r.netCents),
          })),
        };
      }

      if (creditsResults) {
        const [flowRes, dailyRes, liabilityRes] = creditsResults;
        const flowRow = flowRes.rows[0];
        const granted = Number(flowRow?.granted ?? 0);
        const directConsumed = Number(flowRow?.directConsumed ?? 0);
        const aiReserved = Number(flowRow?.aiReserved ?? 0);
        const aiReleased = Number(flowRow?.aiReleased ?? 0);
        const aiNetConsumed = aiReserved - aiReleased;
        const totalNetConsumed = directConsumed + aiNetConsumed;

        const liabilityRow = liabilityRes.rows[0];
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
          dailyFlow: dailyRes.rows.map((r) => ({
            day: r.day,
            granted: Number(r.granted),
            consumed: Number(r.consumed),
            expired: Number(r.expired),
          })),
        };
      }

      if (aiResult) {
        const aiRow = aiResult.rows[0];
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
    },
  };
}
