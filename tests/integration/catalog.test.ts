import { expect, test } from "vitest";
import { api, balance, checkout, emit, provider, register, sql } from "./helpers";

test("yearly subscription snapshots terms, renews exactly once and applies the configured plan", async () => {
  const account = await register();
  const list = await api(account, "products").then((r) => r.json());
  expect(list.products.find((p: { code: string }) => p.code === "pro-yearly")).toMatchObject({
    interval: "year",
    planId: "pro",
    available: true,
    credits: 12000,
  });
  const order = await checkout(account, "pro-yearly");
  const paid = await provider(`complete/${order.sessionId}`, { deliver: false });
  expect((await emit("invoice.paid", paid.invoiceId)).status).toBe(200);
  expect(await balance(account)).toMatchObject({
    plan: "pro",
    credits: 12010,
    limits: { apiKeys: 10 },
  });
  const snapshot = await api(account, `orders/${order.orderId}`).then((r) => r.json());
  expect(snapshot.order).toMatchObject({
    interval: "year",
    planId: "pro",
    credits: 12000,
    amountCents: 19000,
  });
  const renewal = await provider(`renew/${paid.subscriptionId}`, { deliver: false });
  expect((await emit("invoice.paid", renewal.invoiceId)).status).toBe(200);
  expect((await emit("invoice.payment_succeeded", renewal.invoiceId)).status).toBe(200);
  expect((await balance(account)).credits).toBe(24010);
  await provider(`subscription/${paid.subscriptionId}`, { status: "canceled" });
  await emit("customer.subscription.deleted", paid.subscriptionId);
  expect(await balance(account)).toMatchObject({
    plan: null,
    credits: 24010,
    limits: { apiKeys: 2 },
  });
});

test("retired database catalog entries cannot authorize checkout or rewrite recorded purchases", async () => {
  const account = await register();
  const order = await checkout(account);
  await sql(`UPDATE product SET credits=9999,amount_cents=1 WHERE code='credit-pack'`);
  await provider(`complete/${order.sessionId}`, { deliver: true });
  expect((await balance(account)).credits).toBe(110);
  const snapshot = await api(account, `orders/${order.orderId}`).then((r) => r.json());
  expect(snapshot.order).toMatchObject({
    credits: 100,
    amountCents: 900,
    planId: null,
    interval: null,
  });
  await sql(`INSERT INTO product (code,name,amount_cents,currency,mode,credits,stripe_price_id)
    VALUES ('retired-fixture','Retired',1,'usd','payment',999,'price_retired')`);
  expect(
    (
      await api(
        account,
        "checkout",
        "POST",
        { productCode: "retired-fixture" },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(400);
  const products = await api(account, "products").then((r) => r.json());
  expect(products.products.some((p: { code: string }) => p.code === "retired-fixture")).toBe(false);
});
