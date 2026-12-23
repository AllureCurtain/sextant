import { expect, test } from "vitest";
import { api, balance, checkout, emit, entries, origin, provider, register, sql } from "./helpers";

test("server-owned products, idempotent order, signed settlement, duplicate deliveries and user isolation", async () => {
  const account = await register(),
    other = await register();
  const order = await checkout(account);
  expect((await checkout(account, "credit-pack", order.key)).orderId).toBe(order.orderId);
  expect(
    (
      await api(
        account,
        "checkout",
        "POST",
        { productCode: "pro" },
        { "Idempotency-Key": order.key },
      )
    ).status,
  ).toBe(409);
  expect(
    (
      await api(
        account,
        "checkout",
        "POST",
        { priceId: "arbitrary" },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(400);
  expect((await api(other, `orders/${order.orderId}`)).status).toBe(404);
  expect((await api(other, "orders").then((r) => r.json())).orders).toHaveLength(0);
  expect(
    (await fetch(`${origin}/api/webhooks/stripe`, { method: "POST", body: "{}" })).status,
  ).toBe(400);
  expect((await emit("checkout.session.completed", order.sessionId)).status).toBe(200);
  expect((await balance(account)).credits).toBe(10);
  await provider(`complete/${order.sessionId}`, { deliver: false });
  const deliveries = await Promise.all(
    Array.from({ length: 8 }, () => emit("checkout.session.completed", order.sessionId)),
  );
  expect(deliveries.every((delivery) => delivery.status === 200)).toBe(true);
  expect((await balance(account)).credits).toBe(110);
  expect(
    (await entries(account)).entries.filter((entry: { kind: string }) => entry.kind === "purchase"),
  ).toHaveLength(1);
  const paid = await api(account, `orders/${order.orderId}`).then((response) => response.json());
  expect(paid.order).toMatchObject({
    status: "paid",
    amountCents: 900,
    credits: 100,
    productCode: "credit-pack",
  });
  const id = crypto.randomUUID();
  await Promise.all(
    Array.from({ length: 4 }, () =>
      api(account, "credits/consume", "POST", undefined, { "Idempotency-Key": id }),
    ),
  );
  expect((await balance(account)).credits).toBe(109);
  expect((await balance(other)).credits).toBe(10);
  expect((await api(account, "usage").then((r) => r.json())).events).toHaveLength(1);
  const form = new FormData();
  form.set("file", new Blob(["owner-only"]), "ownership.txt");
  const headers = { Cookie: account.headers.Cookie, Origin: origin };
  const file = await fetch(`${origin}/api/files/upload`, {
    method: "POST",
    headers,
    body: form,
  }).then((response) => response.json());
  expect((await api(other, `files/${file.id}/download`)).status).toBe(404);
  expect((await api(other, `files/${file.id}`, "DELETE")).status).toBe(404);
  expect((await api(account, "admin/users")).status).toBe(403);
});

test("Stripe promotions preserve list terms, settle once and reverse on actual receipts", async () => {
  const account = await register();
  const pack = await checkout(account);
  const discounts = [{ promotion_code: "promo_fixture" }];
  const total_details = { amount_discount: 180, amount_tax: 0, amount_shipping: 0 };
  await provider(`patch-session/${pack.sessionId}`, { amount_total: 720 });
  const payment = await provider(`complete/${pack.sessionId}`, { deliver: false });
  const settle = () => emit("checkout.session.completed", pack.sessionId);
  expect((await settle()).status).toBe(500);
  await provider(`patch-session/${pack.sessionId}`, { total_details });
  expect((await settle()).status).toBe(500);
  await provider(`patch-session/${pack.sessionId}`, {
    discounts,
    total_details: { ...total_details, amount_tax: 25 },
  });
  expect((await settle()).status).toBe(500);
  expect((await balance(account)).credits).toBe(10);
  await provider(`patch-session/${pack.sessionId}`, { total_details });
  expect((await settle()).status).toBe(200);
  expect((await settle()).status).toBe(200);
  expect((await balance(account)).credits).toBe(110);
  const order = async () =>
    (await api(account, `orders/${pack.orderId}`).then((r) => r.json())).order;
  expect(await order()).toMatchObject({ amountCents: 900, status: "paid" });
  await provider(`refund/${payment.chargeId}`, { amount: 360 });
  expect((await balance(account)).credits).toBe(60);
  expect((await order()).status).toBe("partially_refunded");
  await provider(`refund/${payment.chargeId}`, { amount: 720 });
  expect((await balance(account)).credits).toBe(10);
  expect((await order()).status).toBe("refunded");
  const pro = await checkout(account, "pro");
  await provider(`patch-session/${pro.sessionId}`, {
    amount_total: 1720,
    total_details,
    discounts,
  });
  const subscription = await provider(`complete/${pro.sessionId}`, {});
  expect(subscription.receipts.status).toBe(200);
  expect((await balance(account)).credits).toBe(1010);
  const renewal = await provider(`renew/${subscription.subscriptionId}`, {});
  expect(renewal.receipt.status).toBe(200);
  await emit("invoice.payment_succeeded", renewal.invoiceId);
  expect((await balance(account)).credits).toBe(2010);
});

test("first paid invoice and renewal grant 1000 once; failure/cancellation/late events reconcile current subscription", async () => {
  const account = await register(),
    order = await checkout(account, "pro");
  const payment = await provider(`complete/${order.sessionId}`, { deliver: false });
  await emit("customer.subscription.created", payment.subscriptionId);
  await emit("checkout.session.completed", order.sessionId);
  expect(await balance(account)).toMatchObject({ credits: 10, plan: null });
  expect((await emit("invoice.paid", payment.invoiceId)).status).toBe(200);
  await Promise.all(
    Array.from({ length: 6 }, () => emit("invoice.payment_succeeded", payment.invoiceId)),
  );
  expect(await balance(account)).toMatchObject({ credits: 1010, plan: "pro" });
  expect(
    (
      await api(
        account,
        "checkout",
        "POST",
        { productCode: "pro" },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(409);
  const renewal = await provider(`renew/${payment.subscriptionId}`, {});
  expect(renewal.receipt.status).toBe(200);
  await emit("invoice.payment_succeeded", renewal.invoiceId);
  expect((await balance(account)).credits).toBe(2010);
  const failed = await provider(`renew/${payment.subscriptionId}`, { fail: true });
  expect(failed.receipt.status).toBe(200);
  expect(await balance(account)).toMatchObject({ credits: 2010, plan: null, status: "past_due" });
  const now = Math.floor(Date.now() / 1000);
  await provider(`subscription/${payment.subscriptionId}`, { status: "canceled" });
  await emit("customer.subscription.deleted", payment.subscriptionId, { created: now + 20 });
  await emit("customer.subscription.updated", payment.subscriptionId, { created: now - 20 });
  await emit("invoice.paid", payment.invoiceId, { created: now - 40 });
  expect(await balance(account)).toMatchObject({ credits: 2010, plan: null, status: "canceled" });
  const ledger = (await entries(account)).entries;
  expect(ledger.filter((entry: { amount: number }) => entry.amount === 1000)).toHaveLength(2);
  expect((await api(account, `orders/${order.orderId}`).then((r) => r.json())).order.status).toBe(
    "paid",
  );
});

test("partial/full refunds, spent-credit debt and subsequent grants reconcile atomically", async () => {
  const account = await register(),
    order = await checkout(account);
  const payment = await provider(`complete/${order.sessionId}`, {});
  await sql(
    `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,action,created_at) VALUES ('spent-${order.orderId}','${account.userId}',-105,'consume','spent-${order.orderId}','refund-fixture',${Date.now()})`,
  );
  expect((await provider(`refund/${payment.chargeId}`, { amount: 450 })).status).toBe(200);
  expect(await balance(account)).toMatchObject({ credits: 0, creditDebt: 45 });
  await Promise.all(
    Array.from({ length: 4 }, () => provider(`refund/${payment.chargeId}`, { amount: 450 })),
  );
  expect(await balance(account)).toMatchObject({ credits: 0, creditDebt: 45 });
  await provider(`refund/${payment.chargeId}`, { amount: 900 });
  expect(await balance(account)).toMatchObject({ credits: 0, creditDebt: 95 });
  const next = await checkout(account);
  await provider(`complete/${next.sessionId}`, {});
  expect(await balance(account)).toMatchObject({ credits: 5, creditDebt: 0 });
  expect((await api(account, `orders/${order.orderId}`).then((r) => r.json())).order.status).toBe(
    "refunded",
  );
  const ledger = (await entries(account)).entries;
  expect(ledger.reduce((sum: number, entry: { amount: number }) => sum + entry.amount, 0)).toBe(5);
});

test("failed batch leaves no payment, grant or event marker; provider retry succeeds exactly once", async () => {
  const account = await register(),
    order = await checkout(account);
  await provider(`complete/${order.sessionId}`, { deliver: false });
  const postgres = process.env.SEXTANT_TEST_DATABASE === "postgres";
  if (postgres)
    await sql(
      `CREATE FUNCTION test_fail_grant_fn() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.order_id='${order.orderId}' AND NEW.kind='purchase' THEN RAISE EXCEPTION 'injected test failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER test_fail_grant BEFORE INSERT ON credit_ledger FOR EACH ROW EXECUTE FUNCTION test_fail_grant_fn()`,
    );
  else
    await sql(
      `CREATE TRIGGER test_fail_grant BEFORE INSERT ON credit_ledger WHEN NEW.order_id='${order.orderId}' AND NEW.kind='purchase' BEGIN SELECT RAISE(ABORT,'injected test failure'); END`,
    );
  const id = `evt_retry_${crypto.randomUUID()}`;
  try {
    expect((await emit("checkout.session.completed", order.sessionId, { id })).status).toBe(500);
    expect((await balance(account)).credits).toBe(10);
    expect(
      await sql(
        `SELECT a.* FROM payment_alert a JOIN settled_payment p ON p.id=a.id WHERE p.order_id='${order.orderId}'`,
      ),
    ).toHaveLength(0);
    expect(await sql(`SELECT * FROM stripe_event WHERE id='${id}'`)).toHaveLength(0);
    expect(
      await sql(`SELECT * FROM settled_payment WHERE order_id='${order.orderId}'`),
    ).toHaveLength(0);
  } finally {
    await sql(
      postgres
        ? "DROP TRIGGER test_fail_grant ON credit_ledger; DROP FUNCTION test_fail_grant_fn()"
        : "DROP TRIGGER test_fail_grant",
    );
  }
  expect((await emit("checkout.session.completed", order.sessionId, { id })).status).toBe(200);
  expect(
    (await emit("checkout.session.completed", order.sessionId, { id })).body.deduplicated,
  ).toBe(true);
  expect((await balance(account)).credits).toBe(110);
});

test("concurrent HTTP debits cannot overspend and each successful debit has one usage/ledger row", async () => {
  const account = await register();
  // Keep the burst below the user abuse ceiling so the database, not the limiter,
  // decides which requests can spend the final two credits.
  await sql(`INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,created_at)
    VALUES ('fixture-${account.userId}','${account.userId}',-8,'fixture','fixture-${account.userId}',${Date.now()})`);
  const responses = await Promise.all(
    Array.from({ length: 6 }, () =>
      api(account, "credits/consume", "POST", undefined, {
        "CF-Connecting-IP": crypto.randomUUID(),
      }),
    ),
  );
  expect(responses.filter((response) => response.status === 200)).toHaveLength(2);
  expect(responses.filter((response) => response.status === 402)).toHaveLength(4);
  expect(await balance(account)).toMatchObject({ credits: 0, creditDebt: 0 });
  expect(
    (await entries(account)).entries.filter((entry: { kind: string }) => entry.kind === "consume"),
  ).toHaveLength(2);
  expect((await api(account, "usage").then((r) => r.json())).events).toHaveLength(2);
});

test("refund before settlement retries; canonical refund is applied with grant and deleted owners stay deleted", async () => {
  const account = await register(),
    order = await checkout(account);
  const payment = await provider(`complete/${order.sessionId}`, { deliver: false });
  const earlyRefund = await provider(`refund/${payment.chargeId}`, { amount: 900 });
  expect(earlyRefund.status).toBe(500);
  expect((await emit("checkout.session.completed", order.sessionId)).status).toBe(200);
  expect(await balance(account)).toMatchObject({ credits: 10, creditDebt: 0 });
  expect(
    (await emit("charge.refunded", payment.chargeId, { id: earlyRefund.event.id })).status,
  ).toBe(200);
  const deleted = await register(),
    abandoned = await checkout(deleted);
  await provider(`complete/${abandoned.sessionId}`, { deliver: false });
  await sql(`DELETE FROM "user" WHERE id='${deleted.userId}'`);
  expect((await emit("checkout.session.completed", abandoned.sessionId)).status).toBe(200);
  expect(await sql(`SELECT * FROM entitlement WHERE user_id='${deleted.userId}'`)).toHaveLength(0);
});

test("mismatched checkout ownership fails closed and the same event can retry after provider correction", async () => {
  const account = await register(),
    order = await checkout(account);
  await provider(`complete/${order.sessionId}`, { deliver: false });
  await provider(`patch-session/${order.sessionId}`, { quantity: 2 });
  const id = `evt_mismatch_${crypto.randomUUID()}`;
  expect((await emit("checkout.session.completed", order.sessionId, { id })).status).toBe(500);
  expect((await balance(account)).credits).toBe(10);
  await provider(`patch-session/${order.sessionId}`, { quantity: 1 });
  expect((await emit("checkout.session.completed", order.sessionId, { id })).status).toBe(200);
});

test("shared sandbox events from another environment cannot grant or poison local orders", async () => {
  const account = await register(),
    order = await checkout(account);
  await provider(`complete/${order.sessionId}`, { deliver: false });
  await provider(`patch-session/${order.sessionId}`, {
    metadata: {
      orderId: order.orderId,
      userId: account.userId,
      application: "sextant",
      origin: "https://another-environment.example",
    },
  });
  expect((await emit("checkout.session.completed", order.sessionId)).status).toBe(200);
  expect((await balance(account)).credits).toBe(10);
  await provider(`patch-session/${order.sessionId}`, {
    customer: "cus_unrelated",
    metadata: { orderId: crypto.randomUUID(), userId: "unrelated" },
  });
  expect((await emit("checkout.session.completed", order.sessionId)).status).toBe(200);
  expect((await balance(account)).credits).toBe(10);
  await provider(`patch-session/${order.sessionId}`, {
    customer: (await balance(account)).stripeCustomerId,
    metadata: { orderId: order.orderId, userId: account.userId, application: "sextant", origin },
  });
  expect((await emit("checkout.session.completed", order.sessionId)).status).toBe(200);
  expect((await balance(account)).credits).toBe(110);
});

test("both Stripe cancellation representations persist without removing paid credits or active Pro", async () => {
  const account = await register(),
    order = await checkout(account, "pro");
  const payment = await provider(`complete/${order.sessionId}`, {});
  const flag = async () =>
    Number(
      (
        await sql(
          `SELECT cancel_at_period_end FROM billing_subscription WHERE id='${payment.subscriptionId}'`,
        )
      )[0].cancel_at_period_end,
    );
  expect(await flag()).toBe(0);
  for (const patch of [
    { cancel_at_period_end: false, cancel_at: Math.floor(Date.now() / 1000) + 86400 },
    { cancel_at_period_end: false, cancel_at: null },
    { cancel_at_period_end: true, cancel_at: null },
  ]) {
    await provider(`subscription/${payment.subscriptionId}`, patch);
    expect((await emit("customer.subscription.updated", payment.subscriptionId)).status).toBe(200);
    expect(await flag()).toBe(Number(Boolean(patch.cancel_at_period_end || patch.cancel_at)));
    expect(await balance(account)).toMatchObject({ credits: 1010, plan: "pro", status: "active" });
  }
});

test("distinct subscription keys resume one pending order and one provider session", async () => {
  const account = await register();
  const orders = await Promise.all(Array.from({ length: 4 }, () => checkout(account, "pro")));
  expect(new Set(orders.map((row) => row.orderId)).size).toBe(1);
  expect(new Set(orders.map((row) => row.sessionId)).size).toBe(1);
  const first = orders[0];
  expect((await checkout(account, "pro", first.key)).orderId).toBe(first.orderId);
  expect((await checkout(account, "pro")).orderId).toBe(first.orderId);
  const oneTime = await checkout(account, "credit-pack");
  expect(oneTime.orderId).not.toBe(first.orderId);
  const sessions = (await provider("state")).sessions.filter(
    (row: { metadata: { userId: string }; mode: string }) =>
      row.metadata.userId === account.userId && row.mode === "subscription",
  );
  expect(sessions).toHaveLength(1);
  const [row] = await sql(`SELECT created_at FROM billing_order WHERE id='${first.orderId}'`);
  expect(sessions[0].expires_at).toBe(Math.floor(Number(row.created_at) / 1000) + 86400);
  expect((await balance(account)).credits).toBe(10);
});

test("interrupted subscription creation resumes the reserved order with a new request key", async () => {
  const account = await register();
  await provider("checkout-failure", { enabled: true });
  try {
    expect(
      (
        await api(
          account,
          "checkout",
          "POST",
          { productCode: "pro" },
          {
            "Idempotency-Key": crypto.randomUUID(),
          },
        )
      ).status,
    ).toBe(503);
  } finally {
    await provider("checkout-failure", { enabled: false });
  }
  const [reserved] = await sql(`SELECT id FROM billing_order WHERE user_id='${account.userId}'`);
  expect((await checkout(account, "pro")).orderId).toBe(reserved.id);
  expect(await sql(`SELECT id FROM billing_order WHERE user_id='${account.userId}'`)).toHaveLength(
    1,
  );
});

test("expired subscription checkout releases its slot; complete checkout waits for settlement", async () => {
  const account = await register();
  const first = await checkout(account, "pro");
  const alias = await checkout(account, "pro");
  await provider(`patch-session/${first.sessionId}`, { status: "expired", url: null });
  const expired = await api(
    account,
    "checkout",
    "POST",
    { productCode: "pro" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(expired.status).toBe(409);
  expect(await expired.json()).toMatchObject({ retryWithNewKey: true });
  const second = await checkout(account, "pro");
  expect(second.orderId).not.toBe(first.orderId);
  for (const key of [first.key, alias.key]) {
    const replay = await api(
      account,
      "checkout",
      "POST",
      { productCode: "pro" },
      { "Idempotency-Key": key },
    );
    expect(replay.status).toBe(409);
    expect(await replay.json()).toMatchObject({ retryWithNewKey: true });
    expect(
      (
        await api(
          account,
          "checkout",
          "POST",
          { productCode: "credit-pack" },
          { "Idempotency-Key": key },
        )
      ).status,
    ).toBe(409);
  }

  await provider(`complete/${second.sessionId}`, { deliver: false });
  const completed = await api(
    account,
    "checkout",
    "POST",
    { productCode: "pro" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(completed.status).toBe(409);
  expect(await completed.json()).toMatchObject({ retryWithNewKey: false });
  expect(
    (await sql(`SELECT status FROM billing_order WHERE id='${second.orderId}'`))[0].status,
  ).toBe("pending");
});

test.each(["unpaid", "paused"])(
  "%s subscriptions deny another recurring checkout",
  async (status) => {
    const account = await register();
    const order = await checkout(account, "pro");
    const payment = await provider(`complete/${order.sessionId}`, {});
    await provider(`subscription/${payment.subscriptionId}`, { status });
    await emit("customer.subscription.updated", payment.subscriptionId);
    expect(
      (
        await api(
          account,
          "checkout",
          "POST",
          { productCode: "pro" },
          {
            "Idempotency-Key": crypto.randomUUID(),
          },
        )
      ).status,
    ).toBe(409);
  },
);

test.each(["expired", "complete"])(
  "aged ambiguous checkout resolves provider %s before releasing its slot",
  async (status) => {
    const account = await register();
    const first = await checkout(account, "pro");
    await provider(`patch-session/${first.sessionId}`, { status, url: null });
    await sql(
      `UPDATE billing_order SET created_at=${Date.now() - 25 * 3600000},checkout_session_id=NULL,checkout_url=NULL,status='creating' WHERE id='${first.orderId}'`,
    );
    expect(
      (
        await api(
          account,
          "checkout",
          "POST",
          { productCode: "pro" },
          {
            "Idempotency-Key": crypto.randomUUID(),
          },
        )
      ).status,
    ).toBe(409);
    expect(
      (await sql(`SELECT status FROM billing_order WHERE id='${first.orderId}'`))[0].status,
    ).toBe(status === "expired" ? "expired" : "creating");
    const sessions = (await provider("state")).sessions.filter(
      (row: { metadata: { userId: string } }) => row.metadata.userId === account.userId,
    );
    expect(sessions).toHaveLength(1);
  },
);

test("an expired reservation with no provider session can start a fresh checkout", async () => {
  const account = await register();
  // A historical order that stopped after customer attachment but before session creation.
  const pack = await checkout(account, "credit-pack");
  const [{ customer_id: customerId }] = await sql(
    `SELECT customer_id FROM billing_order WHERE id='${pack.orderId}'`,
  );
  const id = crypto.randomUUID();
  const key = crypto.randomUUID();
  const created = Date.now() - 25 * 3600000;
  await sql(`INSERT INTO billing_order (id,user_id,request_key,product_code,product_name,amount_cents,currency,mode,credits,stripe_price_id,customer_id,created_at,updated_at)
    VALUES ('${id}','${account.userId}','${key}','pro','Pro',1900,'usd','subscription',1000,'price_test_pro','${customerId}',${created},${created})`);
  await sql(
    `INSERT INTO checkout_request (id,user_id,request_key,order_id) VALUES ('${crypto.randomUUID()}','${account.userId}','${key}','${id}')`,
  );
  expect(
    (await api(account, "checkout", "POST", { productCode: "pro" }, { "Idempotency-Key": key }))
      .status,
  ).toBe(409);
  expect((await checkout(account, "pro")).orderId).not.toBe(id);
});

test("validly signed events from another payment mode have no accounting effects", async () => {
  const account = await register(),
    order = await checkout(account);
  await provider(`complete/${order.sessionId}`, { deliver: false });
  const id = `evt_mixed_${crypto.randomUUID()}`;
  expect(
    (await emit("checkout.session.completed", order.sessionId, { id, livemode: true })).status,
  ).toBe(400);
  expect((await balance(account)).credits).toBe(10);
  expect(await sql(`SELECT * FROM stripe_event WHERE id='${id}'`)).toHaveLength(0);
  expect((await emit("checkout.session.completed", order.sessionId)).status).toBe(200);
  expect((await balance(account)).credits).toBe(110);
});
