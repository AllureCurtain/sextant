import { sql } from "drizzle-orm";
import { PLAN_ENTITLEMENTS, type PlanLimits } from "../../config/entitlements";

/** Resolve the entitlement inside the allocation statement, never from cached UI state. */
export function planLimitSql(userId: string, field: keyof PlanLimits) {
  const fallback = PLAN_ENTITLEMENTS.free[field];
  const cases = Object.entries(PLAN_ENTITLEMENTS).map(
    ([plan, limits]) => sql`WHEN ${plan} THEN ${limits[field]}`,
  );
  return sql`coalesce((SELECT CASE WHEN status IN ('active','trialing')
    THEN CASE plan ${sql.join(cases, sql` `)} ELSE ${fallback} END
    ELSE ${fallback} END FROM entitlement WHERE user_id=${userId}),${fallback})`;
}
