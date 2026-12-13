import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { recordMailboxTimeout } from "../../scripts/mail-test-evidence.mjs";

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

function mailKind(subject: string) {
  if (subject === "Reset your password") return "reset";
  if (subject === "Verify your email address") return "verification";
  if (subject.startsWith("Welcome to ")) return "welcome";
  return "other";
}

// Read only this run's private local R2 blobs. No mailbox API is added to the app.
export async function mailbox(
  email: string,
  subject: string,
  requestStatus?: number,
): Promise<Mail> {
  const runDirectory = process.env.SEXTANT_TEST_RUN!;
  const directory = resolve(runDirectory, "state/v3/r2");
  const outbox = new Map<string, { status: string; attempts: number; createdAt: number }>();
  for (let attempt = 0; attempt < 100; attempt++) {
    for (const file of readdirSync(directory, { recursive: true })) {
      if (typeof file !== "string" || !file.split(/[\\/]/).includes("blobs")) continue;
      try {
        const mail = JSON.parse(readFileSync(resolve(directory, file), "utf8"));
        if (mail.to === email && mail.subject === subject) return mail;
        if (typeof mail.id !== "string") continue;
        // Terminal jobs drop the payload. Only follow IDs matched to this mailbox first.
        const previous = outbox.get(mail.id);
        if (!previous && (mail.mail?.to !== email || mail.mail?.subject !== subject)) continue;
        if (
          previous &&
          (previous.status === "sent" ||
            previous.status === "expired" ||
            previous.attempts > mail.attempts)
        )
          continue;
        const { status, attempts, createdAt } = mail;
        outbox.set(mail.id, { status, attempts, createdAt });
      } catch {
        // A concurrent object write or a non-mail blob.
      }
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  recordMailboxTimeout(runDirectory, {
    kind: mailKind(subject),
    requestStatus,
    outbox: [...outbox.values()].map(({ status, attempts, createdAt }) => ({
      status,
      attempts,
      ageMs: Date.now() - createdAt,
    })),
  });
  throw new Error("Expected private mailbox message was not written");
}
export function link(mail: Mail) {
  const url = mail.text.match(/https?:\/\/[^\s]+/)?.[0];
  if (!url || new URL(url).origin !== origin) throw new Error("Invalid acceptance link origin");
  return url;
}
