import type { Env } from "./env";

/** Undefined/empty keeps the template default; malformed explicit flags fail closed. */
function enabled(value: string | undefined) {
  return value === undefined || value === "" || value === "true";
}
export function authMethods(
  env: Pick<
    Env,
    | "AUTH_CREDENTIALS_ENABLED"
    | "AUTH_GOOGLE_ENABLED"
    | "AUTH_GITHUB_ENABLED"
    | "GOOGLE_CLIENT_ID"
    | "GOOGLE_CLIENT_SECRET"
    | "GITHUB_CLIENT_ID"
    | "GITHUB_CLIENT_SECRET"
  >,
) {
  return {
    credentialLogin: enabled(env.AUTH_CREDENTIALS_ENABLED),
    googleOAuth:
      enabled(env.AUTH_GOOGLE_ENABLED) && Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    githubOAuth:
      enabled(env.AUTH_GITHUB_ENABLED) && Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
  };
}
export function disabledAuthMethod(
  path: string,
  body: unknown,
  methods: ReturnType<typeof authMethods>,
) {
  if (
    ["/sign-in/email", "/sign-up/email", "/sign-in/magic-link", "/magic-link/verify"].includes(
      path,
    ) &&
    !methods.credentialLogin
  )
    return true;
  const provider = path.startsWith("/callback/")
    ? path.slice("/callback/".length)
    : ["/sign-in/social", "/link-social"].includes(path) &&
        body &&
        typeof body === "object" &&
        "provider" in body
      ? body.provider
      : null;
  return (
    (provider === "google" && !methods.googleOAuth) ||
    (provider === "github" && !methods.githubOAuth)
  );
}
