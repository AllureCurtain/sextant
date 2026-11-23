export const SIGNUP_CREDITS = 10;

export function validateCreditUnits(amount: number) {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw new Error("Credits must be positive integers");
}
