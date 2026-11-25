import { eq } from "drizzle-orm";
import { userFile } from "../../../db/schema";
import { getDb } from "./client";
import { requireD1 } from "./binding";
import { deletionAllowed } from "../deletion-policy";
import type { AppStore } from "../contracts";

export function accountDeletionStore(): AppStore["accountDeletion"] {
  return {
    async begin(userId) {
      const result = await requireD1()
        .prepare(
          `UPDATE "user" SET deletion_started_at=coalesce(deletion_started_at,?) WHERE id=? AND ${deletionAllowed} RETURNING id`,
        )
        .bind(Date.now(), userId)
        .all();
      return result.results.length === 1;
    },
    files: (userId) => getDb().select().from(userFile).where(eq(userFile.userId, userId)).limit(10),
    async finish(userId) {
      const result = await requireD1().batch([
        requireD1().prepare("DELETE FROM verification WHERE value=?").bind(userId),
        requireD1()
          .prepare(
            `DELETE FROM "user" WHERE id=? AND deletion_started_at IS NOT NULL AND ${deletionAllowed} AND NOT EXISTS (SELECT 1 FROM user_file WHERE user_id="user".id) RETURNING id`,
          )
          .bind(userId),
      ]);
      return result[1].results.length === 1;
    },
  };
}
