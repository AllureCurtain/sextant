import { and, desc, eq, lt, ne, or, sql } from "drizzle-orm";
import { planLimits } from "../../../config/entitlements";
import { userFile, user, entitlement } from "../../../db/postgres-schema";
import { getDb } from "./client";
import type { AppStore } from "../contracts";

export function fileStore(): AppStore["files"] {
  const db = getDb();
  return {
    async reserve(input, quota) {
      return db.transaction(async (tx) => {
        // Serialize allocations without blocking foreign-key checks from billing.
        await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.id, input.userId))
          .for("no key update");
        const [account] = await tx
          .select()
          .from(entitlement)
          .where(eq(entitlement.userId, input.userId))
          .for("share");
        const limits = planLimits(account);
        const [usage] = await tx
          .select({
            bytes: sql<number>`coalesce(sum(${userFile.sizeBytes}),0)`,
            files: sql<number>`count(*)`,
          })
          .from(userFile)
          .where(eq(userFile.userId, input.userId));
        if (
          Number(usage.bytes) + input.sizeBytes > Math.min(quota.bytes, limits.storageBytes) ||
          Number(usage.files) >= Math.min(quota.files, limits.storageFiles)
        )
          return false;
        await tx.insert(userFile).values({ ...input, status: "uploading", updatedAt: Date.now() });
        return true;
      });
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
