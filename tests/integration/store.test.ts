import { expect, test } from "vitest";
import { api, origin, register } from "./helpers";

test("both stores preserve API key ownership, revocation, notification reads and public capture idempotency", async () => {
  const owner = await register();
  const other = await register();
  const created = await api(owner, "keys", "POST", { name: "Store contract" });
  expect(created.status).toBe(201);
  const key = await created.json();
  expect(Number.isSafeInteger(key.createdAt)).toBe(true);
  const keys = await api(owner, "keys").then((r) => r.json());
  expect(keys.keys).toHaveLength(1);
  expect(keys.keys[0]).not.toHaveProperty("keyHash");
  expect((await api(other, `keys/${key.id}`, "DELETE")).status).toBe(404);
  expect(
    (
      await fetch(`${origin}/api/credits/consume`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key.key}` },
      })
    ).status,
  ).toBe(200);
  expect((await api(owner, "usage").then((r) => r.json())).events).toHaveLength(1);
  expect((await api(owner, `keys/${key.id}`, "DELETE")).status).toBe(200);
  expect(
    (
      await fetch(`${origin}/api/credits/consume`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key.key}` },
      })
    ).status,
  ).toBe(401);

  const notifications = await api(owner, "notifications").then((r) => r.json());
  expect(notifications.notifications.length).toBeGreaterThan(0);
  const notification = notifications.notifications[0];
  expect(Number.isSafeInteger(notification.createdAt)).toBe(true);
  expect((await api(other, `notifications/${notification.id}/read`, "POST")).status).toBe(404);
  expect((await api(owner, `notifications/${notification.id}/read`, "POST")).status).toBe(200);
  expect((await api(owner, "notifications/read-all", "POST")).status).toBe(200);
  expect((await api(owner, "notifications").then((r) => r.json())).unreadCount).toBe(0);

  const email = `capture-${crypto.randomUUID()}@example.test`;
  const capture = (path: string) =>
    fetch(`${origin}/api/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": crypto.randomUUID() },
      body: JSON.stringify({ email }),
    });
  const joined = await Promise.all(Array.from({ length: 4 }, () => capture("waitlist")));
  expect(joined.filter((r) => r.status === 201)).toHaveLength(1);
  expect(joined.every((r) => r.ok)).toBe(true);
  expect(
    (await Promise.all(Array.from({ length: 4 }, () => capture("newsletter/subscribe")))).every(
      (r) => r.ok,
    ),
  ).toBe(true);
  expect((await capture("newsletter/unsubscribe")).ok).toBe(true);
  expect((await capture("newsletter/subscribe")).ok).toBe(true);
});
