const mailboxPattern = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const simulatedRecipientPattern =
  /^(?:(?:delivered|bounced|complained)(?:\+[^@\s]+)?|suppressed)@resend\.dev$/i;

export function stagingEmailProfile(env) {
  const from = env.STAGING_EMAIL_FROM?.trim();
  const address = from?.includes("<") ? from.match(/^[^<>]*<([^<>]+)>$/)?.[1] : from;
  const recipient = env.STAGING_EMAIL_TEST_RECIPIENT;
  if (
    !env.STAGING_RESEND_API_KEY?.trim() ||
    !mailboxPattern.test(address ?? "") ||
    !mailboxPattern.test(recipient ?? "")
  ) {
    throw new Error(
      "Set STAGING_RESEND_API_KEY, STAGING_EMAIL_FROM and STAGING_EMAIL_TEST_RECIPIENT in the ignored primary .env",
    );
  }
  const domain = address.split("@")[1].toLowerCase();
  const testSender = address.toLowerCase() === "onboarding@resend.dev";
  if (domain === "resend.dev" && !testSender) {
    throw new Error("The default Resend test sender must be onboarding@resend.dev");
  }
  return {
    domain,
    testSender,
    simulatedRecipient: simulatedRecipientPattern.test(recipient),
  };
}

export async function checkStagingEmail(env, request = fetch) {
  const profile = stagingEmailProfile(env);
  if (profile.testSender) {
    return {
      ...profile,
      message:
        "Resend test sender configured; no message sent. API key validity and recipient ownership are unverified. For inbox acceptance, use the address associated with the dedicated test Resend account.",
    };
  }
  const response = await request("https://api.resend.com/domains", {
    headers: { Authorization: `Bearer ${env.STAGING_RESEND_API_KEY}` },
  });
  if (!response.ok) throw new Error("Resend domain preflight failed; values omitted");
  const result = await response.json();
  if (
    !result.data?.some(
      (domain) => domain.name.toLowerCase() === profile.domain && domain.status === "verified",
    )
  ) {
    throw new Error("The staging sender domain must be verified in Resend");
  }
  return {
    ...profile,
    message: "Staging sender domain verified; designated recipient configured (values omitted).",
  };
}
