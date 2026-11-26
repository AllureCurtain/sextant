import { expect, test } from "vitest";
import { commerce } from "../../apps/saas/src/config/commerce";
import { capabilities } from "../../packages/site-config/src/index";
import { api, balance, checkout, emit, origin, provider, register, sql } from "./helpers";

const mode = process.env.SEXTANT_CHECKOUT_CONFIG;
test.skipIf(!mode || !capabilities.billing)(
  "payment availability matches direct checkout enforcement and signed fulfillment",
  async () => {
    const configured = mode === "configured";
    expect((await fetch(`${origin}/api/checkout`, { method: "POST" })).status).toBe(401);
    const config = await fetch(`${origin}/api/config`).then((r) => r.json());
    expect(config.stripe).toBe(configured);
    expect(config.paymentMode).toBe(configured ? "test" : null);
    const { products } = await fetch(`${origin}/api/products`).then((r) => r.json());
    expect(products.length).toBe(commerce.products.filter((p) => p.active).length);
    expect(products.every((p: { available: boolean }) => p.available === configured)).toBe(true);
    const ready = await fetch(`${origin}/api/ready`, {
      headers: { Authorization: "Bearer isolated-test-monitor-token-738194720145" },
    });
    expect(ready.status).toBe(200);
    expect((await ready.json()).features.billing).toBe(configured ? "configured" : "unconfigured");
    const account = await register();
    if (!configured) {
      for (const product of products) {
        const response = await api(
          account,
          "checkout",
          "POST",
          { productCode: product.code },
          {
            "Idempotency-Key": crypto.randomUUID(),
          },
        );
        expect(response.status).toBe(503);
        expect(await response.json()).toEqual({
          error: "Checkout unavailable; retry your request",
        });
      }
      expect(await sql(`SELECT id FROM billing_order WHERE user_id='${account.userId}'`)).toEqual(
        [],
      );
      expect((await balance(account)).stripeCustomerId).toBeNull();
      const state = await provider("state");
      expect(state.apiCalls).toBe(0);
      expect(state.customers).toHaveLength(0);
      expect(state.sessions).toHaveLength(0);
      return;
    }
    const product = commerce.products.find((p) => p.active);
    if (!product) return;
    const before = (await balance(account)).credits;
    const order = await checkout(account, product.code);
    const paid = await provider(`complete/${order.sessionId}`, {});
    expect(paid.receipts.status).toBe(200);
    expect((await emit("checkout.session.completed", order.sessionId)).status).toBe(200);
    expect((await balance(account)).credits).toBe(before + product.credits);
    expect((await api(account, `orders/${order.orderId}`).then((r) => r.json())).order.status).toBe(
      "paid",
    );
  },
);
