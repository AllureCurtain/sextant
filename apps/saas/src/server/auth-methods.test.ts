import { expect, test } from "vitest";
import { authMethods, disabledAuthMethod } from "./auth-methods";
const env = {
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
  GITHUB_CLIENT_ID: "id",
  GITHUB_CLIENT_SECRET: "secret",
};
test("auth defaults preserve credentials and require actual social configuration", () => {
  expect(authMethods(env)).toEqual({ credentialLogin: true, googleOAuth: true, githubOAuth: true });
  expect(authMethods({ ...env, GOOGLE_CLIENT_ID: "" }).googleOAuth).toBe(false);
  for (const flag of ["false", "FALSE", "invalid"])
    expect(
      authMethods({
        ...env,
        AUTH_CREDENTIALS_ENABLED: flag,
        AUTH_GOOGLE_ENABLED: flag,
        AUTH_GITHUB_ENABLED: flag,
      }),
    ).toEqual({ credentialLogin: false, googleOAuth: false, githubOAuth: false });
});
test("disabled methods cover direct normalized starts, magic links, linking and callbacks without blocking sessions", () => {
  const methods = { credentialLogin: false, googleOAuth: false, githubOAuth: false };
  for (const path of [
    "/sign-in/email",
    "/sign-up/email",
    "/sign-in/magic-link",
    "/magic-link/verify",
    "/callback/google",
    "/callback/github",
  ])
    expect(disabledAuthMethod(path, {}, methods)).toBe(true);
  for (const provider of ["google", "github"])
    for (const path of ["/sign-in/social", "/link-social"])
      expect(disabledAuthMethod(path, { provider }, methods)).toBe(true);
  for (const path of [
    "/get-session",
    "/sign-out",
    "/update-user",
    "/change-password",
    "/reset-password",
  ])
    expect(disabledAuthMethod(path, {}, methods)).toBe(false);
});
