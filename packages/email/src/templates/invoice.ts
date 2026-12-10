import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";
import { renderEmailButton, renderEmailFallbackLink, renderEmailLayout } from "./layout";

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  /** Unit price in minor units (cents). Never floating point. */
  unitPriceCents: number;
}

function formatAmount(cents: number, currency: string): string {
  return `${currency.toUpperCase()} ${(cents / 100).toFixed(2)}`;
}

/**
 * Invoice email with a line-items table — a fuller alternative to the simple
 * `receiptEmail` for purchases with itemized billing.
 *
 * `taxCents` is added on top of the line-item subtotal; pass `0` for no tax.
 */
export function invoiceEmail(input: {
  name?: string;
  items: InvoiceLineItem[];
  /** Tax in minor units (cents). */
  taxCents?: number;
  currency: string;
  siteUrl: string;
}): { subject: string; html: string; text: string } {
  const currency = input.currency;
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const taxCents = input.taxCents ?? 0;

  const rows = input.items.map((item) => ({
    ...item,
    totalCents: item.unitPriceCents * item.quantity,
  }));
  const subtotalCents = rows.reduce((sum, row) => sum + row.totalCents, 0);
  const totalCents = subtotalCents + taxCents;

  const subject = "Your invoice";

  const textLines = [
    greeting,
    "",
    "Thanks for your purchase. Here is your invoice:",
    "",
    ...rows.map(
      (row) =>
        `${row.description} — ${row.quantity} × ${formatAmount(row.unitPriceCents, currency)} = ${formatAmount(row.totalCents, currency)}`,
    ),
    "",
    `Subtotal: ${formatAmount(subtotalCents, currency)}`,
    `Tax: ${formatAmount(taxCents, currency)}`,
    `Total: ${formatAmount(totalCents, currency)}`,
    "",
    `You can view your account here: ${input.siteUrl}`,
    "",
    `— The ${siteConfig.brand.name} team`,
  ];
  const text = textLines.join("\n");

  const itemRows = rows
    .map(
      (row) =>
        `<tr><td style="padding:10px 8px;border-bottom:1px solid #ecebe7;color:#09090b;">${escapeHtml(row.description)}</td><td style="padding:10px 8px;border-bottom:1px solid #ecebe7;text-align:right;font-variant-numeric:tabular-nums;">${escapeHtml(row.quantity)}</td><td style="padding:10px 8px;border-bottom:1px solid #ecebe7;text-align:right;font-variant-numeric:tabular-nums;">${escapeHtml(formatAmount(row.unitPriceCents, currency))}</td><td style="padding:10px 8px;border-bottom:1px solid #ecebe7;text-align:right;font-weight:600;color:#09090b;font-variant-numeric:tabular-nums;">${escapeHtml(formatAmount(row.totalCents, currency))}</td></tr>`,
    )
    .join("");

  const tableHtml = `<table style="border-collapse:collapse;width:100%;margin:16px 0;font-size:14px;"><thead><tr><th style="padding:8px;border-bottom:2px solid #09090b;text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:#686870;">Description</th><th style="padding:8px;border-bottom:2px solid #09090b;text-align:right;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:#686870;">Qty</th><th style="padding:8px;border-bottom:2px solid #09090b;text-align:right;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:#686870;">Unit price</th><th style="padding:8px;border-bottom:2px solid #09090b;text-align:right;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:#686870;">Total</th></tr></thead><tbody>${itemRows}</tbody><tfoot><tr><td colspan="3" style="padding:8px;text-align:right;color:#686870;">Subtotal</td><td style="padding:8px;text-align:right;font-variant-numeric:tabular-nums;">${escapeHtml(formatAmount(subtotalCents, currency))}</td></tr><tr><td colspan="3" style="padding:8px;text-align:right;color:#686870;">Tax</td><td style="padding:8px;text-align:right;font-variant-numeric:tabular-nums;">${escapeHtml(formatAmount(taxCents, currency))}</td></tr><tr><td colspan="3" style="padding:10px 8px;border-top:1px solid #e6e5e1;text-align:right;font-weight:700;color:#09090b;">Total</td><td style="padding:10px 8px;border-top:1px solid #e6e5e1;text-align:right;font-weight:700;color:#09090b;font-variant-numeric:tabular-nums;">${escapeHtml(formatAmount(totalCents, currency))}</td></tr></tfoot></table>`;

  const html = renderEmailLayout({
    category: "Invoice",
    heading: "Your invoice",
    bodyHtml: [
      `<p style="margin:0 0 12px;">${escapeHtml(greeting)}</p>`,
      `<p style="margin:0 0 12px;">Thanks for your purchase. Here is your itemized invoice:</p>`,
      tableHtml,
      renderEmailButton(input.siteUrl, "View account"),
      renderEmailFallbackLink(input.siteUrl, "You can view your account here:"),
    ].join(""),
  });

  return { subject, html, text };
}
