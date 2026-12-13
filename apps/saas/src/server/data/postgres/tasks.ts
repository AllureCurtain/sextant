import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { generationTask } from "../../../db/postgres-schema";
import { getDb } from "./client";
import { ensureCredits } from "./credits";
import type { TaskRecord, TaskStore } from "../contracts";
const asTask = (row: typeof generationTask.$inferSelect | undefined) =>
  row as TaskRecord | undefined;
export function taskStore(): TaskStore {
  const db = getDb();
  const find: TaskStore["find"] = async (id, userId) =>
    asTask(
      await db.query.generationTask.findFirst({
        where: and(
          eq(generationTask.id, id),
          userId ? eq(generationTask.userId, userId) : undefined,
        ),
      }),
    );
  return {
    find,
    async list(userId) {
      return (await db
        .select()
        .from(generationTask)
        .where(eq(generationTask.userId, userId))
        .orderBy(desc(generationTask.createdAt))
        .limit(50)) as TaskRecord[];
    },
    async reserve(input) {
      return db.transaction(async (tx) => {
        // Serialize the deployment-wide inference budget before account locks.
        await tx.execute(sql`SELECT pg_advisory_xact_lock(73819472)`);
        const account = await ensureCredits(tx, input.userId);
        const existing = asTask(
          await tx.query.generationTask.findFirst({
            where: and(
              eq(generationTask.userId, input.userId),
              eq(generationTask.requestKey, input.requestKey),
            ),
          }),
        );
        if (existing) return { task: existing };
        if (account.credits < input.cost || account.creditDebt > 0)
          return { reason: "credits" as const };
        const dayFloor = input.createdAt - 86400000;
        const counts = await tx.execute<{ active: string; daily: string; ledger_daily: string }>(
          sql`SELECT
          (SELECT count(*) FROM generation_task WHERE user_id=${input.userId} AND status IN ('queued','running')) AS active,
          (SELECT count(*) FROM generation_task WHERE created_at>=${dayFloor}) AS daily,
          (SELECT count(*) FROM credit_ledger WHERE kind='reserve' AND created_at>=${dayFloor}) AS ledger_daily`,
        );
        if (
          Number(counts.rows[0].active) >= 3 ||
          Number(counts.rows[0].daily) >= 100 ||
          Number(counts.rows[0].ledger_daily) >= 100
        )
          return { reason: "capacity" as const };
        const [task] = await tx
          .insert(generationTask)
          .values({
            ...input,
            status: "queued",
            attempts: 0,
            updatedAt: input.createdAt,
            leaseUntil: 0,
          })
          .returning();
        return { task: asTask(task) };
      });
    },
    async claim(id, lease, now) {
      const [task] = await db
        .update(generationTask)
        .set({ status: "running", lease, leaseUntil: now + 180000, attempts: 1, updatedAt: now })
        .where(
          and(
            eq(generationTask.id, id),
            eq(generationTask.status, "queued"),
            gt(generationTask.expiresAt, now),
          ),
        )
        .returning();
      return asTask(task);
    },
    async settle(id, lease, result, error) {
      const rows = await db
        .update(generationTask)
        .set({
          status: result === null ? "failed" : "succeeded",
          result,
          error,
          input: "",
          updatedAt: Date.now(),
          leaseUntil: 0,
        })
        .where(
          and(
            eq(generationTask.id, id),
            eq(generationTask.status, "running"),
            eq(generationTask.lease, lease),
            gt(generationTask.leaseUntil, Date.now()),
          ),
        )
        .returning({ id: generationTask.id });
      return rows.length === 1;
    },
    async remove(id, userId) {
      const existing = await find(id, userId);
      if (!existing) return "missing";
      if (existing.status === "queued" || existing.status === "running") return "active";
      const rows = await db
        .delete(generationTask)
        .where(
          and(
            eq(generationTask.id, id),
            eq(generationTask.userId, userId),
            inArray(generationTask.status, ["succeeded", "failed"]),
          ),
        )
        .returning({ id: generationTask.id });
      if (rows.length === 1) return "deleted";
      const latest = await find(id, userId);
      return latest ? "active" : "missing";
    },
    async maintain(now) {
      await db.execute(
        sql`UPDATE generation_task SET status='failed',error='expired',input='',updated_at=${now},lease_until=0
          WHERE ((status='queued' AND expires_at<=${now}) OR (status='running' AND lease_until<=${now}))
          AND id IN (SELECT id FROM generation_task WHERE (status='queued' AND expires_at<=${now}) OR (status='running' AND lease_until<=${now}) ORDER BY created_at LIMIT 50)`,
      );
      return (await db
        .select()
        .from(generationTask)
        .where(eq(generationTask.status, "queued"))
        .orderBy(generationTask.createdAt)
        .limit(50)) as TaskRecord[];
    },
  };
}
