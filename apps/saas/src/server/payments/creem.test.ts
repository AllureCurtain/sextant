import { createHmac } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";

const env = vi.hoisted(() => ({
  APP_ENV: "test",
  PAYMENT_PROVIDER: "creem",
  CREEM_MODE: "test",
  CREEM_API_KEY: "creem_test_fixture_key",
  CREEM_WEBHOOK_SECRET: "creem_whsec_fixture_secret",
  PUBLIC_SITE_URL: "https://app.example.test",
}));

vi.mock("../env", () => ({ getEnv: () => env }));

import { creemProvider } from "./creem";
import { billingConfigured, billingMode, creemConfigured } from "./config";

function signPayload(payload: unknown, secret = env.CREEM_WEBHOOK_SECRET): Request {
  const raw = JSON.stringify(payload);
  const sig = createHmac("sha256", secret).update(raw).digest("hex");
  return new Request("https://app.example.test/api/webhooks/creem", {
    method: "POST",
    headers: { "content-type": "application/json", "creem-signature": sig },
    body: raw,
  });
}

beforeEach(() => {
  env.PAYMENT_PROVIDER = "creem";
  env.CREEM_MODE = "test";
  env.CREEM_API_KEY = "creem_test_fixture_key";
  env.CREEM_WEBHOOK_SECRET = "creem_whsec_fixture_secret";
});

test("creem configuration validates matched mode keys and webhook secret", () => {
  expect(creemConfigured(env)).toBe(true);
  expect(billingConfigured(env)).toBe(true);
  expect(billingMode(env)).toBe("test");
  expect(creemConfigured({ ...env, CREEM_API_KEY: "creem_live_mismatch" })).toBe(false);
  expect(creemConfigured({ ...env, CREEM_WEBHOOK_SECRET: "short" })).toBe(false);
});

test("creem webhook normalizes one-time checkout completion and refund reconciliation", async () => {
  const checkoutEvent = await creemProvider.handleWebhook(
    signPayload({
      id: "evt_creem_1",
      eventType: "checkout.completed",
      created_at: 1765000000000,
      object: {
        id: "ch_creem_1",
        mode: "test",
        request_id: "ord_123",
        customer: { id: "cust_creem_99" },
        product: { id: "prod_pack_1" },
        order: { id: "ord_remote_1", transaction: "tx_creem_55", amount: 900, currency: "USD" },
        metadata: {
          orderId: "ord_123",
          userId: "user_1",
          application: "sextant",
          origin: "https://app.example.test",
        },
      },
    }),
  );
  expect(checkoutEvent).toMatchObject({
    id: "evt_creem_1",
    action: "checkout",
    orderId: "ord_123",
    userId: "user_1",
    customerId: "cust_creem_99",
    priceId: "prod_pack_1",
    mode: "payment",
    status: "paid",
    amountCents: 900,
    currency: "usd",
    settlement: { paymentIntentId: "tx_creem_55", amountCents: 900 },
  });

  const refundEvent = await creemProvider.handleWebhook(
    signPayload({
      id: "evt_creem_refund",
      eventType: "refund.created",
      object: {
        id: "ref_1",
        mode: "test",
        refund_amount: 900,
        refund_currency: "USD",
        customer: { id: "cust_creem_99" },
        transaction: { id: "tx_creem_55", amount_paid: 900, currency: "USD" },
      },
    }),
  );
  expect(refundEvent).toMatchObject({
    action: "refund",
    paymentIntentId: "tx_creem_55",
    amountCents: 900,
    refundedCents: 900,
    currency: "usd",
    incrementalRefund: true,
  });

  const cumulativeRefundEvent = await creemProvider.handleWebhook(
    signPayload({
      id: "evt_creem_refund_cumulative",
      eventType: "refund.created",
      object: {
        id: "ref_2",
        mode: "test",
        refund_amount: 300,
        refund_currency: "USD",
        customer: { id: "cust_creem_99" },
        transaction: {
          id: "tx_creem_55",
          amount_paid: 900,
          refunded_amount: 700,
          currency: "USD",
        },
      },
    }),
  );
  expect(cumulativeRefundEvent).toMatchObject({
    action: "refund",
    paymentIntentId: "tx_creem_55",
    amountCents: 900,
    refundedCents: 700,
    currency: "usd",
  });
  expect(
    cumulativeRefundEvent.action === "refund" ? cumulativeRefundEvent.incrementalRefund : undefined,
  ).toBeUndefined();
});

test("creem webhook accepts comma-separated rotated secrets and subscription checkout events", async () => {
  env.CREEM_WEBHOOK_SECRET = "creem_whsec_current_secret,creem_whsec_previous_secret";
  const rotatedEvent = await creemProvider.handleWebhook(
    signPayload(
      {
        id: "evt_creem_rotated",
        eventType: "checkout.completed",
        created_at: 1765000000000,
        object: {
          id: "ch_creem_sub_1",
          mode: "test",
          request_id: "ord_sub_1",
          customer: { id: "cust_creem_sub" },
          product: { id: "prod_pro_monthly" },
          subscription: { id: "sub_creem_1" },
          order: { id: "ord_remote_sub", type: "recurring", amount: 1900, currency: "USD" },
          metadata: {
            orderId: "ord_sub_1",
            userId: "user_1",
            application: "sextant",
            origin: "https://app.example.test",
          },
        },
      },
      "creem_whsec_previous_secret",
    ),
  );
  expect(rotatedEvent).toMatchObject({
    id: "evt_creem_rotated",
    action: "checkout",
    orderId: "ord_sub_1",
    mode: "subscription",
    subscriptionId: "sub_creem_1",
    status: "paid",
  });
});

test("creem webhook rejects forged signatures and mismatched mode payloads", async () => {
  await expect(
    creemProvider.handleWebhook(
      signPayload({ id: "evt_bad", eventType: "checkout.completed", object: {} }, "wrong_secret"),
    ),
  ).rejects.toThrow("invalid webhook signature");

  await expect(
    creemProvider.handleWebhook(
      signPayload({
        id: "evt_mode_mismatch",
        eventType: "checkout.completed",
        object: { mode: "live" },
      }),
    ),
  ).rejects.toThrow("invalid webhook signature");
});
