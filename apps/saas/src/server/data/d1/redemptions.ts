import { and, desc, eq, isNull } from "drizzle-orm";
import * as s from "../../../db/schema";
import type { AppStore, CreditRedemptionRecord, RedemptionCodeRecord } from "../contracts";
import { requireD1 } from "./binding";
import { getDb } from "./client";
import { getOrCreateEntitlement } from "./credits";

const PAGE_SIZE = 20;
const DAY_MS = 86_400_000;

export function redemptionStore(): AppStore["redemptions"] {
  const db = getDb();

  const codeColumns = {
    id: s.creditRedemptionCode.id,
    name: s.creditRedemptionCode.name,
    credits: s.creditRedemptionCode.credits,
    maxTotalClaims: s.creditRedemptionCode.maxTotalClaims,
    maxPerUser: s.creditRedemptionCode.maxPerUser,
    claimedCount: s.creditRedemptionCode.claimedCount,
    lotTtlDays: s.creditRedemptionCode.lotTtlDays,
    expiresAt: s.creditRedemptionCode.expiresAt,
    revokedAt: s.creditRedemptionCode.revokedAt,
    createdBy: s.creditRedemptionCode.createdBy,
    createdAt: s.creditRedemptionCode.createdAt,
  };

  const receiptColumns = {
    id: s.creditRedemption.id,
    codeId: s.creditRedemption.codeId,
    codeName: s.creditRedemptionCode.name,
    userId: s.creditRedemption.userId,
    requestKey: s.creditRedemption.requestKey,
    ledgerId: s.creditRedemption.ledgerId,
    grantId: s.creditRedemption.grantId,
    credits: s.creditRedemption.credits,
    lotExpiresAt: s.creditRedemption.lotExpiresAt,
    createdAt: s.creditRedemption.createdAt,
  };

  async function findReceipt(
    userId: string,
    requestKey: string,
  ): Promise<CreditRedemptionRecord | undefined> {
    const [row] = await db
      .select(receiptColumns)
      .from(s.creditRedemption)
      .innerJoin(s.creditRedemptionCode, eq(s.creditRedemptionCode.id, s.creditRedemption.codeId))
      .where(
        and(eq(s.creditRedemption.userId, userId), eq(s.creditRedemption.requestKey, requestKey)),
      )
      .limit(1);
    return row;
  }

  return {
    async createCode(input): Promise<RedemptionCodeRecord> {
      const createdAt = Date.now();
      await db.insert(s.creditRedemptionCode).values({
        id: input.id,
        name: input.name,
        codeHash: input.codeHash,
        credits: input.credits,
        maxTotalClaims: input.maxTotalClaims,
        maxPerUser: input.maxPerUser,
        claimedCount: 0,
        lotTtlDays: input.lotTtlDays,
        expiresAt: input.expiresAt,
        revokedAt: null,
        createdBy: input.createdBy,
        createdAt,
      });
      return {
        id: input.id,
        name: input.name,
        credits: input.credits,
        maxTotalClaims: input.maxTotalClaims,
        maxPerUser: input.maxPerUser,
        claimedCount: 0,
        lotTtlDays: input.lotTtlDays,
        expiresAt: input.expiresAt,
        revokedAt: null,
        createdBy: input.createdBy,
        createdAt,
      };
    },

    async listCodes(offset) {
      const safeOffset = Math.max(0, Math.floor(offset));
      const rows = await db
        .select(codeColumns)
        .from(s.creditRedemptionCode)
        .orderBy(desc(s.creditRedemptionCode.createdAt), desc(s.creditRedemptionCode.id))
        .limit(PAGE_SIZE + 1)
        .offset(safeOffset);
      return {
        codes: rows.slice(0, PAGE_SIZE),
        next: rows.length > PAGE_SIZE ? String(safeOffset + PAGE_SIZE) : null,
      };
    },

    async revokeCode(id) {
      const rows = await db
        .update(s.creditRedemptionCode)
        .set({ revokedAt: Date.now() })
        .where(and(eq(s.creditRedemptionCode.id, id), isNull(s.creditRedemptionCode.revokedAt)))
        .returning({ id: s.creditRedemptionCode.id });
      return rows.length === 1;
    },

    async listUserRedemptions(userId) {
      return db
        .select(receiptColumns)
        .from(s.creditRedemption)
        .innerJoin(s.creditRedemptionCode, eq(s.creditRedemptionCode.id, s.creditRedemption.codeId))
        .where(eq(s.creditRedemption.userId, userId))
        .orderBy(desc(s.creditRedemption.createdAt), desc(s.creditRedemption.id))
        .limit(50);
    },

    async redeem({ userId, codeHash, requestKey, now }) {
      const currentEntitlement = await getOrCreateEntitlement(userId);
      const existing = await findReceipt(userId, requestKey);
      if (existing) {
        return {
          ok: true,
          replayed: true,
          receipt: existing,
          credits: currentEntitlement.credits,
        };
      }

      const code = await db.query.creditRedemptionCode.findFirst({
        where: eq(s.creditRedemptionCode.codeHash, codeHash),
      });
      if (
        !code ||
        code.revokedAt !== null ||
        (code.expiresAt !== null && code.expiresAt <= now) ||
        code.claimedCount >= code.maxTotalClaims
      ) {
        return { ok: false, reason: "invalid" };
      }

      const redemptionId = crypto.randomUUID();
      const ledgerId = `redeem:${redemptionId}`;
      const grantId = `lot:${ledgerId}`;
      const lotExpiresAt = code.lotTtlDays !== null ? now + code.lotTtlDays * DAY_MS : null;
      const binding = requireD1();

      try {
        const results = await binding.batch([
          binding
            .prepare(
              "INSERT INTO credit_ledger (id, user_id, amount, kind, source_key, expires_at, created_at) VALUES (?, ?, ?, 'redeem', ?, ?, ?)",
            )
            .bind(ledgerId, userId, code.credits, ledgerId, lotExpiresAt, now),
          binding
            .prepare(
              "INSERT INTO credit_redemption (id, code_id, user_id, request_key, ledger_id, grant_id, credits, lot_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(
              redemptionId,
              code.id,
              userId,
              requestKey,
              ledgerId,
              grantId,
              code.credits,
              lotExpiresAt,
              now,
            ),
          binding.prepare("SELECT credits FROM entitlement WHERE user_id = ?").bind(userId),
        ]);
        const credits = Number((results[2].results[0] as { credits: number }).credits);
        return {
          ok: true,
          replayed: false,
          receipt: {
            id: redemptionId,
            codeId: code.id,
            codeName: code.name,
            userId,
            requestKey,
            ledgerId,
            grantId,
            credits: code.credits,
            lotExpiresAt,
            createdAt: now,
          },
          credits,
        };
      } catch (error) {
        const replayed = await findReceipt(userId, requestKey);
        if (replayed) {
          const row = await binding
            .prepare("SELECT credits FROM entitlement WHERE user_id = ?")
            .bind(userId)
            .first<{ credits: number }>();
          return {
            ok: true,
            replayed: true,
            receipt: replayed,
            credits: row ? Number(row.credits) : currentEntitlement.credits,
          };
        }
        const message = error instanceof Error ? error.message : String(error);
        if (
          message.includes("redemption unavailable") ||
          message.includes("UNIQUE constraint") ||
          message.includes("CHECK constraint")
        ) {
          return { ok: false, reason: "invalid" };
        }
        throw error;
      }
    },
  };
}
