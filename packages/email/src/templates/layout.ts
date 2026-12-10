import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";

export interface EmailLayoutOptions {
  /** Short uppercase category label above the headline, e.g. "SIGN IN" or "RECEIPT". */
  category?: string;
  /** Primary display title inside the card. Escaped automatically. */
  heading: string;
  /** Pre-escaped inner HTML blocks rendered inside the card body. */
  bodyHtml: string;
  /** Optional pre-escaped muted footnote rendered above the team sign-off. */
  footnoteHtml?: string;
}

/**
 * Shared transactional email shell matching Sextant's Alabaster Ceramic +
 * Maritime Brass aesthetic. Intentionally uses zero `<img>` tags so strict CSP
 * mail clients and XSS regression suites never encounter external image loads.
 */
export function renderEmailLayout(options: EmailLayoutOptions): string {
  const brand = escapeHtml(siteConfig.brand.name);
  const categoryBadge = options.category
    ? `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#fbf0e1;color:#9f5414;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">${escapeHtml(options.category)}</span>`
    : "";

  const footnote = options.footnoteHtml
    ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#686870;">${options.footnoteHtml}</p>`
    : "";

  return [
    `<div style="margin:0;padding:32px 16px;background-color:#fafaf9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#09090b;">`,
    `<div style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e6e5e1;border-radius:22px;padding:32px;">`,
    `<div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:20px;margin-bottom:24px;border-bottom:1px solid #f0efec;">`,
    `<span style="font-size:15px;font-weight:700;letter-spacing:-0.02em;color:#09090b;">`,
    `<span style="display:inline-block;width:8px;height:8px;border-radius:999px;background-color:#c26d1f;margin-right:8px;vertical-align:middle;"></span>`,
    `${brand}</span>`,
    categoryBadge,
    `</div>`,
    `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;font-weight:700;letter-spacing:-0.025em;color:#09090b;">${escapeHtml(options.heading)}</h1>`,
    `<div style="font-size:15px;line-height:1.65;color:#44444a;">${options.bodyHtml}</div>`,
    footnote,
    `<div style="margin-top:28px;padding-top:18px;border-top:1px solid #f0efec;font-size:13px;line-height:1.5;color:#686870;">`,
    `<p style="margin:0;">— The ${brand} team</p>`,
    `</div>`,
    `</div>`,
    `</div>`,
  ].join("");
}

/** High-contrast obsidian pill CTA button with escaped `href` and label. */
export function renderEmailButton(url: string, label: string): string {
  const safeUrl = escapeHtml(url);
  return `<p style="margin:22px 0;"><a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background-color:#09090b;color:#fafafa;font-size:14px;font-weight:600;line-height:1.2;text-decoration:none;border-radius:999px;">${escapeHtml(label)}</a></p>`;
}

/** Secondary raw-link fallback block for mail clients where buttons are blocked. */
export function renderEmailFallbackLink(
  url: string,
  prompt = "Or open this link directly:",
): string {
  const safeUrl = escapeHtml(url);
  return `<p style="margin:16px 0 0;font-size:13px;line-height:1.55;color:#686870;word-break:break-all;">${escapeHtml(prompt)} <a href="${safeUrl}" style="color:#9f5414;text-decoration:underline;">${safeUrl}</a></p>`;
}
