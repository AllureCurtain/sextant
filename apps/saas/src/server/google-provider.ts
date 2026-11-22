import type { BetterAuthPlugin } from "better-auth";
import { verifyProviderIdToken } from "better-auth/oauth2";
import { logAuthEvent, type AuthDiagnosticContext } from "./auth-diagnostics";

/** Verify Google's code-exchange identity token before its profile is used. */
export function googleVerificationPlugin(diagnostics?: AuthDiagnosticContext): BetterAuthPlugin {
  return {
    id: "verified-google-callback",
    init: (context) => {
      const provider = context.socialProviders.find((item) => item.id === "google");
      if (!provider) return;
      const exchange = provider.validateAuthorizationCode.bind(provider);
      provider.validateAuthorizationCode = async (input) => {
        if (diagnostics)
          logAuthEvent(diagnostics, {
            event: "token_exchange",
            stage: "token_exchange",
            outcome: "started",
          });
        try {
          const tokens = await exchange(input);
          if (diagnostics)
            logAuthEvent(diagnostics, {
              event: "token_exchange",
              stage: "token_exchange",
              outcome: tokens ? "success" : "failure",
              code: tokens ? undefined : "invalid_code",
            });
          return tokens;
        } catch (error) {
          if (diagnostics)
            logAuthEvent(diagnostics, {
              event: "token_exchange",
              stage: "token_exchange",
              outcome: "failure",
              code: "invalid_code",
            });
          throw error;
        }
      };
      const userInfo = provider.getUserInfo.bind(provider);
      provider.getUserInfo = async (tokens) => {
        if (diagnostics)
          logAuthEvent(diagnostics, {
            event: "identity_verification",
            stage: "identity",
            outcome: "started",
          });
        let verified = false;
        try {
          verified = Boolean(
            tokens.idToken &&
            (await verifyProviderIdToken(provider, tokens.idToken, tokens.expectedIdTokenNonce)),
          );
        } catch {
          if (diagnostics)
            logAuthEvent(diagnostics, {
              event: "identity_verification",
              stage: "identity",
              outcome: "failure",
              code: "identity_verification_unavailable",
            });
          return null;
        }
        if (!verified) {
          if (diagnostics)
            logAuthEvent(diagnostics, {
              event: "identity_verification",
              stage: "identity",
              outcome: "failure",
              code: "invalid_identity_token",
            });
          return null;
        }
        if (diagnostics)
          logAuthEvent(diagnostics, {
            event: "identity_verification",
            stage: "identity",
            outcome: "success",
          });
        return userInfo(tokens);
      };
    },
  };
}
