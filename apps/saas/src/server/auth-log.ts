import { logAuthEvent, type AuthDiagnosticContext, type AuthFailureCode } from "./auth-diagnostics";

/** Provider diagnostics can include OAuth state, token bodies and user data. */
export function authLog(level: string, _message: string, ..._details: unknown[]) {
  const safeLevel = ["error", "warn", "info", "debug"].includes(level) ? level : "info";
  console.log(JSON.stringify({ component: "auth", level: safeLevel, event: "diagnostic" }));
}

const knownMessages: Record<string, AuthFailureCode> = {
  "Failed to validate authorization code": "invalid_code",
  "Failed to parse state": "state_mismatch",
  "State not found": "state_not_found",
  "Unable to get user info": "unable_to_get_user_info",
  "No callback URL found": "no_callback_url",
};

export function authLogger(context?: AuthDiagnosticContext) {
  if (!context) return authLog;
  return (level: string, message: string, ..._details: unknown[]) => {
    logAuthEvent(context, {
      event: "diagnostic",
      outcome: level === "error" || level === "warn" ? "failure" : "info",
      code: Object.hasOwn(knownMessages, message) ? knownMessages[message] : undefined,
    });
  };
}
