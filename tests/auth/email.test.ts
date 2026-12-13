import { siteConfig } from "../../packages/site-config/src/index";
import { createHmac } from "node:crypto";
import { expect, test as baseTest } from "vitest";
import { sql } from "../integration/helpers";
import {
  authHeaders,
  cookies,
  link,
  mailbox,
  origin,
  password,
  post,
  replacement,
  signup,
} from "./helpers";

const test =
  process.env.SEXTANT_EMAIL_REPEAT === "8"
    ? baseTest.each(Array.from({ length: 8 }, (_, i) => i))
    : baseTest;

test("required verification blocks sessions, delivers both messages and verifies idempotently", async () => {
  const account = await signup();
  expect(cookies(account.response).includes("session_token")).toBe(false);
  expect((await post("sign-in/email", { email: account.email, password })).status).toBe(403);
  await mailbox(account.email, `Welcome to ${siteConfig.brand.name}`, account.response.status);
  const verify = new URL(
    link(await mailbox(account.email, "Verify your email address", account.response.status)),
  );
  verify.searchParams.delete("callbackURL");
  expect((await fetch(verify, { headers: authHeaders() })).status).toBe(200);
  expect((await fetch(verify, { headers: authHeaders() })).status).toBe(200);
  expect(
    (await sql(`SELECT email_verified FROM "user" WHERE id='${account.user.id}'`))[0]
      .email_verified,
  ).toBe(1);
  const login = await post("sign-in/email", { email: account.email, password });
  expect(login.status).toBe(200);
  expect(
    (await fetch(`${origin}/api/session`, { headers: { Cookie: cookies(login) } })).status,
  ).toBe(200);
  expect((await fetch(`${origin}/_test-mail/`)).status).toBe(404);
});

test("tampered and expired verification links cannot verify an account", async () => {
  const account = await signup();
  const verify = new URL(
    link(await mailbox(account.email, "Verify your email address", account.response.status)),
  );
  verify.searchParams.delete("callbackURL");
  const token = verify.searchParams.get("token")!;
  verify.searchParams.set("token", `${token}tampered`);
  expect((await fetch(verify, { headers: authHeaders() })).ok).toBe(false);
  const [header, payload] = token.split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  const expiredPayload = Buffer.from(JSON.stringify({ ...claims, exp: 1 })).toString("base64url");
  const unsigned = `${header}.${expiredPayload}`;
  const signature = createHmac("sha256", "test-only-signing-secret-never-for-deployment-123456")
    .update(unsigned)
    .digest("base64url");
  verify.searchParams.set("token", `${unsigned}.${signature}`);
  expect((await fetch(verify, { headers: authHeaders() })).ok).toBe(false);
  expect(
    (await sql(`SELECT email_verified FROM "user" WHERE id='${account.user.id}'`))[0]
      .email_verified,
  ).toBe(0);
});

test("reset is one-time, rejects the old password and revokes previously issued sessions", async () => {
  const account = await signup();
  const verify = new URL(
    link(await mailbox(account.email, "Verify your email address", account.response.status)),
  );
  verify.searchParams.delete("callbackURL");
  await fetch(verify, { headers: authHeaders() });
  const login = await post("sign-in/email", { email: account.email, password });
  expect(login.status).toBe(200);
  const cookie = cookies(login);
  const request = await post("request-password-reset", {
    email: account.email,
    redirectTo: `${origin}/reset-password`,
  });
  expect(request.status).toBe(200);
  const reset = await mailbox(account.email, "Reset your password", request.status);
  const callback = await fetch(link(reset), {
    redirect: "manual",
    headers: authHeaders(),
  });
  expect(callback.status).toBe(302);
  const token = new URL(callback.headers.get("location")!).searchParams.get("token");
  expect((await post("reset-password", { token, newPassword: replacement })).status).toBe(200);
  expect((await post("reset-password", { token, newPassword: password })).status).toBe(400);
  expect((await post("sign-in/email", { email: account.email, password })).status).toBe(401);
  expect((await fetch(`${origin}/api/session`, { headers: { Cookie: cookie } })).status).toBe(401);
  expect(
    (await post("sign-in/email", { email: account.email, password: replacement })).status,
  ).toBe(200);
});

test("expired reset, account enumeration and foreign callback rejection", async () => {
  const account = await signup();
  const known = await post("request-password-reset", {
    email: account.email,
    redirectTo: `${origin}/reset-password`,
  });
  const unknown = await post("request-password-reset", {
    email: `absent-${crypto.randomUUID()}@example.test`,
    redirectTo: `${origin}/reset-password`,
  });
  expect(known.status).toBe(200);
  expect(known.status).toBe(unknown.status);
  expect(await known.json()).toEqual(await unknown.json());
  const reset = new URL(link(await mailbox(account.email, "Reset your password", known.status)));
  const token = reset.pathname.split("/").at(-1)!;
  await sql(
    `UPDATE verification SET expires_at=${process.env.SEXTANT_TEST_DATABASE === "postgres" ? "to_timestamp(0.001)" : "1"} WHERE identifier='reset-password:${token}'`,
  );
  expect((await post("reset-password", { token, newPassword: replacement })).status).toBe(400);
  expect(
    (
      await post("request-password-reset", {
        email: account.email,
        redirectTo: "https://foreign.example/reset-password",
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await fetch(
        `${origin}/api/auth/verify-email?token=invalid&callbackURL=https://foreign.example`,
        { headers: authHeaders(), redirect: "manual" },
      )
    ).status,
  ).toBe(403);
});
