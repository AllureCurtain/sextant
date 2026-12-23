import { and, desc, eq, isNull, sql } from "drizzle-orm";
import {
  creditLedger,
  creditRedemption,
  creditRedemptionCode,
  entitlement,
} from "../../../db/postgres-schema";
import type { AppStore, CreditRedemptionRecord, RedemptionCodeRecord } from "../contracts";
import { getDb, type PostgresDatabase, type PostgresTransaction } from "./client";
import { ensureCredits } from "./credits";

const CODE_PAGE_SIZE = 20;
const DAY_MS = 86_400_000;

const publicCodeColumns = {
  id: creditRedemptionCode.id,
  name: creditRedemptionCode.name,
  credits: creditRedemptionCode.credits,
  maxTotalClaims: creditRedemptionCode.maxTotalClaims,
  maxPerUser: creditRedemptionCode.maxPerUser,
  claimedCount: creditRedemptionCode.claimedCount,
  lotTtlDays: creditRedemptionCode.lotTtlDays,
  expiresAt: creditRedemptionCode.expiresAt,
  revokedAt: creditRedemptionCode.revokedAt,
  createdBy: creditRedemptionCode.createdBy,
  createdAt: creditRedemptionCode.createdAt,
};

const receiptColumns = {
  id: creditRedemption.id,
  codeId: creditRedemption.codeId,
  codeName: creditRedemptionCode.name,
  userId: creditRedemption.userId,
  requestKey: creditRedemption.requestKey,
  ledgerId: creditRedemption.ledgerId,
  grantId: creditRedemption.grantId,
  credits: creditRedemption.credits,
  lotExpiresAt: creditRedemption.lotExpiresAt,
  createdAt: creditRedemption.createdAt,
};

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; cause?: { code?: string } };
  return err.code === "23505" || err.cause?.code === "23505";
}

async function findReceipt(
  executor: PostgresDatabase | PostgresTransaction,
  userId: string,
  requestKey: string,
): Promise<CreditRedemptionRecord | undefined> {
  const [row] = await executor
    .select(receiptColumns)
    .from(creditRedemption)
    .innerJoin(creditRedemptionCode, eq(creditRedemption.codeId, creditRedemptionCode.id))
    .where(and(eq(creditRedemption.userId, userId), eq(creditRedemption.requestKey, requestKey)))
    .limit(1);
  return row;
}

export function redemptionStore(): AppStore["redemptions"] {
  const db = getDb();

  return {
    async createCode(input): Promise<RedemptionCodeRecord> {
      const [row] = await db
        .insert(creditRedemptionCode)
        .values({
          id: input.id,
          name: input.name,
          codeHash: input.codeHash,
          credits: input.credits,
          maxTotalClaims: input.maxTotalClaims,
          maxPerUser: input.maxPerUser,
          lotTtlDays: input.lotTtlDays,
          expiresAt: input.expiresAt,
          createdBy: input.createdBy,
          createdAt: Date.now(),
        })
        .returning(publicCodeColumns);
      return row;
    },

    async listCodes(offset: number) {
      const safeOffset = Math.max(0, Math.trunc(offset));
      const rows = await db
        .select(publicCodeColumns)
        .from(creditRedemptionCode)
        .orderBy(desc(creditRedemptionCode.createdAt), desc(creditRedemptionCode.id))
        .limit(CODE_PAGE_SIZE + 1)
        .offset(safeOffset);
      const hasMore = rows.length > CODE_PAGE_SIZE;
      return {
        codes: hasMore ? rows.slice(0, CODE_PAGE_SIZE) : rows,
        next: hasMore ? String(safeOffset + CODE_PAGE_SIZE) : null,
      };
    },

    async revokeCode(id: string): Promise<boolean> {
      const rows = await db
        .update(creditRedemptionCode)
        .set({ revokedAt: Date.now() })
        .where(and(eq(creditRedemptionCode.id, id), isNull(creditRedemptionCode.revokedAt)))
        .returning({ id: creditRedemptionCode.id });
      return rows.length === 1;
    },

    async listUserRedemptions(userId: string): Promise<CreditRedemptionRecord[]> {
      return db
        .select(receiptColumns)
        .from(creditRedemption)
        .innerJoin(creditRedemptionCode, eq(creditRedemption.codeId, creditRedemptionCode.id))
        .where(eq(creditRedemption.userId, userId))
        .orderBy(desc(creditRedemption.createdAt), desc(creditRedemption.id))
        .limit(50);
    },

    async redeem({ userId, codeHash, requestKey, now }) {
      try {
        return await db.transaction(async (tx) => {
          const account = await ensureCredits(tx, userId, now);
          const existing = await findReceipt(tx, userId, requestKey);
          if (existing) {
            return {
              ok: true as const,
              replayed: true,
              receipt: existing,
              credits: account.credits,
            };
          }

          const codeResult = await tx.execute<{
            id: string;
            name: string;
            credits: string | number;
            max_total_claims: string | number;
            max_per_user: string | number;
            claimed_count: string | number;
            lot_ttl_days: string | number | null;
            expires_at: string | number | null;
            revoked_at: string | number | null;
          }>(
            sql`SELECT id, name, credits, max_total_claims, max_per_user, claimed_count, lot_ttl_days, expires_at, revoked_at
              FROM credit_redemption_code
              WHERE code_hash = ${codeHash}
              FOR UPDATE`,
          );
          const code = codeResult.rows[0];
          if (
            !code ||
            code.revoked_at !== null ||
            (code.expires_at !== null && Number(code.expires_at) <= now) ||
            Number(code.claimed_count) >= Number(code.max_total_claims)
          ) {
            return { ok: false as const, reason: "invalid" as const };
          }

          const countResult = await tx.execute<{ count: string | number }>(
            sql`SELECT COUNT(*)::bigint AS count
              FROM credit_redemption
              WHERE code_id = ${code.id} AND user_id = ${userId}`,
          );
          if (Number(countResult.rows[0]?.count ?? 0) >= Number(code.max_per_user)) {
            return { ok: false as const, reason: "invalid" as const };
          }

          const redemptionId = crypto.randomUUID();
          const ledgerId = `redeem:${redemptionId}`;
          const grantId = `lot:${ledgerId}`;
          const creditsAmount = Number(code.credits);
          const lotExpiresAt =
            code.lot_ttl_days !== null ? now + Number(code.lot_ttl_days) * DAY_MS : null;

          await tx.insert(creditLedger).values({
            id: ledgerId,
            userId,
            amount: creditsAmount,
            kind: "redeem",
            sourceKey: ledgerId,
            expiresAt: lotExpiresAt,
            createdAt: now,
          });

          await tx.insert(creditRedemption).values({
            id: redemptionId,
            codeId: code.id,
            userId,
            requestKey,
            ledgerId,
            grantId,
            credits: creditsAmount,
            lotExpiresAt,
            createdAt: now,
          });

          const updated = await tx.query.entitlement.findFirst({
            where: eq(entitlement.userId, userId),
          });
          const receipt: CreditRedemptionRecord = {
            id: redemptionId,
            codeId: code.id,
            codeName: code.name,
            userId,
            requestKey,
            ledgerId,
            grantId,
            credits: creditsAmount,
            lotExpiresAt,
            createdAt: now,
          };

          return {
            ok: true as const,
            replayed: false,
            receipt,
            credits: updated!.credits,
          };
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          const existing = await findReceipt(db, userId, requestKey);
          if (existing) {
            const account = await db.query.entitlement.findFirst({
              where: eq(entitlement.userId, userId),
            });
            return {
              ok: true as const,
              replayed: true,
              receipt: existing,
              credits: account?.credits ?? 0,
            };
          }
          return { ok: false as const, reason: "invalid" as const };
        }
        const message = error instanceof Error ? error.message : String(error);
        const causeMessage =
          error && typeof error === "object" && "cause" in error
            ? String((error as { cause?: unknown }).cause)
            : "";
        if (
          message.includes("redemption unavailable") ||
          causeMessage.includes("redemption unavailable")
        ) {
          return { ok: false as const, reason: "invalid" as const };
        }
        throw error;
      }
    },
  };
}
