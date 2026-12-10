import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";
import { renderEmailButton, renderEmailFallbackLink, renderEmailLayout } from "./layout";

/** Password-reset email sent by Better Auth's `sendResetPassword`. */
export function passwordResetEmail(input: { resetUrl: string; name?: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const subject = "Reset your password";
  const text = `${greeting}\n\nReset your password using this link (it expires soon): ${input.resetUrl}\n\nIf you did not request a reset, you can ignore this email.\n\n— The ${siteConfig.brand.name} team`;
  const html = renderEmailLayout({
    category: "Security",
    heading: "Reset your password",
    bodyHtml: [
      `<p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>`,
      `<p style="margin:0 0 8px;">Use the button below to choose a new password. This reset link expires soon and signs out other active sessions once completed.</p>`,
      renderEmailButton(input.resetUrl, "Reset password"),
      renderEmailFallbackLink(input.resetUrl, "Reset your password using this link:"),
    ].join(""),
    footnoteHtml: "If you did not request a reset, you can ignore this email.",
  });
  return { subject, html, text };
}
