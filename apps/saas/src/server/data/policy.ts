export { SIGNUP_CREDITS } from "../../config/entitlements";

export function validateCreditUnits(amount: number) {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw new Error("Credits must be positive integers");
}
