import { expect, test } from "vitest";

const origin = process.env.SAAS_SITE_URL ?? "http://localhost:3100";

test("real Worker reports isolated bindings and denies anonymous requests", async () => {
  const health = await fetch(`${origin}/api/health`);
  expect(health.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  expect(health.headers.get("x-request-id")).toBeTruthy();
  expect(await health.json()).toMatchObject({
    environment: "test",
    bindings: { database: true, files: true, cache: true },
  });
  for (const path of ["session", "entitlement", "files", "usage"]) {
    expect((await fetch(`${origin}/api/${path}`)).status).toBe(401);
  }
});

test("Better Auth cookies, D1, R2 ownership and admin permission use actual HTTP routes", async () => {
  const response = await fetch(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({
      name: "Runtime Test",
      email: `runtime-${crypto.randomUUID()}@example.test`,
      password: "Runtime-test-password-987!",
    }),
  });
  expect(response.status).toBe(200);
  const cookie = response.headers
    .getSetCookie()
    .map((item) => item.split(";")[0])
    .join("; ");
  const headers = { Cookie: cookie, Origin: origin };
  const session = await fetch(`${origin}/api/session`, { headers }).then((result) => result.json());
  expect(session.isAdmin).toBe(false);
  expect((await fetch(`${origin}/api/admin/users`, { headers })).status).toBe(403);
  const ent = await fetch(`${origin}/api/entitlement`, { headers }).then((result) => result.json());
  expect(ent.credits).toBe(10);
  const form = new FormData();
  form.set("file", new Blob(["isolated-r2-fixture"], { type: "text/plain" }), "runtime.txt");
  const uploaded = await fetch(`${origin}/api/files/upload`, {
    method: "POST",
    headers,
    body: form,
  });
  expect(uploaded.status).toBe(201);
  const file = await uploaded.json();
  expect(
    await fetch(`${origin}/api/files/${file.id}/download`, { headers }).then((result) =>
      result.text(),
    ),
  ).toBe("isolated-r2-fixture");
  expect((await fetch(`${origin}/api/files/${file.id}/download`)).status).toBe(401);
  expect(
    (await fetch(`${origin}/api/files/${file.id}`, { method: "DELETE", headers })).status,
  ).toBe(200);
  expect((await fetch(`${origin}/api/files/${file.id}/download`, { headers })).status).toBe(404);
});
