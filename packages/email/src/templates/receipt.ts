import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";
import { renderEmailButton, renderEmailFallbackLink, renderEmailLayout } from "./layout";

/** Receipt / order-confirmation email after a Stripe checkout completes. */
export function receiptEmail(input: {
  name?: string;
  amountCents: number;
  currency: string;
  planName: string;
  siteUrl: string;
}): { subject: string; html: string; text: string } {
  const amount = (input.amountCents / 100).toFixed(2);
  const currency = input.currency.toUpperCase();
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const subject = `Your receipt — ${input.planName}`;
  const text = `${greeting}\n\nThanks for your purchase of ${input.planName} for ${currency} ${amount}.\n\nYou can view your account here: ${input.siteUrl}\n\n— The ${siteConfig.brand.name} team`;
  const html = renderEmailLayout({
    category: "Receipt",
    heading: "Payment received",
    bodyHtml: [
      `<p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>`,
      `<p style="margin:0 0 16px;">Thanks for your purchase of <strong style="color:#09090b;">${escapeHtml(input.planName)}</strong> for <strong style="color:#09090b;font-variant-numeric:tabular-nums;">${escapeHtml(currency)} ${escapeHtml(amount)}</strong>.</p>`,
      `<div style="padding:14px 16px;border-radius:14px;background-color:#fafaf9;border:1px solid #e6e5e1;font-size:14px;">`,
      `<div style="display:flex;justify-content:space-between;gap:12px;"><span style="color:#686870;">Item</span><strong style="color:#09090b;">${escapeHtml(input.planName)}</strong></div>`,
      `<div style="display:flex;justify-content:space-between;gap:12px;margin-top:6px;"><span style="color:#686870;">Amount paid</span><strong style="color:#09090b;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(currency)} ${escapeHtml(amount)}</strong></div>`,
      `</div>`,
      renderEmailButton(input.siteUrl, "View account & billing"),
      renderEmailFallbackLink(input.siteUrl, "You can view your account here:"),
    ].join(""),
  });
  return { subject, html, text };
}
