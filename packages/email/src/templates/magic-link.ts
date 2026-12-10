import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";
import { renderEmailButton, renderEmailFallbackLink, renderEmailLayout } from "./layout";

/** Magic-link sign-in email — the link both verifies and signs the user in. */
export function magicLinkEmail(input: {
  url: string;
  name?: string;
  /** Minutes until the link expires. Shown in the expiry note. */
  expiresInMinutes?: number;
}): { subject: string; html: string; text: string } {
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const expires = input.expiresInMinutes ?? 15;
  const subject = "Your sign-in link";
  const text = `${greeting}\n\nClick the link below to sign in to your account. This link expires in ${expires} minutes.\n\n${input.url}\n\nIf you did not request this link, you can ignore this email.\n\n— The ${siteConfig.brand.name} team`;
  const html = renderEmailLayout({
    category: "Sign in",
    heading: "Sign in to your account",
    bodyHtml: [
      `<p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>`,
      `<p style="margin:0 0 8px;">Use the button below to sign in directly without a password. This single-use link expires in <strong style="color:#09090b;">${escapeHtml(expires)} minutes</strong>.</p>`,
      renderEmailButton(input.url, "Sign in"),
      renderEmailFallbackLink(input.url, "Or paste this link into your browser:"),
    ].join(""),
    footnoteHtml: "If you did not request this link, you can ignore this email.",
  });
  return { subject, html, text };
}
