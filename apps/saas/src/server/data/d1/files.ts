import { and, desc, eq, lt, ne, or, sql } from "drizzle-orm";
import { userFile } from "../../../db/schema";
import { getDb } from "./client";
import { planLimitSql } from "../plan-limits";
import type { AppStore } from "../contracts";

export function fileStore(): AppStore["files"] {
  const db = getDb();
  return {
    async reserve(input, quota) {
      // D1 serializes this single conditional INSERT; count and sum include reservations.
      const result = await db.run(sql`INSERT INTO user_file
        (id,user_id,name,key,content_type,size_bytes,status,updated_at)
        SELECT ${input.id},${input.userId},${input.name},${input.key},${input.contentType},${input.sizeBytes},'uploading',${Date.now()}
        WHERE (SELECT coalesce(sum(size_bytes),0) FROM user_file WHERE user_id=${input.userId}) + ${input.sizeBytes}
          <= min(${quota.bytes},${planLimitSql(input.userId, "storageBytes")})
        AND (SELECT count(*) FROM user_file WHERE user_id=${input.userId})
          < min(${quota.files},${planLimitSql(input.userId, "storageFiles")}) RETURNING id`);
      return result.results.length === 1;
    },
    async ready(id, userId) {
      const rows = await db
        .update(userFile)
        .set({ status: "ready", updatedAt: Date.now() })
        .where(
          and(eq(userFile.id, id), eq(userFile.userId, userId), eq(userFile.status, "uploading")),
        )
        .returning({ id: userFile.id });
      return rows.length === 1;
    },
    async beginDelete(id, userId, uploadingOnly = false) {
      const rows = await db
        .update(userFile)
        .set({ status: "deleting", updatedAt: Date.now() })
        .where(
          and(
            eq(userFile.id, id),
            eq(userFile.userId, userId),
            uploadingOnly ? eq(userFile.status, "uploading") : undefined,
          ),
        )
        .returning();
      return rows[0];
    },
    stale: (before) =>
      db
        .select()
        .from(userFile)
        .where(and(ne(userFile.status, "ready"), lt(userFile.updatedAt, before)))
        .orderBy(userFile.updatedAt)
        .limit(50),
    async hasKey(key) {
      return Boolean(await db.query.userFile.findFirst({ where: eq(userFile.key, key) }));
    },
    list: (userId) =>
      db
        .select()
        .from(userFile)
        .where(and(eq(userFile.userId, userId), eq(userFile.status, "ready")))
        .orderBy(desc(userFile.createdAt))
        .limit(100),
    page: (userId, limit, after) =>
      db
        .select()
        .from(userFile)
        .where(
          and(
            eq(userFile.userId, userId),
            eq(userFile.status, "ready"),
            after
              ? or(
                  lt(userFile.createdAt, new Date(after.createdAt)),
                  and(eq(userFile.createdAt, new Date(after.createdAt)), lt(userFile.id, after.id)),
                )
              : undefined,
          ),
        )
        .orderBy(desc(userFile.createdAt), desc(userFile.id))
        .limit(limit + 1),
    findOwned: (id, userId) =>
      db.query.userFile.findFirst({ where: and(eq(userFile.id, id), eq(userFile.userId, userId)) }),
    async delete(id, userId) {
      await db
        .delete(userFile)
        .where(
          and(eq(userFile.id, id), eq(userFile.userId, userId), eq(userFile.status, "deleting")),
        );
    },
  };
}
