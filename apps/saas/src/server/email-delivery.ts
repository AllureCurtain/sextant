import { z } from "zod";
import { getEnv } from "./env";
export const mailSchema = z.strictObject({
  from: z.string().max(320),
  to: z.email().max(320),
  subject: z.string().max(500),
  html: z.string().max(50000),
  text: z.string().max(20000).optional(),
});
export type MailInput = z.infer<typeof mailSchema>;
export type MailProvider = "test" | "resend" | "cloudflare";
export function mailProvider(): MailProvider {
  const value = getEnv().EMAIL_PROVIDER || "resend";
  if (!["test", "resend", "cloudflare"].includes(value)) throw new Error("Invalid email provider");
  return value as MailProvider;
}
export function validateRecipient(input: MailInput, provider: MailProvider) {
  const env = getEnv();
  if (
    provider === "test" &&
    !(
      env.APP_ENV === "test" ||
      env.APP_ENV === "staging" ||
      (env.APP_ENV === "development" &&
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.PUBLIC_SITE_URL))
    )
  )
    throw new Error("Private mailbox unavailable");
  if (
    env.APP_ENV === "staging" &&
    provider !== "test" &&
    (!env.EMAIL_TEST_RECIPIENT || input.to !== env.EMAIL_TEST_RECIPIENT)
  )
    throw new Error("Staging requires designated recipient");
}
export async function deliverMail(input: MailInput, provider: MailProvider, id: string) {
  const env = getEnv();
  if (provider !== mailProvider()) throw new Error("Email provider changed; review pending jobs");
  validateRecipient(input, provider);
  if (provider === "test") {
    await env.BUCKET.put(`_test-mail/${id}.json`, JSON.stringify({ ...input, jobId: id }));
    return;
  }
  if (provider === "cloudflare") {
    if (!env.SEND_EMAIL) throw new Error("Email binding unavailable");
    await env.SEND_EMAIL.send(input);
    return;
  }
  const { send } = await import("@sextant/email");
  await send(input, env.RESEND_API_KEY, `sextant-email/${id}`);
}
