import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";

/** Welcome email sent after sign-up. */
export function welcomeEmail(input: { name?: string; siteUrl: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const subject = `Welcome to ${siteConfig.brand.name}`;
  const text = `${greeting}\n\nThanks for signing up. You can log in here: ${input.siteUrl}\n\n— The ${siteConfig.brand.name} team`;
  const html = `<p>${escapeHtml(greeting)}</p><p>Thanks for signing up. You can <a href="${escapeHtml(input.siteUrl)}">log in here</a>.</p><p>— The ${escapeHtml(siteConfig.brand.name)} team</p>`;
  return { subject, html, text };
}
