import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";
import { renderEmailButton, renderEmailFallbackLink, renderEmailLayout } from "./layout";

/** Email-verification message sent when `REQUIRE_EMAIL_VERIFICATION=true` or requested manually. */
export function verificationEmail(input: { verifyUrl: string; name?: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const subject = "Verify your email address";
  const text = `${greeting}\n\nConfirm your email address using this link: ${input.verifyUrl}\n\nIf you did not create an account, you can ignore this email.\n\n— The ${siteConfig.brand.name} team`;
  const html = renderEmailLayout({
    category: "Verification",
    heading: "Verify your email address",
    bodyHtml: [
      `<p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>`,
      `<p style="margin:0 0 8px;">Confirm your email address to activate your account and continue where you left off.</p>`,
      renderEmailButton(input.verifyUrl, "Verify email address"),
      renderEmailFallbackLink(input.verifyUrl, "Confirm your email address using this link:"),
    ].join(""),
    footnoteHtml: "If you did not create an account, you can ignore this email.",
  });
  return { subject, html, text };
}
