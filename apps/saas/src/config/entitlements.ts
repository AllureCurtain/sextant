/** Shared public plan policy. Storage uses bytes; credits are integer units. */
export const PLAN_ENTITLEMENTS = {
  free: { apiKeys: 2, storageBytes: 100 * 1024 * 1024, storageFiles: 100 },
  pro: { apiKeys: 10, storageBytes: 10 * 1024 * 1024 * 1024, storageFiles: 1000 },
} as const;
export const SIGNUP_CREDITS = 10;
export type PlanLimits = { apiKeys: number; storageBytes: number; storageFiles: number };
export type PlanAccount = { plan: string | null; status: string };

export function planLimits(account?: PlanAccount | null): PlanLimits {
  if (
    account &&
    ["active", "trialing"].includes(account.status) &&
    Object.hasOwn(PLAN_ENTITLEMENTS, account.plan ?? "")
  )
    return PLAN_ENTITLEMENTS[account.plan as keyof typeof PLAN_ENTITLEMENTS];
  return PLAN_ENTITLEMENTS.free;
}
