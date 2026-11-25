import { expect, test } from "vitest";
import { balance, checkout, emit, provider, register, sql } from "./helpers";

test.skipIf(!process.env.SEXTANT_PAYMENT_ALERT_CONFIG)(
  "disabled or incomplete alert configuration cannot block or backfill a settlement",
  async () => {
    const account = await register(),
      order = await checkout(account);
    await provider(`complete/${order.sessionId}`, {});
    expect((await balance(account)).credits).toBe(110);
    expect(
      await sql(
        `SELECT a.id FROM payment_alert a JOIN settled_payment p ON p.id=a.id WHERE p.order_id='${order.orderId}'`,
      ),
    ).toEqual([]);
    expect((await emit("checkout.session.completed", order.sessionId)).status).toBe(200);
    expect((await balance(account)).credits).toBe(110);
    expect(
      await sql(
        `SELECT a.id FROM payment_alert a JOIN settled_payment p ON p.id=a.id WHERE p.order_id='${order.orderId}'`,
      ),
    ).toEqual([]);
    const messages = await fetch("http://127.0.0.1:3404/messages").then((r) => r.json());
    expect(messages.messages).toHaveLength(0);
  },
);
