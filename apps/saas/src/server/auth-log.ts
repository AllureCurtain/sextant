/** Provider diagnostics can include OAuth state, token bodies and user data. */
export function authLog(level: string, _message: string, ..._details: unknown[]) {
  console.log(JSON.stringify({ component: "auth", level, event: "diagnostic" }));
}
