import { and, asc, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { creditAllocation, creditGrant, entitlement } from "../../../db/schema";
import type { CreditAllocationRecord, CreditGrantOptions, CreditGrantRecord } from "../contracts";
import { getDb } from "./client";
import { requireD1 } from "./binding";

import { SIGNUP_CREDITS, validateCreditUnits } from "../policy";

const EXPIRE_LEDGER_SQL = `INSERT INTO credit_ledger (id, user_id, amount, kind, source_key, created_at)
  SELECT ?, ?, -total, 'expire', ?, ?
  FROM (
    SELECT COALESCE(SUM(remaining_amount), 0) AS total
    FROM credit_grant
    WHERE user_id = ?
      AND remaining_amount > 0
      AND expires_at IS NOT NULL
      AND expires_at <= ?
  )
  WHERE total > 0`;

/** Materializes any expired credit lots for `userId` as of `now` in a single atomic ledger entry. */
export async function expireCredits(userId: string, now = Date.now()): Promise<number> {
  const db = requireD1();
  const id = `expire:${userId}:${now}:${crypto.randomUUID()}`;
  const row = await db
    .prepare(`${EXPIRE_LEDGER_SQL} RETURNING -amount AS expired`)
    .bind(id, userId, id, now, userId, now)
    .first<{ expired: number }>();
  return row ? Number(row.expired) : 0;
}

/** D1 batch + ledger triggers make initialization, signup grant, and expiration materialization atomic. */
export async function getOrCreateEntitlement(userId: string) {
  const db = requireD1();
  const now = Date.now();
  const expireId = `expire:${userId}:${now}:${crypto.randomUUID()}`;
  await db.batch([
    db
      .prepare("INSERT INTO entitlement (user_id, credits) VALUES (?, 0) ON CONFLICT DO NOTHING")
      .bind(userId),
    db
      .prepare(
        `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,created_at)
      SELECT ?,?,?,'signup',?,? WHERE NOT EXISTS (SELECT 1 FROM credit_ledger WHERE user_id=?)`,
      )
      .bind(`signup:${userId}`, userId, SIGNUP_CREDITS, `signup:${userId}`, now, userId),
    db.prepare(EXPIRE_LEDGER_SQL).bind(expireId, userId, expireId, now, userId, now),
  ]);
  const row = await getDb().query.entitlement.findFirst({ where: eq(entitlement.userId, userId) });
  if (!row) throw new Error("Entitlement initialization failed");
  return row;
}

export async function consumeCredits(
  userId: string,
  amount: number,
  action = "paywalled-action",
  requestKey: string = crypto.randomUUID(),
): Promise<{ ok: boolean; credits: number; ledgerId: string }> {
  validateCreditUnits(amount);
  await getOrCreateEntitlement(userId);
  const db = requireD1();
  const id = `consume:${userId}:${requestKey}`;
  const results = await db.batch([
    db
      .prepare(
        "INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,action,created_at) VALUES (?,?,?,'consume',?,?,?) ON CONFLICT DO NOTHING",
      )
      .bind(id, userId, -amount, id, action, Date.now()),
    db.prepare("SELECT id FROM credit_ledger WHERE id=? AND user_id=?").bind(id, userId),
    db.prepare("SELECT credits FROM entitlement WHERE user_id=?").bind(userId),
  ]);
  return {
    ok: results[1].results.length === 1,
    credits: Number((results[2].results[0] as { credits: number }).credits),
    ledgerId: id,
  };
}

/** Compensation keys identify the original debit; retrying cannot grant twice. */
export async function grantCredits(
  userId: string,
  amount: number,
  sourceKey: string,
  kind = "compensation",
  options?: CreditGrantOptions,
) {
  validateCreditUnits(amount);
  const expiresAt = options?.expiresAt ?? null;
  if (expiresAt !== null && (!Number.isSafeInteger(expiresAt) || expiresAt <= 0)) {
    throw new Error("Credit expiration timestamp must be a positive integer");
  }
  await getOrCreateEntitlement(userId);
  await requireD1()
    .prepare(
      "INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,order_id,payment_id,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING",
    )
    .bind(
      crypto.randomUUID(),
      userId,
      amount,
      kind,
      sourceKey,
      options?.orderId ?? null,
      options?.paymentId ?? null,
      expiresAt,
      Date.now(),
    )
    .run();
}

export async function listCreditLots(
  userId: string,
  now = Date.now(),
): Promise<CreditGrantRecord[]> {
  await expireCredits(userId, now);
  return getDb()
    .select()
    .from(creditGrant)
    .where(
      and(
        eq(creditGrant.userId, userId),
        gt(creditGrant.remainingAmount, 0),
        or(isNull(creditGrant.expiresAt), gt(creditGrant.expiresAt, now)),
      ),
    )
    .orderBy(
      sql`CASE WHEN ${creditGrant.expiresAt} IS NULL THEN 1 ELSE 0 END ASC`,
      asc(creditGrant.expiresAt),
      asc(creditGrant.createdAt),
      asc(creditGrant.id),
    )
    .limit(100);
}

export async function listCreditAllocations(userId: string): Promise<CreditAllocationRecord[]> {
  return getDb()
    .select()
    .from(creditAllocation)
    .where(eq(creditAllocation.userId, userId))
    .orderBy(desc(creditAllocation.createdAt), desc(creditAllocation.id))
    .limit(100);
}
