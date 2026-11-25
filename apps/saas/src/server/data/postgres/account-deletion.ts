import { eq, sql } from "drizzle-orm";
import { user, userFile, verification } from "../../../db/postgres-schema";
import { getDb } from "./client";
import { deletionAllowed } from "../deletion-policy";
import type { AppStore } from "../contracts";

export function accountDeletionStore(): AppStore["accountDeletion"] {
  const db = getDb();
  return {
    async begin(userId) {
      return db.transaction(async (tx) => {
        await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
        const result = await tx.execute(
          sql`UPDATE "user" SET deletion_started_at=coalesce(deletion_started_at,${Date.now()}) WHERE id=${userId} AND ${sql.raw(deletionAllowed)} RETURNING id`,
        );
        return result.rows.length === 1;
      });
    },
    files: (userId) => db.select().from(userFile).where(eq(userFile.userId, userId)).limit(10),
    async finish(userId) {
      return db.transaction(async (tx) => {
        await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
        await tx.delete(verification).where(eq(verification.value, userId));
        const result = await tx.execute(
          sql`DELETE FROM "user" WHERE id=${userId} AND deletion_started_at IS NOT NULL AND ${sql.raw(deletionAllowed)} AND NOT EXISTS (SELECT 1 FROM user_file WHERE user_id="user".id) RETURNING id`,
        );
        return result.rows.length === 1;
      });
    },
  };
}
