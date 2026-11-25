import { and, eq, inArray, isNull, isNotNull, or, sql } from "drizzle-orm";
import { newsletterSubscriber as n } from "../../../db/postgres-schema";
import { getDb } from "./client";
import type { NewsletterStore } from "../contracts";

export function newsletterStore(): NewsletterStore {
  const db = getDb();
  return {
    async intent(email, subscribed, provider, target) {
      const now = Date.now(),
        date = new Date(now);
      const sameTarget = or(
        eq(n.syncTarget, target),
        and(eq(n.syncProvider, "local"), eq(n.syncVersion, 0)),
      );
      await db
        .insert(n)
        .values({
          id: crypto.randomUUID(),
          email,
          confirmedAt: subscribed ? date : null,
          unsubscribedAt: subscribed ? null : date,
          syncProvider: provider,
          syncTarget: target,
          syncVersion: 1,
          syncStatus: provider === "local" ? "synced" : "pending",
          syncAvailableAt: now,
        })
        .onConflictDoUpdate({
          target: n.email,
          set: {
            confirmedAt: subscribed ? date : n.confirmedAt,
            unsubscribedAt: subscribed ? null : date,
            syncProvider: provider,
            syncTarget: target,
            syncVersion: sql`${n.syncVersion}+1`,
            syncStatus: sql`CASE WHEN ${n.syncStatus}='failed' THEN 'failed' WHEN ${n.syncStatus}='processing' THEN CASE WHEN ${n.syncLeaseUntil}>${now} THEN 'processing' ELSE 'failed' END ELSE ${provider === "local" ? "synced" : "pending"} END`,
            syncAttempts: 0,
            syncAvailableAt: now,
            syncRemoteStatus: sql`CASE WHEN ${n.syncStatus}='failed' THEN ${n.syncRemoteStatus} WHEN ${n.syncStatus}='processing' AND ${n.syncLeaseUntil}<=${now} THEN 'interrupted' ELSE NULL END`,
          },
          setWhere: and(
            sameTarget,
            or(
              subscribed ? isNotNull(n.unsubscribedAt) : isNull(n.unsubscribedAt),
              sql`${n.syncTarget}<>${target}`,
            ),
          ),
        });
      return (await db.select().from(n).where(eq(n.email, email)).limit(1))[0]!;
    },
    async find(id) {
      return (await db.select().from(n).where(eq(n.id, id)).limit(1))[0];
    },
    async claim(id, lease, now) {
      const [row] = await db
        .update(n)
        .set({
          syncStatus: "processing",
          syncLease: lease,
          syncLeaseUntil: now + 120000,
          syncAttempts: sql`${n.syncAttempts}+1`,
        })
        .where(
          and(
            eq(n.id, id),
            eq(n.syncStatus, "pending"),
            sql`${n.syncAvailableAt}<=${now}`,
            sql`${n.syncLeaseUntil}<=${now}`,
            sql`${n.syncAttempts}<6`,
          ),
        )
        .returning();
      return row;
    },
    async settle(id, lease, version, success, remoteStatus, permanent = false) {
      const now = Date.now();
      await db
        .update(n)
        .set({
          syncStatus: sql`CASE WHEN ${permanent} THEN 'failed' WHEN ${n.syncVersion}<>${version} THEN 'pending' WHEN ${success} THEN 'synced' WHEN ${n.syncAttempts}>=6 THEN 'failed' ELSE 'pending' END`,
          syncAvailableAt: sql`CASE WHEN ${n.syncVersion}<>${version} THEN ${now} ELSE CAST(${now} AS bigint)+(${n.syncAttempts}*${n.syncAttempts}*60000) END`,
          syncAttempts: sql`CASE WHEN ${n.syncVersion}<>${version} THEN 0 ELSE ${n.syncAttempts} END`,
          syncLease: null,
          syncLeaseUntil: 0,
          syncRemoteStatus: sql`CASE WHEN ${permanent} OR ${n.syncVersion}=${version} THEN ${remoteStatus} ELSE NULL END`,
        })
        .where(and(eq(n.id, id), eq(n.syncLease, lease)));
    },
    async due(now) {
      // An interrupted in-flight call has an unknown external outcome. Require
      // operator reconciliation rather than run two versions concurrently.
      await db
        .update(n)
        .set({
          syncStatus: "failed",
          syncLease: null,
          syncLeaseUntil: 0,
          syncRemoteStatus: "interrupted",
        })
        .where(
          and(
            eq(n.syncStatus, "processing"),
            sql`${n.syncLeaseUntil}<=${now}`,
            inArray(
              n.id,
              db
                .select({ id: n.id })
                .from(n)
                .where(and(eq(n.syncStatus, "processing"), sql`${n.syncLeaseUntil}<=${now}`))
                .orderBy(n.syncLeaseUntil, n.id)
                .limit(20),
            ),
          ),
        );
      return db
        .select()
        .from(n)
        .where(and(eq(n.syncStatus, "pending"), sql`${n.syncAvailableAt}<=${now}`))
        .orderBy(n.syncAvailableAt, n.id)
        .limit(20);
    },
    failures: () =>
      db
        .select()
        .from(n)
        .where(eq(n.syncStatus, "failed"))
        .orderBy(n.syncAvailableAt, n.id)
        .limit(50),
    async retry(id) {
      const rows = await db
        .update(n)
        .set({
          syncStatus: "pending",
          syncAttempts: 0,
          syncAvailableAt: Date.now(),
          syncRemoteStatus: null,
        })
        .where(
          and(eq(n.id, id), eq(n.syncStatus, "failed"), sql`${n.syncLeaseUntil}<=${Date.now()}`),
        )
        .returning({ id: n.id });
      return rows.length === 1;
    },
  };
}
