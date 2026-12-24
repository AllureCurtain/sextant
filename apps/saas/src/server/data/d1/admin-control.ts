import type {
  AdminApprovalRecord,
  AdminApprovalStatus,
  AdminOverviewResponse,
  AppSettingKey,
  AppSettingRecord,
} from "../../../lib/admin-contract";
import {
  appSettingDefaults,
  appSettingHighRiskKeys,
  appSettingKeys,
} from "../../../lib/admin-contract";
import type { AdminAuditInput, AdminControlStore, AdminIdempotencyRecord } from "../contracts";
import { requireD1 } from "./binding";
import { getOrCreateEntitlement } from "./credits";

const SEVEN_DAYS_MS = 7 * 86_400_000;

const AUDIT_COLUMNS =
  "id,actor_id,key_id,channel,operation,outcome,request_id,target_type,target_id,reason,before_json,after_json,idempotency_key,approval_id,created_at";

const AUDIT_PLACEHOLDERS = "?,?,?,?,?,?,?,?,?,?,?,?,?,?,?";

type PreparedStatement = ReturnType<ReturnType<typeof requireD1>["prepare"]>;

interface RawIdempotencyRow {
  id: string;
  actor_id: string;
  operation: string;
  idempotency_key: string;
  payload_hash: string;
  status: "in_progress" | "completed" | "failed";
  response_status: number | null;
  response_json: string | null;
  created_at: number;
  updated_at: number;
  expires_at: number;
}

interface RawApprovalRow {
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
  reviewed_at: number | null;
  executed_at: number | null;
  result_json: string | null;
  error_text: string | null;
  expires_at: number;
  created_at: number;
  updated_at: number;
}

interface RawSettingRow {
  key: string;
  value_json: string;
  version: number;
  description: string | null;
  updated_by: string | null;
  updated_at: number | null;
}

function toNullableNumber(value: number | null | undefined): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function auditValues(audit: AdminAuditInput, now: number): (string | number | null)[] {
  return [
    crypto.randomUUID(),
    audit.actorId,
    audit.keyId,
    audit.channel,
    audit.operation,
    audit.outcome,
    audit.requestId,
    audit.targetType ?? null,
    audit.targetId ?? null,
    audit.reason ?? null,
    audit.beforeJson ?? null,
    audit.afterJson ?? null,
    audit.idempotencyKey ?? null,
    audit.approvalId ?? null,
    now,
  ];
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
  return {
    idempotency: {
      async claim({ id, actorId, operation, idempotencyKey, payloadHash, now, expiresAt }) {
        const binding = requireD1();
        const results = await binding.batch([
          binding
            .prepare(
              "DELETE FROM admin_idempotency WHERE actor_id=? AND operation=? AND idempotency_key=? AND expires_at<=?",
            )
            .bind(actorId, operation, idempotencyKey, now),
          binding
            .prepare(
              `INSERT INTO admin_idempotency (id,actor_id,operation,idempotency_key,payload_hash,status,created_at,updated_at,expires_at)
               VALUES (?,?,?,?,?,'in_progress',?,?,?)
               ON CONFLICT(actor_id,operation,idempotency_key) DO NOTHING
               RETURNING id`,
            )
            .bind(id, actorId, operation, idempotencyKey, payloadHash, now, now, expiresAt),
          binding
            .prepare(
              "SELECT * FROM admin_idempotency WHERE actor_id=? AND operation=? AND idempotency_key=?",
            )
            .bind(actorId, operation, idempotencyKey),
        ]);
        if (results[1].results.length === 1) {
          return { claimed: true, id };
        }
        const existingRow = results[2].results[0] as RawIdempotencyRow | undefined;
        if (!existingRow) {
          throw new Error("Idempotency claim failed to locate existing record");
        }
        return { claimed: false, existing: mapIdempotencyRow(existingRow) };
      },

      async complete({ id, status, responseStatus, responseJson, now }) {
        const binding = requireD1();
        await binding
          .prepare(
            "UPDATE admin_idempotency SET status=?, response_status=?, response_json=?, updated_at=? WHERE id=?",
          )
          .bind(status, responseStatus, responseJson, now, id)
          .run();
      },

      async release(id) {
        const binding = requireD1();
        await binding
          .prepare("DELETE FROM admin_idempotency WHERE id=? AND status='in_progress'")
          .bind(id)
          .run();
      },
    },

    approvals: {
      async create(input, audit) {
        const binding = requireD1();
        const results = await binding.batch([
          binding
            .prepare(
              `INSERT INTO admin_approval (
                 id,operation,risk_tier,target_type,target_id,payload_json,payload_hash,reason,
                 status,requester_id,requester_key_id,requester_channel,idempotency_key,
                 expires_at,created_at,updated_at
               ) VALUES (?,?,?,?,?,?,?,?,'pending',?,?,?,?,?,?,?)
               RETURNING *`,
            )
            .bind(
              input.id,
              input.operation,
              input.riskTier,
              input.targetType,
              input.targetId,
              input.payloadJson,
              input.payloadHash,
              input.reason,
              input.requesterId,
              input.requesterKeyId,
              input.requesterChannel,
              input.idempotencyKey,
              input.expiresAt,
              input.now,
              input.now,
            ),
          binding
            .prepare(
              `INSERT INTO admin_audit_log (${AUDIT_COLUMNS}) VALUES (${AUDIT_PLACEHOLDERS})`,
            )
            .bind(...auditValues(audit, input.now)),
        ]);
        const created = results[0].results[0] as RawApprovalRow | undefined;
        if (!created) {
          throw new Error("Failed to create admin approval record");
        }
        return mapApprovalRow(created);
      },

      async find(id) {
        const binding = requireD1();
        const row = await binding
          .prepare("SELECT * FROM admin_approval WHERE id=? LIMIT 1")
          .bind(id)
          .first<RawApprovalRow>();
        return row ? mapApprovalRow(row) : undefined;
      },

      async list({ status, requesterId, limit, offset }) {
        const binding = requireD1();
        const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
        const safeOffset = Math.max(0, Math.floor(offset));
        const clauses: string[] = [];
        const params: (string | number)[] = [];
        if (status) {
          clauses.push("status=?");
          params.push(status);
        }
        if (requesterId) {
          clauses.push("requester_id=?");
          params.push(requesterId);
        }
        const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
        const result = await binding
          .prepare(
            `SELECT * FROM admin_approval ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
          )
          .bind(...params, safeLimit + 1, safeOffset)
          .all<RawApprovalRow>();
        const rows = result.results;
        return {
          approvals: rows.slice(0, safeLimit).map(mapApprovalRow),
          next: rows.length > safeLimit ? String(safeOffset + safeLimit) : null,
        };
      },

      async review({ id, decision, reviewerId, reviewerSessionId, note, now, audit }) {
        const binding = requireD1();
        // Atomically verify reviewer is an active full admin with a live session,
        // enforce channel-aware self-review guard, and transition pending approval.
        const results = await binding.batch([
          binding
            .prepare(
              `UPDATE admin_approval
               SET status=?, reviewer_id=?, review_note=?, reviewed_at=?, updated_at=?
               WHERE id=?
                 AND status='pending'
                 AND expires_at>?
                 AND (requester_channel IN ('api','mcp') OR requester_id<>?)
                 AND EXISTS (
                   SELECT 1 FROM "user" actor
                   JOIN session auth ON auth.user_id=actor.id
                   WHERE actor.id=?
                     AND auth.id=?
                     AND auth.expires_at>?
                     AND actor.deletion_started_at IS NULL
                     AND (','||coalesce(actor.role,'')||',') LIKE '%,admin,%'
                     AND (','||actor.role||',') NOT LIKE '%,support,%'
                     AND (','||actor.role||',') NOT LIKE '%,billing_ops,%'
                     AND (','||actor.role||',') NOT LIKE '%,readonly_admin,%'
                     AND (coalesce(actor.banned,0)=0 OR actor.ban_expires<=?)
                 )
               RETURNING *`,
            )
            .bind(
              decision,
              reviewerId,
              note,
              now,
              now,
              id,
              now,
              reviewerId,
              reviewerId,
              reviewerSessionId,
              now,
              now,
            ),
          binding
            .prepare(
              `INSERT INTO admin_audit_log (${AUDIT_COLUMNS})
               SELECT ${AUDIT_PLACEHOLDERS}
               WHERE changes() = 1`,
            )
            .bind(...auditValues(audit, now)),
        ]);
        const updated = results[0].results[0] as RawApprovalRow | undefined;
        return updated ? mapApprovalRow(updated) : undefined;
      },

      async claimExecution({ id, lease, leaseUntil, now }) {
        const binding = requireD1();
        const row = await binding
          .prepare(
            `UPDATE admin_approval
             SET status='executing', execution_lease=?, execution_lease_until=?, updated_at=?
             WHERE id=?
               AND ((status='approved' AND expires_at>?) OR (status='executing' AND execution_lease_until<=?))
             RETURNING *`,
          )
          .bind(lease, leaseUntil, now, id, now, now)
          .first<RawApprovalRow>();
        return row ? mapApprovalRow(row) : undefined;
      },

      async settleExecution({ id, lease, status, resultJson, errorText, now, audit }) {
        const binding = requireD1();
        const results = await binding.batch([
          binding
            .prepare(
              `UPDATE admin_approval
               SET status=?, executed_at=?, result_json=?, error_text=?,
                   execution_lease=NULL, execution_lease_until=NULL, updated_at=?
               WHERE id=? AND status='executing' AND execution_lease=?
               RETURNING id`,
            )
            .bind(status, now, resultJson, errorText, now, id, lease),
          binding
            .prepare(
              `INSERT INTO admin_audit_log (${AUDIT_COLUMNS})
               SELECT ${AUDIT_PLACEHOLDERS}
               WHERE changes() = 1`,
            )
            .bind(...auditValues(audit, now)),
        ]);
        return results[0].results.length === 1;
      },
    },

    settings: {
      async list() {
        const binding = requireD1();
        const result = await binding
          .prepare(
            "SELECT key, value_json, version, description, updated_by, updated_at FROM app_setting",
          )
          .all<RawSettingRow>();
        const rowsByKey = new Map<string, RawSettingRow>();
        for (const row of result.results) {
          rowsByKey.set(row.key, row);
        }
        return appSettingKeys.map((key) => mapSettingRow(key, rowsByKey.get(key)));
      },

      async get(key) {
        if (!appSettingKeys.includes(key)) return undefined;
        const binding = requireD1();
        const row = await binding
          .prepare(
            "SELECT key, value_json, version, description, updated_by, updated_at FROM app_setting WHERE key=? LIMIT 1",
          )
          .bind(key)
          .first<RawSettingRow>();
        return mapSettingRow(key, row ?? undefined);
      },

      async upsert({ key, valueJson, description, expectedVersion, updatedBy, now, audit }) {
        const binding = requireD1();
        let writeStmt: PreparedStatement;
        if (expectedVersion === 0) {
          writeStmt = binding
            .prepare(
              `INSERT INTO app_setting (key, value_json, version, description, updated_by, updated_at)
               VALUES (?, ?, 1, ?, ?, ?)
               ON CONFLICT(key) DO NOTHING
               RETURNING *`,
            )
            .bind(
              key,
              valueJson,
              description ?? appSettingDefaults[key].description,
              updatedBy,
              now,
            );
        } else if (expectedVersion === undefined) {
          writeStmt = binding
            .prepare(
              `INSERT INTO app_setting (key, value_json, version, description, updated_by, updated_at)
               VALUES (?, ?, 1, ?, ?, ?)
               ON CONFLICT(key) DO UPDATE SET
                 value_json=excluded.value_json,
                 description=COALESCE(?, app_setting.description),
                 version=app_setting.version+1,
                 updated_by=excluded.updated_by,
                 updated_at=excluded.updated_at
               RETURNING *`,
            )
            .bind(
              key,
              valueJson,
              description ?? appSettingDefaults[key].description,
              updatedBy,
              now,
              description,
            );
        } else {
          writeStmt = binding
            .prepare(
              `UPDATE app_setting
               SET value_json=?, description=COALESCE(?, description), version=version+1, updated_by=?, updated_at=?
               WHERE key=? AND version=?
               RETURNING *`,
            )
            .bind(valueJson, description, updatedBy, now, key, expectedVersion);
        }

        const results = await binding.batch([
          writeStmt,
          binding
            .prepare(
              `INSERT INTO admin_audit_log (${AUDIT_COLUMNS})
               SELECT ${AUDIT_PLACEHOLDERS}
               WHERE changes() = 1`,
            )
            .bind(...auditValues(audit, now)),
        ]);

        const updated = results[0].results[0] as RawSettingRow | undefined;
        if (!updated) {
          return { ok: false, reason: "version_conflict" };
        }
        return { ok: true, record: mapSettingRow(key, updated) };
      },
    },

    async adjustCredits({ targetUserId, delta, sourceKey, expiresAt, allowDebt, now, audit }) {
      const binding = requireD1();
      const targetUser = await binding
        .prepare('SELECT id FROM "user" WHERE id=? AND deletion_started_at IS NULL LIMIT 1')
        .bind(targetUserId)
        .first<{ id: string }>();
      if (!targetUser) {
        return { ok: false, reason: "user_not_found" };
      }

      const ent = await getOrCreateEntitlement(targetUserId);
      const before = { credits: Number(ent.credits), creditDebt: Number(ent.creditDebt) };
      const beforeJson = JSON.stringify(before);

      const existing = await binding
        .prepare(
          "SELECT id, balance_after, debt_after FROM credit_ledger WHERE source_key=? LIMIT 1",
        )
        .bind(sourceKey)
        .first<{ id: string; balance_after: number; debt_after: number }>();
      if (existing) {
        return {
          ok: true,
          replayed: true,
          ledgerId: existing.id,
          balanceAfter: Number(existing.balance_after),
          debtAfter: Number(existing.debt_after),
          before,
        };
      }

      const kind = delta > 0 ? "admin_grant" : "admin_debit";
      const ledgerId = crypto.randomUUID();

      const effectiveExpiresAt = delta > 0 ? expiresAt : null;
      const insertLedgerStmt =
        delta > 0 || allowDebt
          ? binding
              .prepare(
                `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,expires_at,created_at)
                 VALUES (?,?,?,?,?,?,?)
                 ON CONFLICT DO NOTHING`,
              )
              .bind(ledgerId, targetUserId, delta, kind, sourceKey, effectiveExpiresAt, now)
          : binding
              .prepare(
                `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,expires_at,created_at)
                 SELECT ?,?,?,?,?,?,?
                 WHERE EXISTS (
                   SELECT 1 FROM entitlement
                   WHERE user_id=?
                     AND credit_debt=0
                     AND COALESCE((
                       SELECT SUM(remaining_amount)
                       FROM credit_grant
                       WHERE user_id=?
                         AND remaining_amount>0
                         AND (expires_at IS NULL OR expires_at>?)
                     ), 0) >= ?
                 )
                 ON CONFLICT DO NOTHING`,
              )
              .bind(
                ledgerId,
                targetUserId,
                delta,
                kind,
                sourceKey,
                effectiveExpiresAt,
                now,
                targetUserId,
                targetUserId,
                now,
                -delta,
              );

      const results = await binding.batch([
        insertLedgerStmt,
        binding
          .prepare(
            "SELECT id, balance_after, debt_after FROM credit_ledger WHERE source_key=? LIMIT 1",
          )
          .bind(sourceKey),
        binding
          .prepare(
            `INSERT INTO admin_audit_log (${AUDIT_COLUMNS})
             SELECT ?,?,?,?,?,?,?,?,?,?,?,
                    json_object('credits', l.balance_after, 'creditDebt', l.debt_after),
                    ?,?,?
             FROM credit_ledger l
             WHERE l.id=?`,
          )
          .bind(
            crypto.randomUUID(),
            audit.actorId,
            audit.keyId,
            audit.channel,
            audit.operation,
            audit.outcome,
            audit.requestId,
            audit.targetType ?? null,
            audit.targetId ?? null,
            audit.reason ?? null,
            beforeJson,
            audit.idempotencyKey ?? null,
            audit.approvalId ?? null,
            now,
            ledgerId,
          ),
      ]);

      const ledgerRow = results[1].results[0] as
        { id: string; balance_after: number; debt_after: number } | undefined;
      if (!ledgerRow) {
        return { ok: false, reason: "insufficient_credits" };
      }

      return {
        ok: true,
        replayed: ledgerRow.id !== ledgerId,
        ledgerId: ledgerRow.id,
        balanceAfter: Number(ledgerRow.balance_after),
        debtAfter: Number(ledgerRow.debt_after),
        before,
      };
    },

    async overview({ days, fromMs, toMs, nowMs, includeBilling, includeCredits, includeAi }) {
      const binding = requireD1();
      const statements: PreparedStatement[] = [];
      const push = (stmt: PreparedStatement) => {
        statements.push(stmt);
        return statements.length - 1;
      };

      const userKpiIdx = push(
        binding
          .prepare(
            `SELECT
               COUNT(*) AS total,
               COALESCE(SUM(CASE WHEN created_at>=? AND created_at<? THEN 1 ELSE 0 END), 0) AS newInWindow,
               COALESCE(SUM(CASE WHEN coalesce(email_verified,0)=1 THEN 1 ELSE 0 END), 0) AS verified,
               COALESCE(SUM(CASE WHEN coalesce(banned,0)=1 AND (ban_expires IS NULL OR ban_expires>?) THEN 1 ELSE 0 END), 0) AS banned
             FROM "user"
             WHERE deletion_started_at IS NULL`,
          )
          .bind(fromMs, toMs, nowMs),
      );

      const dailySignupsIdx = push(
        binding
          .prepare(
            `SELECT
               strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') AS day,
               COUNT(*) AS count
             FROM "user"
             WHERE deletion_started_at IS NULL AND created_at>=? AND created_at<?
             GROUP BY day
             ORDER BY day ASC`,
          )
          .bind(fromMs, toMs),
      );

      const attentionIdx = push(
        binding
          .prepare(
            `SELECT
               (SELECT COUNT(*) FROM admin_approval WHERE status='pending' AND expires_at>?) AS pendingApprovals,
               (SELECT COUNT(*) FROM newsletter_subscriber WHERE sync_status='failed') AS failedNewsletterSyncs`,
          )
          .bind(nowMs),
      );

      let subsIdx = -1;
      let revByCurrIdx = -1;
      let revDailyIdx = -1;
      let failedAlertsIdx = -1;
      if (includeBilling) {
        subsIdx = push(
          binding.prepare(
            `SELECT
               o.currency AS currency,
               COUNT(*) AS activeCount,
               COALESCE(SUM(
                 CASE
                   WHEN o.interval='year' THEN CAST(o.amount_cents / 12 AS INTEGER)
                   WHEN o.interval='month' THEN o.amount_cents
                   ELSE 0
                 END
               ), 0) AS contractedListMrrCents,
               COALESCE(SUM(CASE WHEN coalesce(s.cancel_at_period_end,0)=1 THEN 1 ELSE 0 END), 0) AS cancelScheduledCount
             FROM billing_subscription s
             JOIN billing_order o ON o.id=s.order_id
             WHERE s.status IN ('active','trialing')
               AND EXISTS (SELECT 1 FROM settled_payment p WHERE p.order_id=s.order_id)
             GROUP BY o.currency
             ORDER BY o.currency ASC`,
          ),
        );
        revByCurrIdx = push(
          binding
            .prepare(
              `SELECT
                 o.currency AS currency,
                 COUNT(*) AS payments,
                 COALESCE(SUM(p.amount_cents), 0) AS grossCents,
                 COALESCE(SUM(p.refunded_cents), 0) AS refundedCents,
                 COALESCE(SUM(p.amount_cents - p.refunded_cents), 0) AS netCents
               FROM settled_payment p
               JOIN billing_order o ON o.id=p.order_id
               WHERE p.created_at>=? AND p.created_at<?
               GROUP BY o.currency
               ORDER BY o.currency ASC`,
            )
            .bind(fromMs, toMs),
        );
        revDailyIdx = push(
          binding
            .prepare(
              `SELECT
                 strftime('%Y-%m-%d', p.created_at / 1000, 'unixepoch') AS day,
                 o.currency AS currency,
                 COALESCE(SUM(p.amount_cents), 0) AS grossCents,
                 COALESCE(SUM(p.amount_cents - p.refunded_cents), 0) AS netCents
               FROM settled_payment p
               JOIN billing_order o ON o.id=p.order_id
               WHERE p.created_at>=? AND p.created_at<?
               GROUP BY day, o.currency
               ORDER BY day ASC, o.currency ASC`,
            )
            .bind(fromMs, toMs),
        );
        failedAlertsIdx = push(
          binding.prepare(
            "SELECT COUNT(*) AS failedPaymentAlerts FROM payment_alert WHERE status='failed'",
          ),
        );
      }

      let creditFlowIdx = -1;
      let creditDailyIdx = -1;
      let creditLiabilityIdx = -1;
      if (includeCredits) {
        creditFlowIdx = push(
          binding
            .prepare(
              `SELECT
                 COALESCE(SUM(CASE WHEN amount>0 AND kind<>'release' THEN amount ELSE 0 END), 0) AS granted,
                 COALESCE(SUM(CASE WHEN kind='consume' THEN -amount ELSE 0 END), 0) AS directConsumed,
                 COALESCE(SUM(CASE WHEN kind='reserve' THEN -amount ELSE 0 END), 0) AS aiReserved,
                 COALESCE(SUM(CASE WHEN kind='release' THEN amount ELSE 0 END), 0) AS aiReleased,
                 COALESCE(SUM(CASE WHEN kind='expire' THEN -amount ELSE 0 END), 0) AS expired,
                 COALESCE(SUM(CASE WHEN kind='refund' THEN -amount ELSE 0 END), 0) AS refunded,
                 COALESCE(SUM(CASE WHEN kind IN ('admin_grant','admin_debit') THEN amount ELSE 0 END), 0) AS netAdminAdjustments
               FROM credit_ledger
               WHERE created_at>=? AND created_at<?`,
            )
            .bind(fromMs, toMs),
        );
        creditDailyIdx = push(
          binding
            .prepare(
              `SELECT
                 strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') AS day,
                 COALESCE(SUM(CASE WHEN amount>0 AND kind<>'release' THEN amount ELSE 0 END), 0) AS granted,
                 COALESCE(SUM(CASE WHEN kind IN ('consume','reserve','release') THEN -amount ELSE 0 END), 0) AS consumed,
                 COALESCE(SUM(CASE WHEN kind='expire' THEN -amount ELSE 0 END), 0) AS expired
               FROM credit_ledger
               WHERE created_at>=? AND created_at<?
               GROUP BY day
               ORDER BY day ASC`,
            )
            .bind(fromMs, toMs),
        );
        creditLiabilityIdx = push(
          binding
            .prepare(
              `SELECT
                 COALESCE((
                   SELECT SUM(remaining_amount)
                   FROM credit_grant
                   WHERE remaining_amount>0 AND (expires_at IS NULL OR expires_at>?)
                 ), 0) AS activeSpendable,
                 COALESCE((
                   SELECT SUM(remaining_amount)
                   FROM credit_grant
                   WHERE remaining_amount>0 AND expires_at IS NOT NULL AND expires_at>? AND expires_at<=?
                 ), 0) AS expiringNext7d,
                 COALESCE((
                   SELECT SUM(credit_debt)
                   FROM entitlement
                   WHERE credit_debt>0
                 ), 0) AS totalDebt`,
            )
            .bind(nowMs, nowMs, nowMs + SEVEN_DAYS_MS),
        );
      }

      let aiIdx = -1;
      if (includeAi) {
        aiIdx = push(
          binding
            .prepare(
              `SELECT
                 COUNT(*) AS totalTasks,
                 COALESCE(SUM(CASE WHEN status='succeeded' THEN 1 ELSE 0 END), 0) AS succeeded,
                 COALESCE(SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END), 0) AS failed,
                 COALESCE(SUM(CASE WHEN status IN ('queued','running') THEN 1 ELSE 0 END), 0) AS inFlight
               FROM generation_task
               WHERE created_at>=? AND created_at<?`,
            )
            .bind(fromMs, toMs),
        );
      }

      const results = await binding.batch(statements);

      const userRow = (results[userKpiIdx].results[0] ?? {}) as {
        total?: number;
        newInWindow?: number;
        verified?: number;
        banned?: number;
      };
      const dailySignups = (
        results[dailySignupsIdx].results as { day: string; count: number }[]
      ).map((r) => ({
        day: r.day,
        count: Number(r.count),
      }));

      const attentionRow = (results[attentionIdx].results[0] ?? {}) as {
        pendingApprovals?: number;
        failedNewsletterSyncs?: number;
      };
      const failedPaymentAlerts =
        includeBilling && failedAlertsIdx >= 0
          ? Number(
              ((results[failedAlertsIdx].results[0] ?? {}) as { failedPaymentAlerts?: number })
                .failedPaymentAlerts ?? 0,
            )
          : 0;

      const response: Omit<AdminOverviewResponse, "attention"> & {
        attention: Omit<AdminOverviewResponse["attention"], "failedMailJobs">;
      } = {
        window: { days, fromMs, toMs },
        users: {
          total: Number(userRow.total ?? 0),
          newInWindow: Number(userRow.newInWindow ?? 0),
          verified: Number(userRow.verified ?? 0),
          banned: Number(userRow.banned ?? 0),
          dailySignups,
        },
        attention: {
          pendingApprovals: Number(attentionRow.pendingApprovals ?? 0),
          failedPaymentAlerts,
          failedNewsletterSyncs: Number(attentionRow.failedNewsletterSyncs ?? 0),
        },
      };

      if (includeBilling) {
        response.subscriptions = (
          results[subsIdx].results as {
            currency: string;
            activeCount: number;
            contractedListMrrCents: number;
            cancelScheduledCount: number;
          }[]
        ).map((r) => ({
          currency: r.currency,
          activeCount: Number(r.activeCount),
          contractedListMrrCents: Number(r.contractedListMrrCents),
          cancelScheduledCount: Number(r.cancelScheduledCount),
        }));

        response.revenue = {
          byCurrency: (
            results[revByCurrIdx].results as {
              currency: string;
              payments: number;
              grossCents: number;
              refundedCents: number;
              netCents: number;
            }[]
          ).map((r) => ({
            currency: r.currency,
            payments: Number(r.payments),
            grossCents: Number(r.grossCents),
            refundedCents: Number(r.refundedCents),
            netCents: Number(r.netCents),
          })),
          daily: (
            results[revDailyIdx].results as {
              day: string;
              currency: string;
              grossCents: number;
              netCents: number;
            }[]
          ).map((r) => ({
            day: r.day,
            currency: r.currency,
            grossCents: Number(r.grossCents),
            netCents: Number(r.netCents),
          })),
        };
      }

      if (includeCredits) {
        const flowRow = (results[creditFlowIdx].results[0] ?? {}) as {
          granted?: number;
          directConsumed?: number;
          aiReserved?: number;
          aiReleased?: number;
          expired?: number;
          refunded?: number;
          netAdminAdjustments?: number;
        };
        const granted = Number(flowRow.granted ?? 0);
        const directConsumed = Number(flowRow.directConsumed ?? 0);
        const aiReserved = Number(flowRow.aiReserved ?? 0);
        const aiReleased = Number(flowRow.aiReleased ?? 0);
        const aiNetConsumed = aiReserved - aiReleased;
        const totalNetConsumed = directConsumed + aiNetConsumed;

        const liabilityRow = (results[creditLiabilityIdx].results[0] ?? {}) as {
          activeSpendable?: number;
          expiringNext7d?: number;
          totalDebt?: number;
        };

        response.credits = {
          flow: {
            granted,
            directConsumed,
            aiReserved,
            aiReleased,
            aiNetConsumed,
            totalNetConsumed,
            expired: Number(flowRow.expired ?? 0),
            refunded: Number(flowRow.refunded ?? 0),
            netAdminAdjustments: Number(flowRow.netAdminAdjustments ?? 0),
          },
          liability: {
            activeSpendable: Number(liabilityRow.activeSpendable ?? 0),
            expiringNext7d: Number(liabilityRow.expiringNext7d ?? 0),
            totalDebt: Number(liabilityRow.totalDebt ?? 0),
          },
          dailyFlow: (
            results[creditDailyIdx].results as {
              day: string;
              granted: number;
              consumed: number;
              expired: number;
            }[]
          ).map((r) => ({
            day: r.day,
            granted: Number(r.granted),
            consumed: Number(r.consumed),
            expired: Number(r.expired),
          })),
        };
      }

      if (includeAi) {
        const aiRow = (results[aiIdx].results[0] ?? {}) as {
          totalTasks?: number;
          succeeded?: number;
          failed?: number;
          inFlight?: number;
        };
        const succeeded = Number(aiRow.succeeded ?? 0);
        const failed = Number(aiRow.failed ?? 0);
        const terminal = succeeded + failed;
        response.ai = {
          totalTasks: Number(aiRow.totalTasks ?? 0),
          succeeded,
          failed,
          inFlight: Number(aiRow.inFlight ?? 0),
          successRate: terminal > 0 ? succeeded / terminal : null,
        };
      }

      return response;
    },
  };
}
