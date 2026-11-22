import { describe, expect, it, vi } from "vitest";
import { checkStagingEmail, stagingEmailProfile } from "./staging-email.mjs";

const testEnv = {
  STAGING_RESEND_API_KEY: "re_test_only",
  STAGING_EMAIL_FROM: "Sextant <onboarding@resend.dev>",
  STAGING_EMAIL_TEST_RECIPIENT: "dedicated@example.com",
};

describe("staging email preflight", () => {
  it("allows the official test sender without requiring a custom domain or making a request", async () => {
    const request = vi.fn();
    const result = await checkStagingEmail(testEnv, request);
    expect(result.testSender).toBe(true);
    expect(result.simulatedRecipient).toBe(false);
    expect(result.message).toContain("API key validity and recipient ownership are unverified");
    expect(request).not.toHaveBeenCalled();
    expect(result.message).not.toContain(testEnv.STAGING_EMAIL_TEST_RECIPIENT);
    expect(result.message).not.toContain(testEnv.STAGING_RESEND_API_KEY);
  });

  it("identifies official simulated recipients, including supported labels", () => {
    for (const recipient of [
      "delivered@resend.dev",
      "bounced+reset@resend.dev",
      "complained+signup@resend.dev",
      "suppressed@resend.dev",
    ]) {
      expect(
        stagingEmailProfile({ ...testEnv, STAGING_EMAIL_TEST_RECIPIENT: recipient })
          .simulatedRecipient,
      ).toBe(true);
    }
    expect(
      stagingEmailProfile({
        ...testEnv,
        STAGING_EMAIL_TEST_RECIPIENT: "delivered@resend.dev.example.com",
      }).simulatedRecipient,
    ).toBe(false);
  });

  it("rejects incomplete, malformed and unsupported test-sender configurations", () => {
    for (const override of [
      { STAGING_RESEND_API_KEY: "" },
      { STAGING_EMAIL_TEST_RECIPIENT: "first@example.com,second@example.com" },
      { STAGING_EMAIL_FROM: "broken <onboarding@resend.dev" },
      { STAGING_EMAIL_FROM: "other@resend.dev" },
    ]) {
      expect(() => stagingEmailProfile({ ...testEnv, ...override })).toThrow();
    }
  });

  it("requires a verified custom sender domain and never sends an email", async () => {
    const request = vi
      .fn()
      .mockResolvedValue(Response.json({ data: [{ name: "example.com", status: "verified" }] }));
    const result = await checkStagingEmail(
      { ...testEnv, STAGING_EMAIL_FROM: "Sextant <auth@example.com>" },
      request,
    );
    expect(result.testSender).toBe(false);
    expect(request).toHaveBeenCalledExactlyOnceWith("https://api.resend.com/domains", {
      headers: { Authorization: "Bearer re_test_only" },
    });
  });

  it("rejects unverified, unrelated and failed domain lookups without provider payloads", async () => {
    const env = { ...testEnv, STAGING_EMAIL_FROM: "auth@example.com" };
    for (const data of [
      [{ name: "example.com", status: "pending" }],
      [{ name: "other.example.com", status: "verified" }],
      [],
    ]) {
      await expect(
        checkStagingEmail(env, vi.fn().mockResolvedValue(Response.json({ data }))),
      ).rejects.toThrow("The staging sender domain must be verified in Resend");
    }
    await expect(
      checkStagingEmail(
        env,
        vi.fn().mockResolvedValue(new Response("private provider payload", { status: 403 })),
      ),
    ).rejects.toThrow("Resend domain preflight failed; values omitted");
  });
});
