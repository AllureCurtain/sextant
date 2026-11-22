import type { BetterAuthPlugin } from "better-auth";
import { expect, test, vi } from "vitest";
import { google } from "better-auth/social-providers";
const { verify } = vi.hoisted(() => ({ verify: vi.fn() }));
vi.mock("better-auth/oauth2", () => ({ verifyProviderIdToken: verify }));
import { googleVerificationPlugin } from "./google-provider";

test("hosted Google mapping is called only after the built-in identity verifier accepts", async () => {
  const provider = google({ clientId: "configured-client", clientSecret: "configured-secret" });
  const info = vi.fn().mockResolvedValue({ user: { email: "verified@example.test" }, data: {} });
  provider.getUserInfo = info;
  const context = { socialProviders: [provider] } as unknown as Parameters<
    NonNullable<BetterAuthPlugin["init"]>
  >[0];
  await googleVerificationPlugin().init!(context);
  verify.mockResolvedValue(false);
  expect(await provider.getUserInfo({ idToken: "invalid" })).toBeNull();
  expect(info).not.toHaveBeenCalled();
  verify.mockResolvedValue(true);
  await provider.getUserInfo({ idToken: "valid" });
  expect(info).toHaveBeenCalledTimes(1);
  expect(provider.idToken.issuer).toContain("https://accounts.google.com");
});

test("identity verifier exceptions produce a safe failure stage without exposing provider payloads", async () => {
  const provider = google({ clientId: "configured-client", clientSecret: "configured-secret" });
  const info = vi.fn();
  provider.getUserInfo = info;
  const context = { socialProviders: [provider] } as unknown as Parameters<
    NonNullable<BetterAuthPlugin["init"]>
  >[0];
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await googleVerificationPlugin({
    requestId: crypto.randomUUID(),
    environment: "test",
    revision: "a".repeat(40),
    provider: "google",
    stage: "callback",
  }).init!(context);
  verify.mockRejectedValueOnce(new Error("private-provider-payload"));
  expect(await provider.getUserInfo({ idToken: "private-token" })).toBeNull();
  expect(info).not.toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).toContain("identity_verification_unavailable");
  expect(JSON.stringify(log.mock.calls)).not.toContain("private-");
  log.mockRestore();
});
