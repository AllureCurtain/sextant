import { expect, test } from "vitest";
import { api, balance, checkout, emit, origin, provider, register, sql } from "./helpers";
const control = async (mode: string) =>
  fetch("http://127.0.0.1:3404/control", { method: "POST", body: JSON.stringify({ mode }) });
const messages = async () =>
  (await fetch("http://127.0.0.1:3404/messages").then((r) => r.json())).messages as {
    content: string;
  }[];
const alerts = async (orderId: string) =>
  sql(
    `SELECT a.* FROM payment_alert a JOIN settled_payment p ON p.id=a.id WHERE p.order_id='${orderId}'`,
  );
const maintain = async () => {
  expect(
    (await fetch(`${origin}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent("*/5 * * * *")}`))
      .status,
  ).toBe(200);
};
async function eventually(check: () => Promise<boolean>) {
  for (let i = 0; i < 50; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Alert did not settle");
}

test("new payment alerts persist atomically and duplicate events send one team message", async () => {
  const account = await register(),
    order = await checkout(account);
  expect(await alerts(order.orderId)).toHaveLength(0);
  await provider(`complete/${order.sessionId}`, { deliver: false });
  const delivered = await Promise.all(
    Array.from({ length: 4 }, () => emit("checkout.session.completed", order.sessionId)),
  );
  expect(delivered.every((r) => r.status === 200)).toBe(true);
  await eventually(async () => (await alerts(order.orderId))[0]?.status === "sent");
  const [row] = await alerts(order.orderId);
  expect(row.amount_cents).toBe(900);
  expect(row.attempts).toBe(1);
  expect((await messages()).filter((m) => m.content.includes(row.id as string))).toHaveLength(1);
  expect((await balance(account)).credits).toBe(110);
  expect((await api(account, "admin/payment-alerts")).status).toBe(403);
  expect(
    (
      await api(account, "admin/payment-alerts/retry", "POST", {
        id: row.id,
        acknowledgeDuplicateRisk: true,
      })
    ).status,
  ).toBe(403);
});

test("a definite throttle recovers through scheduled work without changing paid credits", async () => {
  const account = await register(),
    order = await checkout(account);
  await control("limited");
  try {
    expect((await provider(`complete/${order.sessionId}`, {})).receipts.status).toBe(200);
    await eventually(async () => {
      const [r] = await alerts(order.orderId);
      return r?.status === "pending" && r.error === "rate_limited";
    });
  } finally {
    await control("success");
  }
  const [row] = await alerts(order.orderId);
  await sql(`UPDATE payment_alert SET available_at=0 WHERE id='${row.id}'`);
  await maintain();
  await eventually(async () => (await alerts(order.orderId))[0]?.status === "sent");
  expect((await alerts(order.orderId))[0].attempts).toBe(2);
  expect((await balance(account)).credits).toBe(110);
});

test("uncertain delivery stops until an authorized operator acknowledges replay risk", async () => {
  const account = await register(),
    order = await checkout(account);
  await control("ambiguous");
  try {
    await provider(`complete/${order.sessionId}`, {});
    await eventually(async () => (await alerts(order.orderId))[0]?.status === "failed");
  } finally {
    await control("success");
  }
  const [row] = await alerts(order.orderId);
  expect(row.error).toBe("ambiguous");
  await maintain();
  expect((await alerts(order.orderId))[0].attempts).toBe(1);
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  expect(
    (
      await api(
        account,
        "admin/payment-alerts/retry",
        "POST",
        {
          id: row.id,
          acknowledgeDuplicateRisk: true,
        },
        { Origin: "https://other.example.test" },
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await api(account, "admin/payment-alerts/retry", "POST", {
        id: row.id,
        acknowledgeDuplicateRisk: true,
        padding: "x".repeat(4096),
      })
    ).status,
  ).toBe(413);
  const listing = await (await api(account, "admin/payment-alerts")).json();
  const entry = listing.entries.find((r: { id: string }) => r.id === row.id);
  expect(entry.error).toBe("ambiguous");
  expect(entry).not.toHaveProperty("target");
  expect((await api(account, "admin/payment-alerts/retry", "POST", { id: row.id })).status).toBe(
    400,
  );
  expect(
    (
      await api(account, "admin/payment-alerts/retry", "POST", {
        id: row.id,
        acknowledgeDuplicateRisk: true,
      })
    ).status,
  ).toBe(200);
  await eventually(async () => (await alerts(order.orderId))[0]?.status === "sent");
  expect((await messages()).filter((m) => m.content.includes(row.id as string))).toHaveLength(1);
});

test("stale leases and changed destinations require reconciliation instead of automatic delivery", async () => {
  const account = await register(),
    order = await checkout(account);
  await provider(`complete/${order.sessionId}`, {});
  await eventually(async () => (await alerts(order.orderId))[0]?.status === "sent");
  const [row] = await alerts(order.orderId);
  await sql(
    `UPDATE payment_alert SET status='processing',lease='stale',lease_until=0 WHERE id='${row.id}'`,
  );
  await maintain();
  expect((await alerts(order.orderId))[0]).toMatchObject({
    status: "failed",
    error: "interrupted",
  });
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  await sql(`UPDATE payment_alert SET target='changed' WHERE id='${row.id}'`);
  expect(
    (
      await api(account, "admin/payment-alerts/retry", "POST", {
        id: row.id,
        acknowledgeDuplicateRisk: true,
      })
    ).status,
  ).toBe(409);
  expect((await messages()).filter((m) => m.content.includes(row.id as string))).toHaveLength(1);
});
