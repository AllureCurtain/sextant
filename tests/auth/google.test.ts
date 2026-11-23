import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "../integration/helpers";
import { cookies, origin, post } from "./helpers";

async function begin() {
  const response = await post("sign-in/social", {
    provider: "google",
    callbackURL: `${origin}/dashboard`,
    errorCallbackURL: `${origin}/login`,
    disableRedirect: true,
  });
  if (!response.ok) throw new Error("Controlled OAuth initiation failed");
  return { url: new URL((await response.json()).url), cookie: cookies(response) };
}
async function approve(flow: Awaited<ReturnType<typeof begin>>, decision = "allow", fault = "") {
  const consent = await fetch(flow.url);
  if (!consent.ok) throw new Error("Controlled consent page failed");
  const approval = await fetch("http://127.0.0.1:3401/approve", {
    method: "POST",
    body: new URLSearchParams({ state: flow.url.searchParams.get("state")!, decision, fault }),
    redirect: "manual",
  });
  if (approval.status !== 302) throw new Error("Controlled consent result failed");
  return new URL(approval.headers.get("location")!);
}
async function callback(url: URL, cookie: string) {
  return fetch(url, { headers: { Cookie: cookie }, redirect: "manual" });
}
async function session(cookie: string) {
  return fetch(`${origin}/api/session`, { headers: { Cookie: cookie } });
}

async function diagnostics(response: Response) {
  const reference = response.headers.get("X-Request-Id");
  expect(reference).toMatch(/^[0-9a-f-]{36}$/);
  for (let attempt = 0; attempt < 30; attempt++) {
    const records = readFileSync(resolve(process.env.SEXTANT_TEST_RUN!, "worker.log"), "utf8")
      .split("\n")
      .flatMap((line) => {
        const json = line.match(/\{"component":"auth".*\}/)?.[0];
        return json ? [JSON.parse(json)] : [];
      })
      .filter((entry) => entry.requestId === reference);
    if (records.some((entry) => entry.event === "request" && entry.status)) {
      expect(records.every((entry) => entry.environment === "test" && entry.revision)).toBe(true);
      return records;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error("Expected correlated authentication records were not written");
}

test("signed Google callback creates an owned verified session; logout and re-login keep one signup grant", async () => {
  const config = await fetch(`${origin}/api/config`).then((response) => response.json());
  expect(config.googleOAuth).toBe(true);
  const flow = await begin();
  const url = await approve(flow);
  const result = await callback(url, flow.cookie);
  expect(result.status).toBe(302);
  expect(new URL(result.headers.get("location")!).pathname).toBe("/dashboard");
  const records = await diagnostics(result);
  expect(records).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ event: "token_exchange", outcome: "success" }),
      expect.objectContaining({ event: "identity_verification", outcome: "success" }),
      expect.objectContaining({ event: "session_created", outcome: "success" }),
    ]),
  );
  const cookie = cookies(result);
  const authenticated = await session(cookie);
  expect(authenticated.status).toBe(200);
  const user = (await authenticated.json()).user;
  expect(
    (await sql(`SELECT email_verified FROM "user" WHERE id='${user.id}'`))[0].email_verified,
  ).toBe(1);
  const initial = await fetch(`${origin}/api/entitlement`, { headers: { Cookie: cookie } }).then(
    (response) => response.json(),
  );
  expect(initial.credits).toBe(10);
  expect(
    (await callback(url, flow.cookie)).headers
      .getSetCookie()
      .some((value) => value.includes("session_token=") && !value.includes("Max-Age=0")),
  ).toBe(false);
  expect((await post("sign-out", {}, cookie)).status).toBe(200);
  expect((await session(cookie)).status).toBe(401);
  const again = await begin();
  const login = await callback(await approve(again), again.cookie);
  expect((await session(cookies(login))).status).toBe(200);
  expect(
    (
      await sql(
        `SELECT COUNT(*) AS count FROM credit_ledger WHERE user_id='${user.id}' AND kind='signup'`,
      )
    )[0].count,
  ).toBe(1);
});

test("denied consent and invalid callback state never issue sessions", async () => {
  const denied = await begin();
  const response = await callback(await approve(denied, "deny"), denied.cookie);
  const destination = new URL(response.headers.get("location")!);
  expect(destination.pathname).toBe("/login");
  expect(destination.searchParams.get("reference")).toBe(response.headers.get("X-Request-Id"));
  expect(await diagnostics(response)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ outcome: "failure", code: "access_denied" }),
    ]),
  );
  expect((await session(cookies(response))).status).toBe(401);
  const flow = await begin();
  const url = await approve(flow);
  url.searchParams.set("state", "invalid-state");
  const invalid = await callback(url, flow.cookie);
  expect((await session(cookies(invalid))).status).toBe(401);
  expect(await diagnostics(invalid)).toEqual(
    expect.arrayContaining([expect.objectContaining({ stage: "state", outcome: "failure" })]),
  );
});

test.each(["signature", "audience", "issuer", "expired"])(
  "invalid identity token (%s) never authenticates",
  async (fault) => {
    const flow = await begin();
    const response = await callback(await approve(flow, "allow", fault), flow.cookie);
    expect(new URL(response.headers.get("location")!).searchParams.has("error")).toBe(true);
    expect((await session(cookies(response))).status).toBe(401);
    expect(await diagnostics(response)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          event: "identity_verification",
          outcome: "failure",
          code: "invalid_identity_token",
        }),
      ]),
    );
  },
);

test("token provider requires the original PKCE verifier and consumes authorization codes once", async () => {
  const flow = await begin();
  const url = await approve(flow);
  const response = await fetch("http://127.0.0.1:3401/token", {
    method: "POST",
    body: new URLSearchParams({
      code: url.searchParams.get("code")!,
      client_id: "sextant-local-google-client",
      client_secret: "sextant-local-google-secret",
      redirect_uri: `${origin}/api/auth/callback/google`,
      grant_type: "authorization_code",
      code_verifier: "wrong-verifier",
    }),
  });
  expect(response.status).toBe(400);
  expect((await session(cookies(await callback(url, flow.cookie)))).status).toBe(401);
});
