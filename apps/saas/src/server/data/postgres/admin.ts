import { adminProfile } from "../../../lib/admin-contract";
import { and, desc, eq, sql } from "drizzle-orm";
import * as s from "../../../db/postgres-schema";
import { getDb } from "./client";
import type { AppStore } from "../contracts";
import type { AdminUserRow } from "../../api";

export function adminStore(): AppStore["admin"] {
  const db = getDb();
  const columns = {
    id: s.user.id,
    name: s.user.name,
    email: s.user.email,
    role: s.user.role,
    banned: s.user.banned,
    banReason: s.user.banReason,
    banExpires: s.user.banExpires,
    emailVerified: s.user.emailVerified,
    deletionStartedAt: s.user.deletionStartedAt,
    plan: s.entitlement.plan,
    credits: s.entitlement.credits,
    createdAt: s.user.createdAt,
  };
  const select = () =>
    db.select(columns).from(s.user).leftJoin(s.entitlement, eq(s.user.id, s.entitlement.userId));
  const present = (row: Awaited<ReturnType<typeof select>>[number]): AdminUserRow => ({
    ...row,
    credits: row.credits ?? 0,
    banned: Boolean(row.banned && (!row.banExpires || row.banExpires.getTime() > Date.now())),
    createdAt: row.createdAt.getTime(),
    banExpires: row.banExpires?.getTime() ?? null,
  });
  return {
    async list(input) {
      const needle = input.q.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
      const role = sql`(',' || coalesce(${s.user.role}, '') || ',') LIKE '%,admin,%'`;
      const banned = sql`coalesce(${s.user.banned}, false) AND (${s.user.banExpires} IS NULL OR ${s.user.banExpires} > ${new Date().toISOString()})`;
      const filters = [
        sql`(strpos(translate(${s.user.email}, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), ${needle}) > 0 OR strpos(translate(${s.user.name}, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), ${needle}) > 0)`,
      ];
      if (input.role !== "all") filters.push(input.role === "admin" ? role : sql`NOT (${role})`);
      if (input.status !== "all")
        filters.push(input.status === "banned" ? banned : sql`NOT (${banned})`);
      const rows = await select()
        .where(and(...filters))
        .orderBy(desc(s.user.createdAt), desc(s.user.id))
        .limit(input.limit + 1)
        .offset(input.offset);
      return {
        users: rows.slice(0, input.limit).map(present),
        hasMore: rows.length > input.limit && input.offset + input.limit <= 10000,
      };
    },
    async detail(id) {
      const [row] = await select().where(eq(s.user.id, id)).limit(1);
      return row ? present(row) : undefined;
    },
    async act(actorId, sessionId, targetId, action) {
      if (actorId === targetId) return false;
      return db.transaction(async (tx) => {
        // Serialize role/status changes, including simultaneous reciprocal demotions.
        await tx.execute(sql`LOCK TABLE "user" IN SHARE ROW EXCLUSIVE MODE`);
        const [actor] = await tx.select().from(s.user).where(eq(s.user.id, actorId));
        const [auth] = await tx
          .select({ id: s.session.id })
          .from(s.session)
          .where(
            and(
              eq(s.session.id, sessionId),
              eq(s.session.userId, actorId),
              sql`${s.session.expiresAt}>now()`,
            ),
          );
        const [target] = await tx.select().from(s.user).where(eq(s.user.id, targetId));
        if (
          !auth ||
          !actor ||
          actor.deletionStartedAt !== null ||
          adminProfile(actor.role) !== "admin" ||
          (actor.banned && (!actor.banExpires || actor.banExpires.getTime() > Date.now())) ||
          !target ||
          target.deletionStartedAt !== null
        )
          return false;
        const changes: Partial<typeof s.user.$inferInsert> = { updatedAt: new Date() };
        if (action.action === "set-role") changes.role = action.role;
        if (action.action === "ban")
          Object.assign(changes, {
            banned: true,
            banReason: action.reason,
            banExpires:
              action.expiresInDays === null
                ? null
                : new Date(Date.now() + action.expiresInDays * 86400000),
          });
        if (action.action === "unban")
          Object.assign(changes, { banned: false, banReason: null, banExpires: null });
        if ((action.action === "set-role" && action.role !== "admin") || action.action === "ban")
          await tx.execute(
            sql`UPDATE admin_api_key SET revoked_at=${Date.now()} WHERE user_id=${targetId} AND revoked_at IS NULL`,
          );
        await tx.delete(s.session).where(eq(s.session.userId, targetId));
        await tx.update(s.user).set(changes).where(eq(s.user.id, targetId));
        return true;
      });
    },
  };
}
