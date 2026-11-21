import { eq } from "drizzle-orm";
import { entitlement } from "../db/schema";
import { getDb } from "./db";
import { getEnv } from "./env";

export const SIGNUP_CREDITS = 10;

/** D1 batch + ledger triggers make initialization and the signup grant atomic. */
export async function getOrCreateEntitlement(userId: string) {
  const db = getEnv().DB;
  const now = Date.now();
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
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw new Error("Credits must be positive integers");
  await getOrCreateEntitlement(userId);
  const db = getEnv().DB;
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
) {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw new Error("Credits must be positive integers");
  await getOrCreateEntitlement(userId);
  await getEnv()
    .DB.prepare(
      "INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING",
    )
    .bind(crypto.randomUUID(), userId, amount, kind, sourceKey, Date.now())
    .run();
}
