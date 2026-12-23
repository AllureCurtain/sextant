import { getStore } from "./data";
import type { CreditGrantOptions } from "./data/contracts";
export { SIGNUP_CREDITS } from "./data/policy";
export const getOrCreateEntitlement = (userId: string) => getStore().credits.ensure(userId);
export const consumeCredits = (
  userId: string,
  amount: number,
  action = "paywalled-action",
  requestKey: string = crypto.randomUUID(),
) => getStore().credits.consume(userId, amount, action, requestKey);
export const grantCredits = (
  userId: string,
  amount: number,
  sourceKey: string,
  kind = "compensation",
  options?: CreditGrantOptions,
) => getStore().credits.grant(userId, amount, sourceKey, kind, options);
