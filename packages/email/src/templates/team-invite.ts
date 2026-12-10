import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "./escape-html";
import { renderEmailButton, renderEmailFallbackLink, renderEmailLayout } from "./layout";

/** Team-invite email — sent when an existing member invites someone to an org. */
export function teamInviteEmail(input: {
  /** Name of the person who sent the invite. */
  inviterName: string;
  /** Name of the organization/team being joined. */
  orgName: string;
  /** Accept-invitation URL (carries the invite token). */
  inviteUrl: string;
  name?: string;
}): { subject: string; html: string; text: string } {
  const greeting = input.name ? `Hi ${input.name},` : "Hi,";
  const subject = `${input.inviterName} invited you to join ${input.orgName}`;
  const text = `${greeting}\n\n${input.inviterName} has invited you to join ${input.orgName}.\n\nAccept the invitation: ${input.inviteUrl}\n\nIf you were not expecting this invitation, you can ignore this email.\n\n— The ${siteConfig.brand.name} team`;
  const html = renderEmailLayout({
    category: "Invitation",
    heading: `Join ${input.orgName}`,
    bodyHtml: [
      `<p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>`,
      `<p style="margin:0 0 8px;"><strong style="color:#09090b;">${escapeHtml(input.inviterName)}</strong> has invited you to join <strong style="color:#09090b;">${escapeHtml(input.orgName)}</strong>.</p>`,
      renderEmailButton(input.inviteUrl, "Accept invitation"),
      renderEmailFallbackLink(input.inviteUrl, "Or paste this link into your browser:"),
    ].join(""),
    footnoteHtml: "If you were not expecting this invitation, you can ignore this email.",
  });
  return { subject, html, text };
}
