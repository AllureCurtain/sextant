import { expect, test } from "vitest";
import { api, checkout, emit, origin, provider, register, sql } from "./helpers";
const enabled = process.env.SEXTANT_GROWTH_TEST === "true";
const receiver = "http://127.0.0.1:3405";
const events = async (userId: string) =>
  (await fetch(receiver + "/_events").then((r) => r.json())).events.filter(
    (e: { distinct_id: string }) => e.distinct_id === `user:${userId}`,
  );

test.skipIf(!enabled)(
  "consent gates signup, successful use, checkout and verified payment including zero credits",
  async () => {
    const id = crypto.randomUUID();
    const Cookie = `sextant_growth=${encodeURIComponent(JSON.stringify({ granted: true, id, at: Date.now(), campaign: "guide-one" }))}`;
    const account = await register({ Cookie });
    await expect
      .poll(async () => (await events(account.userId)).map((e: { event: string }) => e.event), {
        timeout: 7000,
      })
      .toContain("user.signed_up");
    expect(await api(account, "analytics/preferences").then((r) => r.json())).toMatchObject({
      granted: true,
      campaign: "guide-one",
    });
    const generation = await api(
      account,
      "ai/tasks",
      "POST",
      { kind: "summarize", text: "Useful source for a controlled test" },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    expect(generation.status).toBe(202);
    await expect
      .poll(async () => (await events(account.userId)).map((e: { event: string }) => e.event), {
        timeout: 15000,
      })
      .toContain("product.activated");
    const order = await checkout(account, "pro");
    // A persisted zero-credit subscription snapshot must still emit settled revenue.
    await sql(`UPDATE billing_order SET credits=0 WHERE id='${order.orderId}'`);
    await emit("checkout.session.completed", order.sessionId);
    expect(
      (await events(account.userId)).filter(
        (e: { event: string }) => e.event === "payment.succeeded",
      ),
    ).toHaveLength(0);
    const paid = await provider(`complete/${order.sessionId}`, { deliver: false });
    await emit("invoice.paid", paid.invoiceId);
    await Promise.all(
      Array.from({ length: 3 }, () => emit("invoice.payment_succeeded", paid.invoiceId)),
    );
    await expect
      .poll(
        async () =>
          (await events(account.userId)).filter(
            (e: { event: string }) => e.event === "payment.succeeded",
          ).length,
      )
      .toBe(1);
    const receipt = await fetch(receiver + "/_events").then((r) => r.json());
    expect(
      receipt.deliveries.filter(
        (e: { distinct_id: string; event: string }) =>
          e.distinct_id === `user:${account.userId}` && e.event === "payment.succeeded",
      ),
    ).toHaveLength(1);
    const received = await events(account.userId);
    expect(received.map((e: { event: string }) => e.event)).toEqual(
      expect.arrayContaining([
        "$identify",
        "user.signed_up",
        "product.activated",
        "checkout.started",
        "payment.succeeded",
      ]),
    );
    expect(JSON.stringify(received)).not.toMatch(/Acceptance User|@example|Useful source|password/);
    expect((await api(account, "analytics/preferences", "POST", { granted: false })).status).toBe(
      200,
    );
    const count = (await events(account.userId)).length;
    await provider(`renew/${paid.subscriptionId}`, {});
    expect((await events(account.userId)).length).toBe(count);
    expect(await api(account, "analytics/preferences").then((r) => r.json())).toMatchObject({
      granted: false,
      campaign: null,
    });
  },
  30000,
);

test.skipIf(!enabled)(
  "invalid origins are rejected; handoff is audience-bound and does not grant consent",
  async () => {
    const create = await fetch(origin + "/api/analytics/handoff", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:4322" },
      body: JSON.stringify({
        action: "create",
        anonymousId: crypto.randomUUID(),
        campaign: "guide-one",
      }),
    });
    expect(create.status).toBe(200);
    const { token } = await create.json();
    const redeem = await fetch(origin + "/api/analytics/handoff", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ action: "redeem", token }),
    });
    expect(redeem.status).toBe(200);
    expect(await redeem.json()).toMatchObject({ campaign: "guide-one" });
    const account = await register();
    expect(await api(account, "analytics/preferences").then((r) => r.json())).toMatchObject({
      granted: false,
    });
    expect(
      (
        await api(
          account,
          "analytics/preferences",
          "POST",
          { granted: true },
          { Origin: "https://other.example.org" },
        )
      ).status,
    ).toBe(403);
    expect((await api(account, "analytics/preferences", "POST", { granted: true })).status).toBe(
      200,
    );
    await fetch(receiver + "/_fail");
    try {
      const result = await checkout(account);
      expect(result.orderId).toBeTruthy();
    } finally {
      await fetch(receiver + "/_recover");
    }
  },
);
