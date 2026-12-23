import { and, desc, eq, sql } from "drizzle-orm";
import * as s from "../../../db/schema";
import { getDb } from "./client";
import type { AppStore } from "../contracts";
import type { AdminUserRow } from "../../api";
import { requireD1 } from "./binding";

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
      const banned = sql`coalesce(${s.user.banned}, false) AND (${s.user.banExpires} IS NULL OR ${s.user.banExpires} > ${Date.now()})`;
      const filters = [
        sql`(instr(lower(${s.user.email}), ${needle}) > 0 OR instr(lower(${s.user.name}), ${needle}) > 0)`,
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
      const binding = requireD1(),
        now = Date.now();
      // D1 batches serialize the authorization check, session revocation and update.
      // A different active administrator must still exist at mutation time.
      const guard = `id=? AND id<>? AND deletion_started_at IS NULL AND EXISTS (
        SELECT 1 FROM "user" actor JOIN session auth ON auth.user_id=actor.id
        WHERE actor.id=? AND auth.id=? AND auth.expires_at>?
          AND actor.deletion_started_at IS NULL
          AND (','||coalesce(actor.role,'')||',') LIKE '%,admin,%'
          AND (','||actor.role||',') NOT LIKE '%,support,%'
          AND (','||actor.role||',') NOT LIKE '%,billing_ops,%'
          AND (','||actor.role||',') NOT LIKE '%,readonly_admin,%'
          AND (coalesce(actor.banned,0)=0 OR actor.ban_expires<=?)
      )`;
      const args = [targetId, actorId, actorId, sessionId, now, now];
      let update = "updated_at=?";
      const values: (string | number | null)[] = [now];
      if (action.action === "set-role") {
        update += ",role=?";
        values.push(action.role);
      }
      if (action.action === "ban") {
        update += ",banned=1,ban_reason=?,ban_expires=?";
        values.push(
          action.reason,
          action.expiresInDays === null ? null : now + action.expiresInDays * 86400000,
        );
      }
      if (action.action === "unban") update += ",banned=0,ban_reason=NULL,ban_expires=NULL";
      const results = await binding.batch([
        binding
          .prepare(`DELETE FROM session WHERE user_id IN (SELECT id FROM "user" WHERE ${guard})`)
          .bind(...args),
        binding
          .prepare(`UPDATE "user" SET ${update} WHERE ${guard} RETURNING id`)
          .bind(...values, ...args),
        ...((action.action === "set-role" && action.role !== "admin") || action.action === "ban"
          ? [
              binding
                .prepare(
                  "UPDATE admin_api_key SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL AND changes()=1",
                )
                .bind(now, targetId),
            ]
          : []),
      ]);
      return results[1].results.length === 1;
    },
  };
}
