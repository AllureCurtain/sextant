import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";

/** Receipt / order-confirmation email after a Stripe checkout completes. */
export function receiptEmail(input: {
  name?: string;
  amountCents: number;
  currency: string;
  planName: string;
  siteUrl: string;
}): { subject: string; html: string; text: string } {
  const amount = (input.amountCents / 100).toFixed(2);
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const subject = `Your receipt — ${input.planName}`;
  const text = `${greeting}\n\nThanks for your purchase of ${input.planName} for ${input.currency.toUpperCase()} ${amount}.\n\nYou can view your account here: ${input.siteUrl}\n\n— The ${siteConfig.brand.name} team`;
  const html = `<p>${escapeHtml(greeting)}</p><p>Thanks for your purchase of <strong>${escapeHtml(input.planName)}</strong> for ${escapeHtml(input.currency.toUpperCase())} ${escapeHtml(amount)}.</p><p>You can <a href="${escapeHtml(input.siteUrl)}">view your account here</a>.</p><p>— The ${escapeHtml(siteConfig.brand.name)} team</p>`;
  return { subject, html, text };
}
