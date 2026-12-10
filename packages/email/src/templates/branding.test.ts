import { expect, test, vi } from "vitest";
import { welcomeEmail } from "./welcome";
import { passwordResetEmail } from "./password-reset";
import { verificationEmail } from "./verification";
import { receiptEmail } from "./receipt";
import { invoiceEmail } from "./invoice";
import { teamInviteEmail } from "./team-invite";
import { otpEmail } from "./otp";
import { magicLinkEmail } from "./magic-link";

vi.mock("@sextant/site-config", () => ({
  siteConfig: { brand: { name: 'Northstar <Co> & "Partners"' } },
}));

test("every transactional template escapes the configured brand while retaining readable text", () => {
  const url = "https://example.test";
  const messages = [
    welcomeEmail({ siteUrl: url }),
    passwordResetEmail({ resetUrl: url }),
    verificationEmail({ verifyUrl: url }),
    receiptEmail({ siteUrl: url, amountCents: 100, currency: "usd", planName: "Free" }),
    invoiceEmail({ siteUrl: url, currency: "usd", items: [] }),
    teamInviteEmail({ inviteUrl: url, inviterName: "Ada", orgName: "Team" }),
    otpEmail({ code: "123456" }),
    magicLinkEmail({ url }),
  ];
  for (const mail of messages) {
    expect(mail.text).toContain('The Northstar <Co> & "Partners" team');
    expect(mail.html).toContain("The Northstar &lt;Co&gt; &amp; &quot;Partners&quot; team");
    expect(mail.html).not.toContain("<Co>");
    expect(mail.text).not.toContain("Sextant");
  }
  expect(messages[0].subject).toBe('Welcome to Northstar <Co> & "Partners"');
});
