import { and, eq, inArray, sql } from "drizzle-orm";
import { paymentAlert as a } from "../../../db/postgres-schema";
import { getDb } from "./client";
import type { PaymentAlertStore } from "../contracts";
export function paymentAlertStore(): PaymentAlertStore {
  const db = getDb();
  return {
    async find(id) {
      return (await db.select().from(a).where(eq(a.id, id)).limit(1))[0];
    },
    async claim(id, lease, now) {
      const [row] = await db
        .update(a)
        .set({
          status: "processing",
          lease,
          leaseUntil: now + 120000,
          attempts: sql`${a.attempts}+1`,
        })
        .where(
          and(
            eq(a.id, id),
            eq(a.status, "pending"),
            sql`${a.availableAt}<=${now}`,
            sql`${a.attempts}<6`,
          ),
        )
        .returning();
      return row;
    },
    async settle(id, lease, outcome, error) {
      const now = Date.now();
      await db
        .update(a)
        .set({
          status: sql`CASE WHEN ${outcome}='sent' THEN 'sent' WHEN ${outcome}='failed' OR ${a.attempts}>=6 THEN 'failed' ELSE 'pending' END`,
          availableAt: sql`CAST(${now} AS bigint)+(${a.attempts}*${a.attempts}*60000)`,
          lease: null,
          leaseUntil: 0,
          error,
        })
        .where(and(eq(a.id, id), eq(a.lease, lease), eq(a.status, "processing")));
    },
    async due(now) {
      await db
        .update(a)
        .set({ status: "failed", lease: null, leaseUntil: 0, error: "interrupted" })
        .where(
          and(
            eq(a.status, "processing"),
            sql`${a.leaseUntil}<=${now}`,
            inArray(
              a.id,
              db
                .select({ id: a.id })
                .from(a)
                .where(and(eq(a.status, "processing"), sql`${a.leaseUntil}<=${now}`))
                .orderBy(a.leaseUntil, a.id)
                .limit(20),
            ),
          ),
        );
      return db
        .select()
        .from(a)
        .where(and(eq(a.status, "pending"), sql`${a.availableAt}<=${now}`))
        .orderBy(a.availableAt, a.id)
        .limit(20);
    },
    failures: () =>
      db.select().from(a).where(eq(a.status, "failed")).orderBy(a.availableAt, a.id).limit(50),
    async retry(id) {
      const rows = await db
        .update(a)
        .set({ status: "pending", attempts: 0, availableAt: Date.now(), error: null })
        .where(and(eq(a.id, id), eq(a.status, "failed"), sql`${a.leaseUntil}<=${Date.now()}`))
        .returning({ id: a.id });
      return rows.length === 1;
    },
  };
}
