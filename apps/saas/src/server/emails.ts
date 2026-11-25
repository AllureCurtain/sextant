import { siteConfig } from "@sextant/site-config";
import { escapeHtml } from "@sextant/email/templates/escape-html";
import { enqueueMail } from "./jobs";
import { getEnv } from "./env";
// EMAIL_FROM overrides this development-only fallback in the durable outbox.
const senderName = siteConfig.brand.name.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
const FROM = `"${senderName}" <noreply@example.com>`;

/** Await durable outbox persistence without exposing account existence or provider errors. */
async function sendLater(task: Promise<unknown>) {
  try {
    await task;
  } catch {
    console.error(JSON.stringify({ event: "email_enqueue_failed" }));
  }
}

export function sendWelcomeEmail(to: string, name?: string) {
  return sendLater(
    (async () => {
      const { welcomeEmail } = await import("@sextant/email/templates/welcome");
      const mail = welcomeEmail({ name, siteUrl: getEnv().PUBLIC_SITE_URL });
      await enqueueMail({ from: FROM, to, ...mail });
    })(),
  );
}

/**
 * Password-reset email for Better Auth's `sendResetPassword`. The callback is
 * awaited by Better Auth, so this resolves as soon as the send is *persisted*
 * in the private outbox — the HTTP response is never held up by the provider.
 */
export function sendPasswordResetEmail(to: string, resetUrl: string, name?: string) {
  return sendLater(
    (async () => {
      const { passwordResetEmail } = await import("@sextant/email/templates/password-reset");
      const mail = passwordResetEmail({ resetUrl, name });
      await enqueueMail({ from: FROM, to, ...mail });
    })(),
  );
}

/**
 * Email-verification message for Better Auth's
 * `emailVerification.sendVerificationEmail`. Sent when sign-up requires a
 * verified email (REQUIRE_EMAIL_VERIFICATION=true). Persisted asynchronously like the
 * other transactional sends; there is no shared template yet, so the body is
 * built inline in the same plain style as the password-reset template.
 */
export function sendVerificationEmail(to: string, verifyUrl: string, name?: string) {
  return sendLater(
    (async () => {
      const greeting = name ? `Hi ${name},` : "Hi,";
      const subject = "Verify your email address";
      const text = `${greeting}\n\nConfirm your email address using this link: ${verifyUrl}\n\nIf you did not create an account, you can ignore this email.\n\n— The ${siteConfig.brand.name} team`;
      const safeGreeting = greeting.replace(
        /[&<>"']/g,
        (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
      );
      const safeUrl = verifyUrl
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;");
      const html = `<p>${safeGreeting}</p><p>Confirm your email address using this link: <a href="${safeUrl}">${safeUrl}</a></p><p>If you did not create an account, you can ignore this email.</p><p>— The ${escapeHtml(siteConfig.brand.name)} team</p>`;
      await enqueueMail({ from: FROM, to, subject, html, text });
    })(),
  );
}

export function sendReceiptEmail(
  to: string,
  receipt: { name?: string; amountCents: number; currency: string; planName: string },
) {
  return sendLater(
    (async () => {
      const { receiptEmail } = await import("@sextant/email/templates/receipt");
      const mail = receiptEmail({ ...receipt, siteUrl: getEnv().PUBLIC_SITE_URL });
      await enqueueMail({ from: FROM, to, ...mail });
    })(),
  );
}

/**
 * Magic-link sign-in email. The template is available in @sextant/email even
 * if the app does not wire it into auth yet — callers pass the signed URL.
 */
export function sendMagicLinkEmail(
  to: string,
  url: string,
  opts?: { name?: string; expiresInMinutes?: number },
) {
  return sendLater(
    (async () => {
      const { magicLinkEmail } = await import("@sextant/email/templates/magic-link");
      const mail = magicLinkEmail({ url, ...opts });
      await enqueueMail({ from: FROM, to, ...mail });
    })(),
  );
}

/** One-time passcode email — a numeric code rendered large for quick typing. */
export function sendOtpEmail(
  to: string,
  code: string,
  opts?: { name?: string; expiresInMinutes?: number },
) {
  return sendLater(
    (async () => {
      const { otpEmail } = await import("@sextant/email/templates/otp");
      const mail = otpEmail({ code, ...opts });
      await enqueueMail({ from: FROM, to, ...mail });
    })(),
  );
}
