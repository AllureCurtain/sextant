import type { BetterAuthPlugin } from "better-auth";
import { createAuthorizationURL, validateAuthorizationCode } from "better-auth/oauth2";
import { google } from "better-auth/social-providers";
import type { Env } from "./env";

/**
 * Redirect the Google adapter to an isolated OIDC provider only in local tests.
 * Better Auth still validates state, PKCE and signed identity tokens, and uses
 * Google's normal profile mapping. No test HTTP endpoint is added to the app.
 */
export function googleTestPlugins(env: Env): BetterAuthPlugin[] {
  if (!env.GOOGLE_OAUTH_TEST_BASE_URL) return [];
  const base = new URL(env.GOOGLE_OAUTH_TEST_BASE_URL);
  const site = new URL(env.PUBLIC_SITE_URL);
  const loopback = (url: URL) =>
    url.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(url.hostname) &&
    !url.username &&
    !url.password;
  if (
    env.APP_ENV !== "test" ||
    !loopback(base) ||
    !loopback(site) ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  ) {
    throw new Error("Controlled Google provider requires a loopback test environment");
  }
  const options = { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET };
  const provider = google(options);
  provider.createAuthorizationURL = (params) =>
    createAuthorizationURL({
      ...params,
      id: "google",
      options,
      scopes: ["openid", "email", "profile"],
      authorizationEndpoint: `${base.origin}/authorize`,
    });
  provider.validateAuthorizationCode = (params) =>
    validateAuthorizationCode({ ...params, options, tokenEndpoint: `${base.origin}/token` });
  provider.idToken = {
    ...provider.idToken,
    issuer: [base.origin],
    jwks: async (header) => {
      const response = await fetch(`${base.origin}/jwks`);
      if (!response.ok) throw new Error("Controlled provider keys unavailable");
      const { keys } = (await response.json()) as { keys: (JsonWebKey & { kid: string })[] };
      const key = keys.find((item) => item.kid === header.kid);
      if (!key) throw new Error("Controlled provider signing key unavailable");
      return crypto.subtle.importKey(
        "jwk",
        key,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"],
      );
    },
  };
  return [
    {
      id: "controlled-google-provider",
      init: () => ({ context: { socialProviders: [provider] } }),
    },
  ];
}
