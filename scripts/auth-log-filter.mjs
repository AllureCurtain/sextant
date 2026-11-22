const events = new Set([
  "request",
  "diagnostic",
  "token_exchange",
  "identity_verification",
  "session_created",
]);
const stages = new Set([
  "request",
  "authorization",
  "callback",
  "state",
  "token_exchange",
  "identity",
  "profile",
  "session",
  "logout",
]);
const codes = new Set([
  "access_denied",
  "state_not_found",
  "state_mismatch",
  "state_security_mismatch",
  "state_expired",
  "invalid_callback_request",
  "no_code",
  "oauth_provider_not_found",
  "provider_not_found",
  "invalid_code",
  "issuer_missing",
  "issuer_mismatch",
  "nonce_binding_missing",
  "invalid_identity_token",
  "identity_verification_unavailable",
  "unable_to_get_user_info",
  "no_callback_url",
  "unable_to_link_account",
  "email_does_not_match",
  "account_already_linked_to_different_user",
  "email_not_found",
  "email_not_verified",
  "internal_server_error",
  "http_error",
  "unexpected_error",
  "auth_failed",
]);

export function authLogRecords(envelope, reference) {
  return (Array.isArray(envelope?.logs) ? envelope.logs : []).flatMap((log) =>
    (Array.isArray(log?.message) ? log.message : []).flatMap((message) => {
      if (typeof message !== "string") return [];
      let entry;
      try {
        entry = JSON.parse(message);
      } catch {
        return [];
      }
      if (
        entry?.component !== "auth" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          entry.requestId ?? "",
        ) ||
        (reference && entry.requestId !== reference) ||
        !events.has(entry.event) ||
        !stages.has(entry.stage) ||
        !["google", "github", "email", "unknown"].includes(entry.provider) ||
        !["production", "staging", "development", "test"].includes(entry.environment) ||
        !/^(?:[0-9a-f]{40}|development)$/i.test(entry.revision ?? "") ||
        !["started", "success", "failure", "info"].includes(entry.outcome)
      )
        return [];
      return [
        {
          component: "auth",
          event: entry.event,
          requestId: entry.requestId,
          environment: entry.environment,
          revision: entry.revision,
          provider: entry.provider,
          providerConfigured:
            typeof entry.providerConfigured === "boolean" ? entry.providerConfigured : undefined,
          stage: entry.stage,
          outcome: entry.outcome,
          code: codes.has(entry.code) ? entry.code : undefined,
          status:
            Number.isInteger(entry.status) && entry.status >= 100 && entry.status <= 599
              ? entry.status
              : undefined,
          durationMs:
            Number.isFinite(entry.durationMs) && entry.durationMs >= 0
              ? entry.durationMs
              : undefined,
        },
      ];
    }),
  );
}

/** Wrangler prints a stream of pretty-printed JSON objects, not JSON lines. */
export function jsonEvents(consume) {
  let pending = "";
  let depth = 0;
  let quoted = false;
  let escaped = false;
  return (chunk) => {
    for (const char of chunk) {
      if (depth === 0 && char !== "{") continue;
      pending += char;
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') quoted = false;
      } else if (char === '"') quoted = true;
      else if (char === "{") depth++;
      else if (char === "}") depth--;
      if (pending.length > 8 * 1024 * 1024) {
        pending = "";
        depth = 0;
        quoted = false;
        escaped = false;
      } else if (depth === 0) {
        try {
          consume(JSON.parse(pending));
        } catch {
          // Ignore non-event Wrangler output; never print a raw envelope.
        }
        pending = "";
      }
    }
  };
}
