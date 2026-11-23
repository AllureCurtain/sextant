import { eq, sql } from "drizzle-orm";
import { creditLedger, entitlement } from "../../../db/postgres-schema";
import { getDb, type PostgresTransaction } from "./client";
import { SIGNUP_CREDITS, validateCreditUnits } from "../policy";

/** Row locks and ledger triggers serialize every balance mutation for an account. */
export async function ensureCredits(tx: PostgresTransaction, userId: string) {
  await tx.insert(entitlement).values({ userId, credits: 0 }).onConflictDoNothing();
  await tx.select().from(entitlement).where(eq(entitlement.userId, userId)).for("update");
  await tx.execute(sql`INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,created_at)
    SELECT ${`signup:${userId}`},${userId},${SIGNUP_CREDITS},'signup',${`signup:${userId}`},${Date.now()}
    WHERE NOT EXISTS (SELECT 1 FROM credit_ledger WHERE user_id=${userId})
    ON CONFLICT DO NOTHING`);
  const row = await tx.query.entitlement.findFirst({ where: eq(entitlement.userId, userId) });
  if (!row) throw new Error("Entitlement initialization failed");
  return row;
}

export const getOrCreateEntitlement = (userId: string) =>
  getDb().transaction((tx) => ensureCredits(tx, userId));

export async function consumeCredits(
  userId: string,
  amount: number,
  action: string,
  requestKey: string,
) {
  validateCreditUnits(amount);
  return getDb().transaction(async (tx) => {
    await ensureCredits(tx, userId);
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
        createdAt: Date.now(),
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
) {
  validateCreditUnits(amount);
  await getDb().transaction(async (tx) => {
    await ensureCredits(tx, userId);
    await tx
      .insert(creditLedger)
      .values({ id: crypto.randomUUID(), userId, amount, kind, sourceKey, createdAt: Date.now() })
      .onConflictDoNothing();
  });
}
