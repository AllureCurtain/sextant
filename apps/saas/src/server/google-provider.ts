import type { BetterAuthPlugin } from "better-auth";
import { verifyProviderIdToken } from "better-auth/oauth2";

/** Verify Google's code-exchange identity token before its profile is used. */
export function googleVerificationPlugin(): BetterAuthPlugin {
  return {
    id: "verified-google-callback",
    init: (context) => {
      const provider = context.socialProviders.find((item) => item.id === "google");
      if (!provider) return;
      const userInfo = provider.getUserInfo.bind(provider);
      provider.getUserInfo = async (tokens) => {
        if (
          !tokens.idToken ||
          !(await verifyProviderIdToken(provider, tokens.idToken, tokens.expectedIdTokenNonce))
        ) {
          return null;
        }
        return userInfo(tokens);
      };
    },
  };
}
