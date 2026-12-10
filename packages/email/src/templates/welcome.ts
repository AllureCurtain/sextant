import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";
import { renderEmailButton, renderEmailFallbackLink, renderEmailLayout } from "./layout";

/** Welcome email sent after sign-up. */
export function welcomeEmail(input: { name?: string; siteUrl: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const subject = `Welcome to ${siteConfig.brand.name}`;
  const text = `${greeting}\n\nThanks for signing up. You can log in here: ${input.siteUrl}\n\n— The ${siteConfig.brand.name} team`;
  const html = renderEmailLayout({
    category: "Welcome",
    heading: `Welcome to ${siteConfig.brand.name}`,
    bodyHtml: [
      `<p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>`,
      `<p style="margin:0 0 8px;">Thanks for signing up. Your workspace is ready whenever you want to explore your dashboard, API keys, or tools.</p>`,
      renderEmailButton(input.siteUrl, "Open your workspace"),
      renderEmailFallbackLink(input.siteUrl, "You can log in here:"),
    ].join(""),
  });
  return { subject, html, text };
}
