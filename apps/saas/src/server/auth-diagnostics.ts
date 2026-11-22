export type AuthProvider = "google" | "github" | "email" | "unknown";
export type AuthStage =
  | "request"
  | "authorization"
  | "callback"
  | "state"
  | "token_exchange"
  | "identity"
  | "profile"
  | "session"
  | "logout";

export interface AuthDiagnosticContext {
  requestId: string;
  environment: string;
  revision: string;
  provider: AuthProvider;
  providerConfigured?: boolean;
  stage: AuthStage;
}

const failureStages = {
  access_denied: "authorization",
  state_not_found: "state",
  state_mismatch: "state",
  state_security_mismatch: "state",
  state_expired: "state",
  invalid_callback_request: "callback",
  no_code: "callback",
  oauth_provider_not_found: "authorization",
  provider_not_found: "authorization",
  invalid_code: "token_exchange",
  issuer_missing: "identity",
  issuer_mismatch: "identity",
  nonce_binding_missing: "identity",
  invalid_identity_token: "identity",
  identity_verification_unavailable: "identity",
  unable_to_get_user_info: "profile",
  no_callback_url: "callback",
  unable_to_link_account: "session",
  email_does_not_match: "session",
  account_already_linked_to_different_user: "session",
  email_not_found: "profile",
  email_not_verified: "profile",
  internal_server_error: "request",
  http_error: "request",
  unexpected_error: "request",
  auth_failed: "request",
} satisfies Record<string, AuthStage>;
export type AuthFailureCode = keyof typeof failureStages;

export function safeAuthFailure(value: unknown): AuthFailureCode {
  if (typeof value !== "string") return "auth_failed";
  const code = value.toLowerCase();
  return Object.hasOwn(failureStages, code) ? (code as AuthFailureCode) : "auth_failed";
}

export function logAuthEvent(
  context: AuthDiagnosticContext,
  entry: {
    event:
      "request" | "diagnostic" | "token_exchange" | "identity_verification" | "session_created";
    stage?: AuthStage;
    outcome: "started" | "success" | "failure" | "info";
    code?: AuthFailureCode;
    status?: number;
    durationMs?: number;
  },
) {
  // Select fields explicitly: provider objects and error payloads never enter logs.
  console.log(
    JSON.stringify({
      component: "auth",
      event: entry.event,
      requestId: context.requestId,
      environment: context.environment,
      revision: context.revision,
      provider: context.provider,
      providerConfigured: context.providerConfigured,
      stage: entry.stage ?? context.stage,
      outcome: entry.outcome,
      code: entry.code,
      status: entry.status,
      durationMs: entry.durationMs,
    }),
  );
}

async function diagnosticContext(
  request: Request,
  metadata: { requestId: string; environment: string; revision: string },
  providers: { google: boolean; github: boolean },
): Promise<AuthDiagnosticContext> {
  const path = new URL(request.url).pathname;
  let provider: AuthProvider = "unknown";
  let stage: AuthStage = "request";
  if (path === "/api/auth/sign-in/social") {
    const body = await request
      .clone()
      .json()
      .catch(() => null);
    const value =
      body && typeof body === "object" && "provider" in body ? body.provider : undefined;
    if (value === "google" || value === "github") provider = value;
    stage = "authorization";
  } else if (path === "/api/auth/callback/google" || path === "/api/auth/callback/github") {
    provider = path.endsWith("/google") ? "google" : "github";
    stage = "callback";
  } else if (path === "/api/auth/sign-out") {
    stage = "logout";
  } else if (path === "/api/auth/sign-in/email" || path === "/api/auth/sign-up/email") {
    provider = "email";
    stage = "authorization";
  }
  return {
    ...metadata,
    provider,
    stage,
    providerConfigured:
      provider === "google" || provider === "github" ? providers[provider] : undefined,
  };
}

export async function handleAuthRequest(
  request: Request,
  metadata: { requestId: string; environment: string; revision: string },
  providers: { google: boolean; github: boolean },
  handler: (context: AuthDiagnosticContext) => Promise<Response>,
) {
  const context = await diagnosticContext(request, metadata, providers);
  const started = Date.now();
  logAuthEvent(context, { event: "request", outcome: "started" });
  try {
    let response = await handler(context);
    let failure: AuthFailureCode | undefined;
    const location = response.headers.get("Location");
    if (location) {
      const destination = new URL(location, request.url);
      if (destination.searchParams.has("error")) {
        failure = safeAuthFailure(destination.searchParams.get("error"));
        if (
          destination.origin === new URL(request.url).origin &&
          destination.pathname === "/login"
        ) {
          // Do not forward provider descriptions, state or other query values.
          destination.search = "";
          destination.searchParams.set("error", failure);
          destination.searchParams.set("reference", context.requestId);
          if (context.provider === "google" || context.provider === "github")
            destination.searchParams.set("provider", context.provider);
          const headers = new Headers(response.headers);
          headers.set("Location", destination.toString());
          response = new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        }
      }
    }
    if (!failure && response.status >= 400) {
      const body = await response
        .clone()
        .json()
        .catch(() => null);
      const code = body && typeof body === "object" && "code" in body ? body.code : undefined;
      failure = code ? safeAuthFailure(code) : "http_error";
    }
    logAuthEvent(context, {
      event: "request",
      stage: failure ? failureStages[failure] : context.stage,
      outcome: failure ? "failure" : "success",
      code: failure,
      status: response.status,
      durationMs: Date.now() - started,
    });
    return response;
  } catch {
    logAuthEvent(context, {
      event: "request",
      stage: "request",
      outcome: "failure",
      code: "unexpected_error",
      status: 500,
      durationMs: Date.now() - started,
    });
    // Avoid Hono/Workers logging an exception containing provider credentials.
    return Response.json(
      { code: "AUTH_UNAVAILABLE", message: "Sign-in is temporarily unavailable" },
      { status: 500 },
    );
  }
}
