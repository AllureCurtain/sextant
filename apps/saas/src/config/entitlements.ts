import { capabilities } from "@sextant/site-config";
import { commerce } from "./commerce";
/** Shared plan limits are derived from the validated business catalog. */
export const PLAN_ENTITLEMENTS: Record<string, PlanLimits> = Object.fromEntries(
  Object.entries(commerce.plans).map(([id, { apiKeys, storageBytes, storageFiles }]) => [
    id,
    { apiKeys, storageBytes, storageFiles },
  ]),
);
export const SIGNUP_CREDITS = capabilities.credits ? commerce.signupCredits : 0;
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
