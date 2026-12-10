import { expect, test } from "vitest";
import { welcomeEmail } from "./welcome";
import { passwordResetEmail } from "./password-reset";
import { verificationEmail } from "./verification";
import { receiptEmail } from "./receipt";
import { invoiceEmail } from "./invoice";
import { teamInviteEmail } from "./team-invite";
import { otpEmail } from "./otp";
import { magicLinkEmail } from "./magic-link";

const name = '<img src=x onerror="alert(1)"> & Ada';
const url = 'https://example.test/verify?token=fixture&next="data"';
const inputs = [
  welcomeEmail({ name, siteUrl: url }),
  passwordResetEmail({ name, resetUrl: url }),
  verificationEmail({ name, verifyUrl: url }),
  receiptEmail({ name, siteUrl: url, amountCents: 1234, currency: "usd", planName: name }),
  invoiceEmail({
    name,
    siteUrl: url,
    currency: "usd",
    items: [{ description: name, quantity: 2, unitPriceCents: 1234 }],
  }),
  teamInviteEmail({ name, inviteUrl: url, inviterName: name, orgName: name }),
  otpEmail({ name, code: "123456" }),
  magicLinkEmail({ name, url }),
];

test.each(inputs)("$subject renders untrusted names as text and preserves plain text", (mail) => {
  expect(mail.html).not.toContain("<img");
  expect(mail.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; Ada");
  expect(mail.text).toContain(name);
  if (mail.text.includes(url)) {
    expect(mail.html).toContain(
      'href="https://example.test/verify?token=fixture&amp;next=&quot;data&quot;"',
    );
    expect(mail.text).toContain(url);
  }
});

test("invoice retains its own table structure and exact minor-unit totals", () => {
  const mail = invoiceEmail({
    items: [{ description: "A & B", quantity: 2, unitPriceCents: 1234 }],
    taxCents: 100,
    currency: "usd",
    siteUrl: "https://example.test",
  });
  expect(mail.html).toContain("<tbody><tr><td");
  expect(mail.html).toContain("A &amp; B");
  expect(mail.html).not.toContain("&amp;amp;");
  expect(mail.text).toContain("Total: USD 25.68");
});
