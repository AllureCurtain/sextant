import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { keyDetails, reportPage, reports, reportName, type Report } from "../../lib/admin-contract";

type Audit = {
  actorId: string;
  keyId: string | null;
  channel: "session" | "api" | "mcp";
  operation: string;
  outcome: "ok" | "denied" | "failed";
  requestId: string;
};

export interface InvestigationStore {
  read(
    name: Exclude<Report, "jobs">,
    q: string | undefined,
    offset: number,
    credits: boolean,
  ): Promise<z.infer<typeof reportPage>>;
  key(hash: string): Promise<{ id: string; userId: string; scopes: Report[] } | undefined>;
  listKeys(
    userId: string,
    offset: number,
  ): Promise<{ keys: z.infer<typeof keyDetails>[]; next: string | null }>;
  createKey(
    key: { id: string; name: string; hash: string; scopes: Report[]; expiresAt: number },
    entry: Audit,
  ): Promise<void>;
  revokeKey(id: string, entry: Audit): Promise<void>;
  audit(entry: Audit): Promise<void>;
}

function auditInsert(entry: Audit) {
  return sql`INSERT INTO admin_audit_log (id,actor_id,key_id,channel,operation,outcome,request_id,created_at)
    VALUES (${crypto.randomUUID()},${entry.actorId},${entry.keyId},${entry.channel},${entry.operation},${entry.outcome},${entry.requestId},${Date.now()})`;
}

function orderQuery(q: string | undefined, credits: boolean) {
  const details = credits
    ? sql`,o.credits AS "expectedCredits",g.id AS "grantId",g.amount AS granted,
       coalesce(p.reversed_credits,0) AS reversed, r.id AS "reversalId",
       CASE WHEN p.id IS NULL THEN 'unsettled'
            WHEN p.credits=0 THEN 'no_grant_due'
            WHEN g.id IS NULL THEN 'missing_grant'
            WHEN g.amount<>p.credits THEN 'grant_mismatch'
            WHEN p.reversed_credits>0 AND r.id IS NULL THEN 'missing_reversal'
            WHEN p.reversed_credits=p.credits THEN 'reversed'
            WHEN p.reversed_credits>0 THEN 'partially_reversed'
            ELSE 'granted' END AS "creditStatus"`
    : sql.empty();
  const ledger = credits
    ? sql`LEFT JOIN credit_ledger g ON g.order_id=o.id AND g.source_key='grant:'||p.id
        LEFT JOIN credit_ledger r ON r.order_id=o.id AND r.source_key='refund:'||p.id||':'||CAST(p.refunded_cents AS text)`
    : sql.empty();
  return sql`SELECT o.id AS "orderId",o.user_id AS "userId",o.product_name AS product,o.status,
    o.currency,o.amount_cents AS "listCents",p.id AS "settlementId",p.amount_cents AS "paidCents",
    p.refunded_cents AS "refundedCents",p.created_at AS "settledAt",o.created_at AS "createdAt" ${details}
    FROM billing_order o LEFT JOIN settled_payment p ON p.order_id=o.id ${ledger}
    ${q ? sql`WHERE o.id=${q} OR o.user_id=${q} OR p.id=${q} OR p.invoice_id=${q} OR p.payment_intent_id=${q} OR o.subscription_id=${q}` : sql.empty()}
    ORDER BY o.created_at DESC,o.id DESC,p.created_at DESC,p.id DESC`;
}

// All identifiers are literals. The drivers bind search values and page offsets.
function reportSql(
  name: Exclude<Report, "jobs">,
  q: string | undefined,
  credits: boolean,
  pg: boolean,
) {
  const timestamp = pg ? sql`CAST(extract(epoch FROM created_at)*1000 AS bigint)` : sql`created_at`;
  const byId = q ? sql`WHERE id=${q}` : sql.empty();
  const byOwner = q ? sql`WHERE id=${q} OR user_id=${q}` : sql.empty();
  const recent = sql`ORDER BY created_at DESC,id DESC`;
  switch (name) {
    case "orders":
      return orderQuery(q, credits);
    case "revenue":
      return sql`SELECT o.currency,count(*) AS payments,sum(p.amount_cents) AS "paidCents",
        sum(p.refunded_cents) AS "refundedCents",sum(p.amount_cents-p.refunded_cents) AS "netCents"
        FROM settled_payment p JOIN billing_order o ON o.id=p.order_id
        ${q ? sql`WHERE o.user_id=${q} OR o.id=${q}` : sql.empty()} GROUP BY o.currency ORDER BY o.currency`;
    case "subscriptions":
      return sql`SELECT s.id,s.order_id AS "orderId",s.user_id AS "userId",o.plan_id AS plan,o.interval AS "interval",s.status,
        CASE WHEN s.cancel_at_period_end THEN 'scheduled' ELSE 'none' END AS cancellation,
        s.event_created*1000 AS "updatedAt" FROM billing_subscription s JOIN billing_order o ON s.order_id=o.id
        ${q ? sql`WHERE s.id=${q} OR s.user_id=${q} OR s.order_id=${q}` : sql.empty()} ORDER BY s.event_created DESC,s.id DESC`;
    case "ledger":
      return sql`SELECT id,user_id AS "userId",order_id AS "orderId",kind,amount,balance_after AS balance,debt_after AS debt,created_at AS "createdAt"
      FROM credit_ledger ${q ? sql`WHERE user_id=${q} OR order_id=${q} OR id=${q} OR source_key=${"grant:" + q}` : sql.empty()} ${recent}`;
    case "usage":
      return sql`SELECT id,user_id AS "userId",credits_used AS credits,${timestamp} AS "createdAt" FROM usage_event ${byOwner} ${recent}`;
    case "tasks":
      return sql`SELECT id,user_id AS "userId",kind,status,cost,attempts,created_at AS "createdAt" FROM generation_task ${byOwner} ${recent}`;
    case "files":
      return sql`SELECT id,user_id AS "userId",status,size_bytes AS bytes,${timestamp} AS "createdAt" FROM user_file ${byOwner} ${recent}`;
    case "keys":
      return sql`SELECT id,user_id AS "userId",CASE WHEN revoked_at IS NULL THEN 'active' ELSE 'revoked' END AS status,
        ${timestamp} AS "createdAt" FROM api_key ${byOwner} ${recent}`;
    case "newsletter":
      return sql`SELECT id,sync_status AS status,sync_attempts AS attempts,
      CASE WHEN unsubscribed_at IS NULL THEN 'subscribed' ELSE 'unsubscribed' END AS subscription,
      ${timestamp} AS "createdAt" FROM newsletter_subscriber ${byId} ${recent}`;
    case "waitlist":
      return sql`SELECT id,${timestamp} AS "createdAt" FROM waitlist_entry ${byId} ${recent}`;
    case "alerts":
      return sql`SELECT id,status,attempts,created_at AS "createdAt" FROM payment_alert ${byId} ${recent}`;
    case "audit":
      return sql`SELECT actor_id AS "actorId",key_id AS "keyId",channel,operation,outcome,request_id AS "requestId",created_at AS "createdAt"
       FROM admin_audit_log ${q ? sql`WHERE actor_id=${q} OR key_id=${q} OR request_id=${q}` : sql.empty()} ${recent}`;
  }
}

interface ReportDatabase {
  postgres: boolean;
  rows(statement: SQL): Promise<Record<string, unknown>[]>;
  write(statement: SQL, audit?: SQL): Promise<void>;
}
const scopes = z.string().transform((value) => z.array(reportName).parse(JSON.parse(value)));
const lookup = z.object({ id: z.uuid(), userId: z.string(), scopes });
const keyRow = keyDetails.extend({ scopes });
const next = (count: number, offset: number) => (count > 20 ? String(offset + 20) : null);

export function investigationStore(db: ReportDatabase): InvestigationStore {
  return {
    async read(name, q, offset, credits) {
      const query = reportSql(name, q, credits, db.postgres);
      const rows = await db.rows(sql`${query} LIMIT 21 OFFSET ${offset}`);
      return reportPage.parse({
        rows: rows.slice(0, 20).map((row) => reports[name].row.parse(row)),
        next: next(rows.length, offset),
      });
    },
    async key(hash) {
      const [row] = await db.rows(sql`SELECT id,user_id AS "userId",scopes FROM admin_api_key
        WHERE key_hash=${hash} AND revoked_at IS NULL AND expires_at>${Date.now()}`);
      return row ? lookup.parse(row) : undefined;
    },
    async listKeys(userId, offset) {
      const rows =
        await db.rows(sql`SELECT id,name,scopes,created_at AS "createdAt",expires_at AS "expiresAt",revoked_at AS "revokedAt"
        FROM admin_api_key WHERE user_id=${userId} ORDER BY created_at DESC,id DESC LIMIT 21 OFFSET ${offset}`);
      return {
        keys: rows.slice(0, 20).map((row) => keyRow.parse(row)),
        next: next(rows.length, offset),
      };
    },
    async createKey(key, entry) {
      await db.write(
        sql`INSERT INTO admin_api_key(id,user_id,name,key_hash,scopes,created_at,expires_at)
        VALUES (${key.id},${entry.actorId},${key.name},${key.hash},${JSON.stringify(key.scopes)},${Date.now()},${key.expiresAt})`,
        auditInsert(entry),
      );
    },
    async revokeKey(id, entry) {
      await db.write(
        sql`UPDATE admin_api_key SET revoked_at=${Date.now()}
        WHERE id=${id} AND user_id=${entry.actorId} AND revoked_at IS NULL`,
        auditInsert(entry),
      );
    },
    async audit(entry) {
      await db.write(auditInsert(entry));
    },
  };
}
