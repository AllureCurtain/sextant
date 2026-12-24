import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import {
  adminKeyScope,
  keyDetails,
  reportPage,
  reports,
  type AdminKeyScope,
  type Report,
  type ReportProjection,
} from "../../lib/admin-contract";
import type { AdminAuditInput } from "./contracts";

export interface ReportReadFilter {
  q?: string;
  status?: string[];
  kind?: string[];
  currency?: string;
  fromMs?: number;
  toMs?: number;
  limit?: number;
  offset?: number;
  cursor?: string;
  projection?: ReportProjection;
}

export interface InvestigationStore {
  read(
    name: Exclude<Report, "jobs">,
    filter: ReportReadFilter,
    credits: boolean,
  ): Promise<z.infer<typeof reportPage>>;
  exportRead(
    name: Exclude<Report, "jobs">,
    filter: ReportReadFilter,
    credits: boolean,
  ): Promise<Record<string, string | number | null>[]>;
  key(hash: string): Promise<
    | {
        id: string;
        name: string;
        userId: string;
        scopes: AdminKeyScope[];
        expiresAt: number;
      }
    | undefined
  >;
  touchKey(id: string): Promise<void>;
  listKeys(
    userId: string,
    offset: number,
  ): Promise<{ keys: z.infer<typeof keyDetails>[]; next: string | null }>;
  createKey(
    key: { id: string; name: string; hash: string; scopes: AdminKeyScope[]; expiresAt: number },
    entry: AdminAuditInput,
  ): Promise<void>;
  revokeKey(id: string, entry: AdminAuditInput): Promise<void>;
  audit(entry: AdminAuditInput): Promise<void>;
}

const KEYSET_REPORTS = new Set<Exclude<Report, "jobs">>([
  "subscriptions",
  "ledger",
  "usage",
  "tasks",
  "files",
  "keys",
  "newsletter",
  "waitlist",
  "alerts",
  "audit",
]);

const keysetCursorSchema = z.strictObject({
  ts: z.number().int().min(0),
  id: z.string().min(1).max(256),
});

export type ParsedReportCursor =
  { mode: "offset"; offset: number } | { mode: "keyset"; ts: number; id: string };

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function parseReportCursor(
  name: Exclude<Report, "jobs">,
  cursor: string | undefined,
  defaultOffset = 0,
): ParsedReportCursor | null {
  if (cursor === undefined) {
    if (!Number.isInteger(defaultOffset) || defaultOffset < 0 || defaultOffset > 10_000_000) {
      return null;
    }
    return { mode: "offset", offset: defaultOffset };
  }
  if (/^[0-9]{1,7}$/.test(cursor)) {
    return { mode: "offset", offset: Number(cursor) };
  }
  if (!KEYSET_REPORTS.has(name) || !/^[A-Za-z0-9_-]{8,1024}$/.test(cursor)) {
    return null;
  }
  try {
    const parsed = keysetCursorSchema.safeParse(JSON.parse(decodeBase64Url(cursor)));
    if (!parsed.success) return null;
    return { mode: "keyset", ts: parsed.data.ts, id: parsed.data.id };
  } catch {
    return null;
  }
}

function auditInsert(entry: AdminAuditInput) {
  return sql`INSERT INTO admin_audit_log (
    id,actor_id,key_id,channel,operation,outcome,request_id,
    target_type,target_id,reason,before_json,after_json,idempotency_key,approval_id,created_at
  ) VALUES (
    ${crypto.randomUUID()},${entry.actorId},${entry.keyId},${entry.channel},${entry.operation},
    ${entry.outcome},${entry.requestId},${entry.targetType ?? null},${entry.targetId ?? null},
    ${entry.reason ?? null},${entry.beforeJson ?? null},${entry.afterJson ?? null},
    ${entry.idempotencyKey ?? null},${entry.approvalId ?? null},${Date.now()}
  )`;
}

function andClauses(clauses: SQL[]): SQL {
  if (clauses.length === 0) return sql.empty();
  return sql`WHERE ${sql.join(clauses, sql` AND `)}`;
}

function inList(column: SQL, values: string[]): SQL {
  return sql`${column} IN (${sql.join(
    values.map((v) => sql`${v}`),
    sql`, `,
  )})`;
}

function textMatch(column: SQL, q: string, pg: boolean): SQL {
  if (pg) {
    const escaped = q.replace(/[\\%_]/g, "\\$&");
    return sql`${column} ILIKE ${"%" + escaped + "%"} ESCAPE '\\'`;
  }
  return sql`instr(lower(coalesce(${column}, '')), ${q.toLowerCase()}) > 0`;
}

function userTextMatch(q: string, pg: boolean): SQL {
  return sql`(${textMatch(sql`u.email`, q, pg)} OR ${textMatch(sql`u.name`, q, pg)})`;
}

function tsExpr(column: SQL, pg: boolean): SQL {
  return pg ? sql`CAST(floor(extract(epoch FROM ${column})*1000) AS bigint)` : column;
}

function nullableTsExpr(column: SQL, pg: boolean): SQL {
  return pg
    ? sql`CASE WHEN ${column} IS NULL THEN NULL ELSE CAST(floor(extract(epoch FROM ${column})*1000) AS bigint) END`
    : column;
}

function pushDateRange(
  clauses: SQL[],
  column: SQL,
  fromMs: number | undefined,
  toMs: number | undefined,
  pgTimestamptz: boolean,
) {
  if (fromMs !== undefined) {
    clauses.push(
      pgTimestamptz ? sql`${column} >= ${new Date(fromMs)}` : sql`${column} >= ${fromMs}`,
    );
  }
  if (toMs !== undefined) {
    clauses.push(pgTimestamptz ? sql`${column} < ${new Date(toMs)}` : sql`${column} < ${toMs}`);
  }
}

function pushKeysetClause(
  clauses: SQL[],
  tsCol: SQL,
  idCol: SQL,
  parsedCursor: ParsedReportCursor,
  pgTimestamptz: boolean,
  isEpochSeconds = false,
) {
  if (parsedCursor.mode !== "keyset") return;
  if (pgTimestamptz) {
    const tsDate = new Date(parsedCursor.ts);
    const trunc = sql`date_trunc('milliseconds', ${tsCol})`;
    clauses.push(
      sql`(${trunc} < ${tsDate} OR (${trunc} = ${tsDate} AND ${idCol} < ${parsedCursor.id}))`,
    );
    return;
  }
  const tsVal = isEpochSeconds ? Math.floor(parsedCursor.ts / 1000) : parsedCursor.ts;
  clauses.push(
    sql`(${tsCol} < ${tsVal} OR (${tsCol} = ${tsVal} AND ${idCol} < ${parsedCursor.id}))`,
  );
}

function orderQuery(filter: ReportReadFilter, credits: boolean, pg: boolean) {
  const full = filter.projection === "full";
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
  const fullCols = full
    ? sql`,u.email AS "userEmail",u.name AS "userName",o.product_code AS "productCode",o.customer_id AS "customerId"`
    : sql.empty();
  const userJoin = full ? sql`LEFT JOIN "user" u ON u.id=o.user_id` : sql.empty();
  const ledger = credits
    ? sql`LEFT JOIN credit_ledger g ON g.order_id=o.id AND g.source_key='grant:'||p.id
        LEFT JOIN credit_ledger r ON r.order_id=o.id AND r.source_key='refund:'||p.id||':'||CAST(p.refunded_cents AS text)`
    : sql.empty();

  const clauses: SQL[] = [];
  if (filter.q) {
    const exact = sql`o.id=${filter.q} OR o.user_id=${filter.q} OR p.id=${filter.q} OR p.invoice_id=${filter.q} OR p.payment_intent_id=${filter.q} OR o.subscription_id=${filter.q}`;
    clauses.push(full ? sql`(${exact} OR ${userTextMatch(filter.q, pg)})` : sql`(${exact})`);
  }
  if (filter.status?.length) clauses.push(inList(sql`o.status`, filter.status));
  if (filter.currency) clauses.push(sql`lower(o.currency)=${filter.currency.toLowerCase()}`);
  pushDateRange(clauses, sql`o.created_at`, filter.fromMs, filter.toMs, false);

  return sql`SELECT o.id AS "orderId",o.user_id AS "userId",o.product_name AS product,o.status,
    o.currency,o.amount_cents AS "listCents",p.id AS "settlementId",p.amount_cents AS "paidCents",
    p.refunded_cents AS "refundedCents",p.created_at AS "settledAt",o.created_at AS "createdAt" ${details} ${fullCols}
    FROM billing_order o LEFT JOIN settled_payment p ON p.order_id=o.id ${ledger} ${userJoin}
    ${andClauses(clauses)}
    ORDER BY o.created_at DESC,o.id DESC,p.created_at DESC,p.id DESC`;
}

// All identifiers are literals. The drivers bind search values, filters and pagination cursors.
function reportSql(
  name: Exclude<Report, "jobs">,
  filter: ReportReadFilter,
  parsedCursor: ParsedReportCursor,
  credits: boolean,
  pg: boolean,
) {
  const full = filter.projection === "full";
  const q = filter.q;
  const clauses: SQL[] = [];

  switch (name) {
    case "orders":
      return orderQuery(filter, credits, pg);

    case "revenue": {
      const userJoin = full ? sql`LEFT JOIN "user" u ON u.id=o.user_id` : sql.empty();
      if (q) {
        const exact = sql`o.user_id=${q} OR o.id=${q}`;
        clauses.push(full ? sql`(${exact} OR ${userTextMatch(q, pg)})` : sql`(${exact})`);
      }
      if (filter.currency) clauses.push(sql`lower(o.currency)=${filter.currency.toLowerCase()}`);
      pushDateRange(clauses, sql`p.created_at`, filter.fromMs, filter.toMs, false);
      return sql`SELECT o.currency,count(*) AS payments,sum(p.amount_cents) AS "paidCents",
        sum(p.refunded_cents) AS "refundedCents",sum(p.amount_cents-p.refunded_cents) AS "netCents"
        FROM settled_payment p JOIN billing_order o ON o.id=p.order_id ${userJoin}
        ${andClauses(clauses)} GROUP BY o.currency ORDER BY o.currency`;
    }

    case "subscriptions": {
      const userJoin = full ? sql`LEFT JOIN "user" u ON u.id=s.user_id` : sql.empty();
      const fullCols = full ? sql`,u.email AS "userEmail",u.name AS "userName"` : sql.empty();
      if (q) {
        const exact = sql`s.id=${q} OR s.user_id=${q} OR s.order_id=${q}`;
        clauses.push(full ? sql`(${exact} OR ${userTextMatch(q, pg)})` : sql`(${exact})`);
      }
      if (filter.status?.length) clauses.push(inList(sql`s.status`, filter.status));
      if (filter.currency) clauses.push(sql`lower(o.currency)=${filter.currency.toLowerCase()}`);
      if (filter.fromMs !== undefined) {
        clauses.push(sql`s.event_created >= ${Math.floor(filter.fromMs / 1000)}`);
      }
      if (filter.toMs !== undefined) {
        clauses.push(sql`s.event_created < ${Math.ceil(filter.toMs / 1000)}`);
      }
      pushKeysetClause(clauses, sql`s.event_created`, sql`s.id`, parsedCursor, false, true);
      return sql`SELECT s.id,s.order_id AS "orderId",s.user_id AS "userId",o.plan_id AS plan,o.interval AS "interval",s.status,
        CASE WHEN s.cancel_at_period_end THEN 'scheduled' ELSE 'none' END AS cancellation,
        s.event_created*1000 AS "updatedAt" ${fullCols}
        FROM billing_subscription s JOIN billing_order o ON s.order_id=o.id ${userJoin}
        ${andClauses(clauses)} ORDER BY s.event_created DESC,s.id DESC`;
    }

    case "ledger": {
      const userJoin = full ? sql`LEFT JOIN "user" u ON u.id=l.user_id` : sql.empty();
      const fullCols = full
        ? sql`,u.email AS "userEmail",l.action,l.expires_at AS "expiresAt",l.payment_id AS "paymentId"`
        : sql.empty();
      if (q) {
        const exact = sql`l.user_id=${q} OR l.order_id=${q} OR l.id=${q} OR l.source_key=${"grant:" + q}`;
        clauses.push(full ? sql`(${exact} OR ${userTextMatch(q, pg)})` : sql`(${exact})`);
      }
      if (filter.kind?.length) clauses.push(inList(sql`l.kind`, filter.kind));
      pushDateRange(clauses, sql`l.created_at`, filter.fromMs, filter.toMs, false);
      pushKeysetClause(clauses, sql`l.created_at`, sql`l.id`, parsedCursor, false);
      return sql`SELECT l.id,l.user_id AS "userId",l.order_id AS "orderId",l.kind,l.amount,
        l.balance_after AS balance,l.debt_after AS debt,l.created_at AS "createdAt" ${fullCols}
        FROM credit_ledger l ${userJoin} ${andClauses(clauses)} ORDER BY l.created_at DESC,l.id DESC`;
    }

    case "usage": {
      const userJoin = full ? sql`LEFT JOIN "user" u ON u.id=e.user_id` : sql.empty();
      const fullCols = full ? sql`,u.email AS "userEmail",e.action` : sql.empty();
      if (q) {
        const exact = sql`e.id=${q} OR e.user_id=${q}`;
        clauses.push(full ? sql`(${exact} OR ${userTextMatch(q, pg)})` : sql`(${exact})`);
      }
      if (filter.kind?.length) clauses.push(inList(sql`e.action`, filter.kind));
      pushDateRange(clauses, sql`e.created_at`, filter.fromMs, filter.toMs, pg);
      pushKeysetClause(clauses, sql`e.created_at`, sql`e.id`, parsedCursor, pg);
      return sql`SELECT e.id,e.user_id AS "userId",e.credits_used AS credits,${tsExpr(sql`e.created_at`, pg)} AS "createdAt" ${fullCols}
        FROM usage_event e ${userJoin} ${andClauses(clauses)} ORDER BY e.created_at DESC,e.id DESC`;
    }

    case "tasks": {
      const userJoin = full ? sql`LEFT JOIN "user" u ON u.id=t.user_id` : sql.empty();
      const fullCols = full ? sql`,u.email AS "userEmail",t.model,t.error` : sql.empty();
      if (q) {
        const exact = sql`t.id=${q} OR t.user_id=${q}`;
        clauses.push(full ? sql`(${exact} OR ${userTextMatch(q, pg)})` : sql`(${exact})`);
      }
      if (filter.status?.length) clauses.push(inList(sql`t.status`, filter.status));
      if (filter.kind?.length) clauses.push(inList(sql`t.kind`, filter.kind));
      pushDateRange(clauses, sql`t.created_at`, filter.fromMs, filter.toMs, false);
      pushKeysetClause(clauses, sql`t.created_at`, sql`t.id`, parsedCursor, false);
      return sql`SELECT t.id,t.user_id AS "userId",t.kind,t.status,t.cost,t.attempts,t.created_at AS "createdAt" ${fullCols}
        FROM generation_task t ${userJoin} ${andClauses(clauses)} ORDER BY t.created_at DESC,t.id DESC`;
    }

    case "files": {
      const userJoin = full ? sql`LEFT JOIN "user" u ON u.id=f.user_id` : sql.empty();
      const fullCols = full
        ? sql`,u.email AS "userEmail",f.name,f.content_type AS "contentType"`
        : sql.empty();
      if (q) {
        const exact = sql`f.id=${q} OR f.user_id=${q}`;
        clauses.push(full ? sql`(${exact} OR ${userTextMatch(q, pg)})` : sql`(${exact})`);
      }
      if (filter.status?.length) clauses.push(inList(sql`f.status`, filter.status));
      pushDateRange(clauses, sql`f.created_at`, filter.fromMs, filter.toMs, pg);
      pushKeysetClause(clauses, sql`f.created_at`, sql`f.id`, parsedCursor, pg);
      return sql`SELECT f.id,f.user_id AS "userId",f.status,f.size_bytes AS bytes,${tsExpr(sql`f.created_at`, pg)} AS "createdAt" ${fullCols}
        FROM user_file f ${userJoin} ${andClauses(clauses)} ORDER BY f.created_at DESC,f.id DESC`;
    }

    case "keys": {
      const userJoin = full ? sql`LEFT JOIN "user" u ON u.id=k.user_id` : sql.empty();
      const fullCols = full
        ? sql`,u.email AS "userEmail",k.name,k.prefix,${nullableTsExpr(sql`k.last_used_at`, pg)} AS "lastUsedAt"`
        : sql.empty();
      if (q) {
        const exact = sql`k.id=${q} OR k.user_id=${q}`;
        clauses.push(full ? sql`(${exact} OR ${userTextMatch(q, pg)})` : sql`(${exact})`);
      }
      if (filter.status?.length) {
        const wantsActive = filter.status.includes("active");
        const wantsRevoked = filter.status.includes("revoked");
        if (wantsActive && !wantsRevoked) clauses.push(sql`k.revoked_at IS NULL`);
        else if (wantsRevoked && !wantsActive) clauses.push(sql`k.revoked_at IS NOT NULL`);
        else if (!wantsActive && !wantsRevoked) clauses.push(sql`1 = 0`);
      }
      pushDateRange(clauses, sql`k.created_at`, filter.fromMs, filter.toMs, pg);
      pushKeysetClause(clauses, sql`k.created_at`, sql`k.id`, parsedCursor, pg);
      return sql`SELECT k.id,k.user_id AS "userId",CASE WHEN k.revoked_at IS NULL THEN 'active' ELSE 'revoked' END AS status,
        ${tsExpr(sql`k.created_at`, pg)} AS "createdAt" ${fullCols}
        FROM api_key k ${userJoin} ${andClauses(clauses)} ORDER BY k.created_at DESC,k.id DESC`;
    }

    case "newsletter": {
      const fullCols = full ? sql`,n.email,n.sync_provider AS provider` : sql.empty();
      if (q) {
        clauses.push(full ? sql`(n.id=${q} OR ${textMatch(sql`n.email`, q, pg)})` : sql`n.id=${q}`);
      }
      if (filter.status?.length) clauses.push(inList(sql`n.sync_status`, filter.status));
      pushDateRange(clauses, sql`n.created_at`, filter.fromMs, filter.toMs, pg);
      pushKeysetClause(clauses, sql`n.created_at`, sql`n.id`, parsedCursor, pg);
      return sql`SELECT n.id,n.sync_status AS status,n.sync_attempts AS attempts,
        CASE WHEN n.unsubscribed_at IS NULL THEN 'subscribed' ELSE 'unsubscribed' END AS subscription,
        ${tsExpr(sql`n.created_at`, pg)} AS "createdAt" ${fullCols}
        FROM newsletter_subscriber n ${andClauses(clauses)} ORDER BY n.created_at DESC,n.id DESC`;
    }

    case "waitlist": {
      const fullCols = full ? sql`,w.email,w.source` : sql.empty();
      if (q) {
        clauses.push(full ? sql`(w.id=${q} OR ${textMatch(sql`w.email`, q, pg)})` : sql`w.id=${q}`);
      }
      pushDateRange(clauses, sql`w.created_at`, filter.fromMs, filter.toMs, pg);
      pushKeysetClause(clauses, sql`w.created_at`, sql`w.id`, parsedCursor, pg);
      return sql`SELECT w.id,${tsExpr(sql`w.created_at`, pg)} AS "createdAt" ${fullCols}
        FROM waitlist_entry w ${andClauses(clauses)} ORDER BY w.created_at DESC,w.id DESC`;
    }

    case "alerts": {
      const fullCols = full
        ? sql`,a.provider,a.product_name AS "productName",a.amount_cents AS "amountCents",a.currency,a.error`
        : sql.empty();
      if (q) clauses.push(sql`a.id=${q}`);
      if (filter.status?.length) clauses.push(inList(sql`a.status`, filter.status));
      if (filter.currency) clauses.push(sql`lower(a.currency)=${filter.currency.toLowerCase()}`);
      pushDateRange(clauses, sql`a.created_at`, filter.fromMs, filter.toMs, false);
      pushKeysetClause(clauses, sql`a.created_at`, sql`a.id`, parsedCursor, false);
      return sql`SELECT a.id,a.status,a.attempts,a.created_at AS "createdAt" ${fullCols}
        FROM payment_alert a ${andClauses(clauses)} ORDER BY a.created_at DESC,a.id DESC`;
    }

    case "audit": {
      const idSelect = full ? sql`a.id,` : sql`a.id AS "_cursorId",`;
      const fullCols = full
        ? sql`,a.target_type AS "targetType",a.target_id AS "targetId",a.reason,
           a.before_json AS "beforeJson",a.after_json AS "afterJson",
           a.idempotency_key AS "idempotencyKey",a.approval_id AS "approvalId"`
        : sql.empty();
      if (q) {
        clauses.push(
          sql`(a.actor_id=${q} OR a.key_id=${q} OR a.request_id=${q} OR a.target_id=${q} OR a.operation=${q} OR a.id=${q})`,
        );
      }
      if (filter.status?.length) clauses.push(inList(sql`a.outcome`, filter.status));
      if (filter.kind?.length) clauses.push(inList(sql`a.channel`, filter.kind));
      pushDateRange(clauses, sql`a.created_at`, filter.fromMs, filter.toMs, false);
      pushKeysetClause(clauses, sql`a.created_at`, sql`a.id`, parsedCursor, false);
      return sql`SELECT ${idSelect} a.actor_id AS "actorId",a.key_id AS "keyId",a.channel,a.operation,a.outcome,
        a.request_id AS "requestId",a.created_at AS "createdAt" ${fullCols}
        FROM admin_audit_log a ${andClauses(clauses)} ORDER BY a.created_at DESC,a.id DESC`;
    }
  }
}

function buildNextCursor(
  name: Exclude<Report, "jobs">,
  pageRows: Record<string, unknown>[],
  hasMore: boolean,
  parsedCursor: ParsedReportCursor,
  limit: number,
): string | null {
  if (!hasMore || pageRows.length === 0) return null;
  if (KEYSET_REPORTS.has(name) && (parsedCursor.mode === "keyset" || parsedCursor.offset === 0)) {
    const last = pageRows[pageRows.length - 1]!;
    const rawTs = name === "subscriptions" ? last.updatedAt : last.createdAt;
    const rawId = name === "audit" ? (last.id ?? last._cursorId) : last.id;
    const ts = Number(rawTs);
    if (Number.isInteger(ts) && ts >= 0 && typeof rawId === "string" && rawId.length > 0) {
      return encodeBase64Url(JSON.stringify({ ts, id: rawId }));
    }
  }
  const baseOffset = parsedCursor.mode === "offset" ? parsedCursor.offset : 0;
  return String(baseOffset + limit);
}

interface ReportDatabase {
  postgres: boolean;
  rows(statement: SQL): Promise<Record<string, unknown>[]>;
  write(statement: SQL, audit?: SQL): Promise<void>;
}

const scopesSchema = z
  .string()
  .transform((value) => z.array(adminKeyScope).parse(JSON.parse(value)));
const lookup = z.object({
  id: z.uuid(),
  name: z.string(),
  userId: z.string(),
  scopes: scopesSchema,
  expiresAt: z.coerce.number().int(),
});
const keyRow = keyDetails.extend({ scopes: scopesSchema });
const nextOffset = (count: number, offset: number) => (count > 20 ? String(offset + 20) : null);

export function investigationStore(db: ReportDatabase): InvestigationStore {
  return {
    async read(name, filter, credits) {
      const limit = Math.min(Math.max(filter.limit ?? 20, 1), 100);
      const parsedCursor = parseReportCursor(name, filter.cursor, filter.offset ?? 0);
      if (!parsedCursor) throw new Error("Invalid cursor");
      const query = reportSql(name, filter, parsedCursor, credits, db.postgres);
      const paged =
        parsedCursor.mode === "offset"
          ? sql`${query} LIMIT ${limit + 1} OFFSET ${parsedCursor.offset}`
          : sql`${query} LIMIT ${limit + 1}`;
      const rawRows = await db.rows(paged);
      const hasMore = rawRows.length > limit;
      const sliced = rawRows.slice(0, limit);
      const next = buildNextCursor(name, sliced, hasMore, parsedCursor, limit);
      const parsedRows = sliced.map((row) => {
        if ("_cursorId" in row) {
          const { _cursorId: _, ...rest } = row;
          return reports[name].row.parse(rest);
        }
        return reports[name].row.parse(row);
      });
      return reportPage.parse({ rows: parsedRows, next });
    },
    async exportRead(name, filter, credits) {
      const limit = Math.min(Math.max(filter.limit ?? 5000, 1), 5000);
      const parsedCursor = parseReportCursor(name, filter.cursor, filter.offset ?? 0);
      if (!parsedCursor) throw new Error("Invalid cursor");
      const query = reportSql(name, filter, parsedCursor, credits, db.postgres);
      const paged =
        parsedCursor.mode === "offset"
          ? sql`${query} LIMIT ${limit} OFFSET ${parsedCursor.offset}`
          : sql`${query} LIMIT ${limit}`;
      const rawRows = await db.rows(paged);
      return rawRows.map((row) => {
        if ("_cursorId" in row) {
          const { _cursorId: _, ...rest } = row;
          return reports[name].row.parse(rest) as Record<string, string | number | null>;
        }
        return reports[name].row.parse(row) as Record<string, string | number | null>;
      });
    },
    async key(hash) {
      const [row] =
        await db.rows(sql`SELECT id,name,user_id AS "userId",scopes,expires_at AS "expiresAt" FROM admin_api_key
        WHERE key_hash=${hash} AND revoked_at IS NULL AND expires_at>${Date.now()}`);
      return row ? lookup.parse(row) : undefined;
    },
    async touchKey(id) {
      await db.write(sql`UPDATE admin_api_key SET last_used_at=${Date.now()} WHERE id=${id}`);
    },
    async listKeys(userId, offset) {
      const rows =
        await db.rows(sql`SELECT id,name,scopes,created_at AS "createdAt",expires_at AS "expiresAt",
        revoked_at AS "revokedAt",last_used_at AS "lastUsedAt"
        FROM admin_api_key WHERE user_id=${userId} ORDER BY created_at DESC,id DESC LIMIT 21 OFFSET ${offset}`);
      return {
        keys: rows.slice(0, 20).map((row) => keyRow.parse(row)),
        next: nextOffset(rows.length, offset),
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
