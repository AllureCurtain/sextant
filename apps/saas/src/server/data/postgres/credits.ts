import { and, asc, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import {
  creditAllocation,
  creditGrant,
  creditLedger,
  entitlement,
} from "../../../db/postgres-schema";
import type { CreditAllocationRecord, CreditGrantOptions, CreditGrantRecord } from "../contracts";
import { getDb, type PostgresTransaction } from "./client";
import { SIGNUP_CREDITS, validateCreditUnits } from "../policy";

function validateExpiresAt(expiresAt: number | null | undefined) {
  if (
    expiresAt !== undefined &&
    expiresAt !== null &&
    (!Number.isSafeInteger(expiresAt) || expiresAt <= 0)
  ) {
    throw new Error("Credit expiration must be a positive safe integer");
  }
}

export async function expireLotsInTx(
  tx: PostgresTransaction,
  userId: string,
  now: number,
): Promise<number> {
  const result = await tx.execute<{ total: string | number }>(
    sql`SELECT COALESCE(SUM(remaining_amount), 0)::bigint AS total
      FROM credit_grant
      WHERE user_id = ${userId}
        AND remaining_amount > 0
        AND expires_at IS NOT NULL
        AND expires_at <= ${now}`,
  );
  const total = Number(result.rows[0]?.total ?? 0);
  if (total > 0) {
    const id = `expire:${crypto.randomUUID()}`;
    await tx.insert(creditLedger).values({
      id,
      userId,
      amount: -total,
      kind: "expire",
      sourceKey: id,
      createdAt: now,
    });
  }
  return total;
}

export async function expireCredits(userId: string, now = Date.now()): Promise<number> {
  return getDb().transaction(async (tx) => {
    const [locked] = await tx
      .select({ userId: entitlement.userId })
      .from(entitlement)
      .where(eq(entitlement.userId, userId))
      .for("update");
    if (!locked) return 0;
    return expireLotsInTx(tx, userId, now);
  });
}

/** Row locks and ledger triggers serialize every balance mutation for an account. */
export async function ensureCredits(tx: PostgresTransaction, userId: string, now = Date.now()) {
  await tx.insert(entitlement).values({ userId, credits: 0 }).onConflictDoNothing();
  await tx.select().from(entitlement).where(eq(entitlement.userId, userId)).for("update");
  await tx.execute(sql`INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,created_at)
    SELECT ${`signup:${userId}`},${userId},${SIGNUP_CREDITS},'signup',${`signup:${userId}`},${now}
    WHERE NOT EXISTS (SELECT 1 FROM credit_ledger WHERE user_id=${userId})
    ON CONFLICT DO NOTHING`);
  await expireLotsInTx(tx, userId, now);
  const row = await tx.query.entitlement.findFirst({ where: eq(entitlement.userId, userId) });
  if (!row) throw new Error("Entitlement initialization failed");
  return row;
}

export const getOrCreateEntitlement = (userId: string, now = Date.now()) =>
  getDb().transaction((tx) => ensureCredits(tx, userId, now));

export async function consumeCredits(
  userId: string,
  amount: number,
  action: string,
  requestKey: string,
) {
  validateCreditUnits(amount);
  const now = Date.now();
  return getDb().transaction(async (tx) => {
    await ensureCredits(tx, userId, now);
    const id = `consume:${userId}:${requestKey}`;
    await tx
      .insert(creditLedger)
      .values({
        id,
        userId,
        amount: -amount,
        kind: "consume",
        sourceKey: id,
        action,
        createdAt: now,
      })
      .onConflictDoNothing();
    const entry = await tx.query.creditLedger.findFirst({ where: eq(creditLedger.id, id) });
    const row = await tx.query.entitlement.findFirst({ where: eq(entitlement.userId, userId) });
    return { ok: Boolean(entry), credits: row!.credits, ledgerId: id };
  });
}

export async function grantCredits(
  userId: string,
  amount: number,
  sourceKey: string,
  kind: string,
  options?: CreditGrantOptions,
) {
  validateCreditUnits(amount);
  validateExpiresAt(options?.expiresAt);
  const now = Date.now();
  await getDb().transaction(async (tx) => {
    await ensureCredits(tx, userId, now);
    await tx
      .insert(creditLedger)
      .values({
        id: crypto.randomUUID(),
        userId,
        amount,
        kind,
        sourceKey,
        orderId: options?.orderId ?? null,
        paymentId: options?.paymentId ?? null,
        expiresAt: options?.expiresAt ?? null,
        createdAt: now,
      })
      .onConflictDoNothing();
  });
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
