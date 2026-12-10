import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";
import { renderEmailLayout } from "./layout";

/** One-time passcode email — the code rendered large for quick reading. */
export function otpEmail(input: {
  code: string;
  name?: string;
  /** Minutes until the code expires. Shown in the expiry note. */
  expiresInMinutes?: number;
}): { subject: string; html: string; text: string } {
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const expires = input.expiresInMinutes ?? 10;
  const subject = `${input.code} is your verification code`;
  const text = `${greeting}\n\nYour verification code is:\n\n${input.code}\n\nIt expires in ${expires} minutes. If you did not request this code, you can ignore this email.\n\n— The ${siteConfig.brand.name} team`;
  const html = renderEmailLayout({
    category: "Verification",
    heading: "Your verification code",
    bodyHtml: [
      `<p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>`,
      `<p style="margin:0 0 14px;">Enter the following one-time verification code to continue:</p>`,
      `<div style="margin:18px 0;padding:18px 20px;border-radius:16px;background-color:#fafaf9;border:1px solid #e6e5e1;text-align:center;">`,
      `<span style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:6px;color:#09090b;">${escapeHtml(input.code)}</span>`,
      `</div>`,
      `<p style="margin:14px 0 0;">It expires in <strong style="color:#09090b;">${escapeHtml(expires)} minutes</strong>.</p>`,
    ].join(""),
    footnoteHtml: "If you did not request this code, you can ignore this email.",
  });
  return { subject, html, text };
}
