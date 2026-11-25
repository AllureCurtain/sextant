import { expect, test } from "vitest";
import { api, origin, register, sql, type Account } from "./helpers";

async function administrator() {
  const account = await register();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  return account;
}
const act = (actor: Account, target: Account, body: Record<string, unknown>) =>
  api(actor, `admin/users/${target.userId}/actions`, "POST", { confirmation: "CONFIRM", ...body });

test("admin search is bounded, literal, filtered and paginated; details disclose no credentials", async () => {
  const admin = await administrator(),
    user = await register(),
    second = await register();
  const unique = `find-${crypto.randomUUID()}`;
  await sql(
    `UPDATE "user" SET name='${unique}_100%' WHERE id IN ('${user.userId}','${second.userId}')`,
  );
  const page = await api(admin, `admin/users?q=${unique}&limit=1`);
  expect(page.status).toBe(200);
  const first = await page.json();
  expect(first.users).toHaveLength(1);
  expect(first.hasMore).toBe(true);
  const next = await (await api(admin, `admin/users?q=${unique}&limit=1&offset=1`)).json();
  expect(next.users).toHaveLength(1);
  expect(next.users[0].id).not.toBe(first.users[0].id);
  expect(next.hasMore).toBe(false);
  const literal = await (
    await api(admin, `admin/users?q=${encodeURIComponent(unique + "_100%")}`)
  ).json();
  expect(literal.users).toHaveLength(2);
  expect(
    (await (await api(admin, `admin/users?q=${unique}&role=admin`)).json()).users,
  ).toHaveLength(0);
  expect((await api(admin, "admin/users?limit=1000")).status).toBe(400);
  expect((await api(admin, "admin/users?offset=-1")).status).toBe(400);
  expect((await api(admin, "admin/users?q=" + "a".repeat(101))).status).toBe(400);
  const detail = await (await api(admin, `admin/users/${user.userId}`)).json();
  expect(detail.user.id).toBe(user.userId);
  expect(Object.keys(detail.user).sort()).toEqual(
    [
      "id",
      "name",
      "email",
      "role",
      "banned",
      "banReason",
      "banExpires",
      "emailVerified",
      "deletionStartedAt",
      "plan",
      "credits",
      "createdAt",
    ].sort(),
  );
  expect((await api(admin, "admin/users/missing-account")).status).toBe(404);
});

test("every administrator mutation and read requires authorization, origin and confirmation", async () => {
  const admin = await administrator(),
    user = await register();
  for (const body of [
    { action: "set-role", role: "admin" },
    { action: "ban", reason: "Fixture", expiresInDays: 1 },
    { action: "unban" },
    { action: "revoke-sessions" },
  ]) {
    expect((await act(user, admin, body)).status).toBe(403);
    expect(
      (
        await fetch(`${origin}/api/admin/users/${user.userId}/actions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: origin },
          body: JSON.stringify({ confirmation: "CONFIRM", ...body }),
        })
      ).status,
    ).toBe(403);
    expect((await api(admin, `admin/users/${user.userId}/actions`, "POST", body)).status).toBe(400);
    expect(
      (
        await api(
          admin,
          `admin/users/${user.userId}/actions`,
          "POST",
          { confirmation: "CONFIRM", ...body },
          { Origin: "https://untrusted.example" },
        )
      ).status,
    ).toBe(403);
  }
  expect((await api(user, "admin/users")).status).toBe(403);
  expect((await api(user, `admin/users/${admin.userId}`)).status).toBe(403);
  for (const path of [
    "set-role",
    "update-user",
    "ban-user",
    "unban-user",
    "remove-user",
    "impersonate-user",
    "revoke-user-sessions",
  ]) {
    expect(
      (await api(admin, `auth/admin/${path}`, "POST", { userId: user.userId, role: "admin" }))
        .status,
    ).toBe(403);
  }
  expect((await act(admin, user, { action: "ban", reason: "\n", expiresInDays: 1 })).status).toBe(
    400,
  );
  expect(
    (await act(admin, user, { action: "ban", reason: "Fixture", expiresInDays: 0 })).status,
  ).toBe(400);
});

test("ban, unban, role changes and explicit revocation invalidate sessions; bans also deny API keys", async () => {
  const admin = await administrator(),
    user = await register();
  const key = await (await api(user, "keys", "POST", { name: "Ban fixture" })).json();
  expect(
    (
      await act(admin, user, {
        action: "ban",
        reason: "Acceptance policy violation",
        expiresInDays: 1,
      })
    ).status,
  ).toBe(200);
  expect((await api(user, "entitlement")).status).toBe(401);
  expect(
    (
      await api(user, "credits/consume", "POST", undefined, {
        Authorization: `Bearer ${key.key}`,
        "Idempotency-Key": crypto.randomUUID(),
      })
    ).status,
  ).toBe(401);
  const detail = await (await api(admin, `admin/users/${user.userId}`)).json();
  expect(detail.user.banned).toBe(true);
  expect(detail.user.banReason).toBe("Acceptance policy violation");
  expect(detail.user.banExpires).toBeGreaterThan(Date.now());
  expect((await (await api(admin, `admin/users?q=${user.userId}`)).json()).users).toHaveLength(0);
  const search = await (
    await api(admin, `admin/users?q=${encodeURIComponent(detail.user.email)}&status=banned`)
  ).json();
  expect(search.users.map((u: { id: string }) => u.id)).toContain(user.userId);
  expect((await act(admin, user, { action: "unban" })).status).toBe(200);
  expect((await (await api(admin, `admin/users/${user.userId}`)).json()).user.banned).toBe(false);
  for (const action of [{ action: "set-role", role: "admin" }, { action: "revoke-sessions" }]) {
    const target = await register();
    expect((await act(admin, target, action)).status).toBe(200);
    expect((await api(target, "entitlement")).status).toBe(401);
    expect(
      (await sql(`SELECT count(*) AS n FROM session WHERE user_id='${target.userId}'`))[0].n,
    ).toBe(0);
  }
});

test("self-lockout is denied and concurrent reciprocal demotions leave an active administrator", async () => {
  const a = await administrator(),
    b = await administrator();
  for (const body of [
    { action: "set-role", role: "user" },
    { action: "ban", reason: "Fixture", expiresInDays: null },
    { action: "revoke-sessions" },
    { action: "unban" },
  ])
    expect((await act(a, a, body)).status).toBe(409);
  const results = await Promise.all([
    act(a, b, { action: "set-role", role: "user" }),
    act(b, a, { action: "set-role", role: "user" }),
  ]);
  expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  expect([403, 409]).toContain(results.find((r) => r.status !== 200)!.status);
  const rows = await sql(`SELECT id,role FROM "user" WHERE id IN ('${a.userId}','${b.userId}')`);
  expect(rows.filter((row) => row.role === "admin")).toHaveLength(1);
  const survivor = rows.find((row) => row.role === "admin")!.id === a.userId ? a : b;
  expect((await api(survivor, "admin/users")).status).toBe(200);
});
