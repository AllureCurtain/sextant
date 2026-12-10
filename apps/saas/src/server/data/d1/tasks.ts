import { and, desc, eq } from "drizzle-orm";
import { generationTask } from "../../../db/schema";
import { getDb } from "./client";
import { requireD1 } from "./binding";
import { getOrCreateEntitlement } from "./credits";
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
      await getOrCreateEntitlement(input.userId);
      const dayFloor = input.createdAt - 86400000;
      await requireD1()
        .prepare(
          `INSERT INTO generation_task
        (id,user_id,request_key,input_hash,kind,model,input,status,cost,attempts,created_at,updated_at,expires_at,lease_until)
        SELECT ?,?,?,?,?,?,?,'queued',?,0,?,?,?,0
        WHERE EXISTS (SELECT 1 FROM entitlement WHERE user_id=? AND credits>=? AND credit_debt=0)
        AND (SELECT count(*) FROM generation_task WHERE user_id=? AND status IN ('queued','running'))<3
        AND (SELECT count(*) FROM generation_task WHERE created_at>=?)<100
        AND (SELECT count(*) FROM credit_ledger WHERE kind='reserve' AND created_at>=?)<100
        ON CONFLICT(user_id,request_key) DO NOTHING`,
        )
        .bind(
          input.id,
          input.userId,
          input.requestKey,
          input.inputHash,
          input.kind,
          input.model,
          input.input,
          input.cost,
          input.createdAt,
          input.createdAt,
          input.expiresAt,
          input.userId,
          input.cost,
          input.userId,
          dayFloor,
          dayFloor,
        )
        .run();
      const task = asTask(
        await db.query.generationTask.findFirst({
          where: and(
            eq(generationTask.userId, input.userId),
            eq(generationTask.requestKey, input.requestKey),
          ),
        }),
      );
      if (task) return { task };
      const account = await getOrCreateEntitlement(input.userId);
      return {
        reason: account.credits < input.cost || account.creditDebt > 0 ? "credits" : "capacity",
      };
    },
    async claim(id, lease, now) {
      const result = await requireD1()
        .prepare(
          "UPDATE generation_task SET status='running',lease=?,lease_until=?,attempts=1,updated_at=? WHERE id=? AND status='queued' AND expires_at>? RETURNING id",
        )
        .bind(lease, now + 180000, now, id, now)
        .all();
      return result.results.length ? find(id) : undefined;
    },
    async settle(id, lease, result, error) {
      const out = await requireD1()
        .prepare(
          "UPDATE generation_task SET status=?,result=?,error=?,input='',updated_at=?,lease_until=0 WHERE id=? AND status='running' AND lease=? AND lease_until>? RETURNING id",
        )
        .bind(
          result === null ? "failed" : "succeeded",
          result,
          error,
          Date.now(),
          id,
          lease,
          Date.now(),
        )
        .all();
      return out.results.length === 1;
    },
    async remove(id, userId) {
      const existing = await find(id, userId);
      if (!existing) return "missing";
      if (existing.status === "queued" || existing.status === "running") return "active";
      const out = await requireD1()
        .prepare(
          "DELETE FROM generation_task WHERE id=? AND user_id=? AND status IN ('succeeded','failed') RETURNING id",
        )
        .bind(id, userId)
        .all();
      if (out.results.length === 1) return "deleted";
      const latest = await find(id, userId);
      return latest ? "active" : "missing";
    },
    async maintain(now) {
      await requireD1()
        .prepare(
          "UPDATE generation_task SET status='failed',error='expired',input='',updated_at=?,lease_until=0 WHERE id IN (SELECT id FROM generation_task WHERE (status='queued' AND expires_at<=?) OR (status='running' AND lease_until<=?) ORDER BY created_at LIMIT 50)",
        )
        .bind(now, now, now)
        .run();
      return (await db
        .select()
        .from(generationTask)
        .where(eq(generationTask.status, "queued"))
        .orderBy(generationTask.createdAt)
        .limit(50)) as TaskRecord[];
    },
  };
}
