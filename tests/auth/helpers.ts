import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const origin = process.env.SAAS_SITE_URL ?? "http://localhost:3100";
export const password = "Auth-acceptance-password-7381!";
export const replacement = "Replacement-password-9238!";
export const authHeaders = () => ({
  "Content-Type": "application/json",
  Origin: origin,
  "CF-Connecting-IP": crypto.randomUUID(),
});
export async function post(path: string, body: unknown, cookie?: string) {
  const response = await fetch(`${origin}/api/auth/${path}`, {
    method: "POST",
    headers: { ...authHeaders(), ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    console.log(JSON.stringify({ event: "auth_test_response", path, status: response.status }));
  return response;
}
export function cookies(response: Response) {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}
export async function signup() {
  const email = `auth-${crypto.randomUUID()}@example.test`;
  const response = await post("sign-up/email", { email, password, name: "Auth Acceptance" });
  if (!response.ok) throw new Error("Acceptance account creation failed");
  return { email, user: (await response.json()).user, response };
}

interface Mail {
  jobId?: string;
  to: string;
  subject: string;
  text: string;
}
// Read only this run's private local R2 blobs. No mailbox API is added to the app.
export async function mailbox(email: string, subject: string): Promise<Mail> {
  const directory = resolve(process.env.SEXTANT_TEST_RUN!, "state/v3/r2");
  const outbox = new Map<string, { status: string; attempts: number; ageMs: number }>();
  for (let attempt = 0; attempt < 100; attempt++) {
    for (const file of readdirSync(directory, { recursive: true })) {
      if (typeof file !== "string" || !file.split(/[\\/]/).includes("blobs")) continue;
      try {
        const mail = JSON.parse(readFileSync(resolve(directory, file), "utf8"));
        if (mail.to === email && mail.subject === subject) return mail;
        if (mail.mail?.to === email && mail.mail?.subject === subject)
          outbox.set(mail.id, {
            status: mail.status,
            attempts: mail.attempts,
            ageMs: Date.now() - mail.createdAt,
          });
      } catch {
        // A concurrent object write or a non-mail blob.
      }
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  console.log(JSON.stringify({ event: "mailbox_timeout", outbox: [...outbox.values()] }));
  throw new Error("Expected private mailbox message was not written");
}
export function link(mail: Mail) {
  const url = mail.text.match(/https?:\/\/[^\s]+/)?.[0];
  if (!url || new URL(url).origin !== origin) throw new Error("Invalid acceptance link origin");
  return url;
}
