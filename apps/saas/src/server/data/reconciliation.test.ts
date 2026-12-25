import { expect, test, vi } from "vitest";
import type { OrderRecord } from "./contracts";
import { applyReconciliation } from "./reconciliation";

test("applyReconciliation promotes creem_pending customer ID on first webhook and reconciles follow-up refund", async () => {
  let storedOrder: OrderRecord = {
    id: "ord_1",
    userId: "user_1",
    requestKey: "req_1",
    productCode: "credit-pack",
    productName: "100 Credit Pack",
    planId: null,
    interval: null,
    amountCents: 900,
    currency: "usd",
    mode: "payment",
    credits: 100,
    stripePriceId: "prod_pack_100",
    status: "pending",
    customerId: "creem_pending_user_1",
    checkoutSessionId: "ch_creem_1",
    checkoutUrl: "https://checkout.creem.io/ch_creem_1",
    subscriptionId: null,
    initialSettlementKey: null,
    checkoutExpiresAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const grants: number[] = [];
  const refunds: number[] = [];
  const promotions: string[] = [];

  const store = {
    findOrder: vi.fn(async () => storedOrder),
    findPayment: vi.fn(async () => ({
      id: "creem_tx:tx_99",
      orderId: "ord_1",
      amountCents: 900,
      credits: 100,
      refundedCents: 0,
      reversedCredits: 0,
    })),
    hasCustomer: vi.fn(async () => true),
    ensureCredits: vi.fn(async () => undefined),
    promoteCustomer: vi.fn(async (_order, nextCustomerId: string) => {
      promotions.push(nextCustomerId);
      storedOrder = { ...storedOrder, customerId: nextCustomerId };
    }),
    checkout: vi.fn(async () => undefined),
    grant: vi.fn(async (row) => {
      grants.push(row.credits);
    }),
    refund: vi.fn(async (_pid, _amt, _cr, refundedCents: number) => {
      refunds.push(refundedCents);
    }),
    subscription: vi.fn(async () => undefined),
    failOrder: vi.fn(async () => undefined),
    finish: vi.fn(async () => true),
  };

  await applyReconciliation(
    {
      id: "evt_1",
      type: "checkout.completed",
      created: 2000,
      action: "checkout",
      orderId: "ord_1",
      userId: "user_1",
      customerId: "cust_creem_real_42",
      sessionId: "ch_creem_1",
      priceId: "prod_pack_100",
      quantity: 1,
      mode: "payment",
      amountCents: 900,
      currency: "usd",
      status: "paid",
      subscriptionId: null,
      settlement: {
        id: "creem_tx:tx_99",
        paymentIntentId: "tx_99",
        amountCents: 900,
        currency: "usd",
        refundedCents: 0,
      },
    },
    "req_id_1",
    store,
  );

  expect(promotions).toEqual(["cust_creem_real_42"]);
  expect(grants).toEqual([100]);
  expect(storedOrder.customerId).toBe("cust_creem_real_42");

  // Follow-up refund webhook from Creem uses the real customerId ("cust_creem_real_42")
  await applyReconciliation(
    {
      id: "evt_2",
      type: "refund.created",
      created: 3000,
      action: "refund",
      paymentIntentId: "tx_99",
      customerId: "cust_creem_real_42",
      amountCents: 900,
      currency: "usd",
      refundedCents: 450,
    },
    "req_id_2",
    store,
  );
  expect(refunds).toEqual([450]);
});

test("applyReconciliation promotes alipay_pending customer ID and reconciles refunds without customerId field", async () => {
  let storedOrder: OrderRecord = {
    id: "ord_ali_1",
    userId: "user_ali_1",
    requestKey: "req_ali_1",
    productCode: "credit-pack",
    productName: "100 Credit Pack",
    planId: null,
    interval: null,
    amountCents: 2900,
    currency: "cny",
    mode: "payment",
    credits: 100,
    stripePriceId: "alipay_direct_credit-pack",
    status: "pending",
    customerId: "alipay_pending_user_ali_1",
    checkoutSessionId: "ord_ali_1",
    checkoutUrl: "https://openapi-sandbox.dl.alipaydev.com/gateway.do?...",
    subscriptionId: null,
    initialSettlementKey: null,
    checkoutExpiresAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const promotions: string[] = [];
  const refunds: number[] = [];

  const store = {
    findOrder: vi.fn(async () => storedOrder),
    findPayment: vi.fn(async () => ({
      id: "alipay_tx:trade_1",
      orderId: "ord_ali_1",
      amountCents: 2900,
      credits: 100,
      refundedCents: 0,
      reversedCredits: 0,
    })),
    hasCustomer: vi.fn(async () => true),
    ensureCredits: vi.fn(async () => undefined),
    promoteCustomer: vi.fn(async (_order, nextCustomerId: string) => {
      promotions.push(nextCustomerId);
      storedOrder = { ...storedOrder, customerId: nextCustomerId };
    }),
    checkout: vi.fn(async () => undefined),
    grant: vi.fn(async () => undefined),
    refund: vi.fn(async (_pid, _amt, _cr, refundedCents: number) => {
      refunds.push(refundedCents);
    }),
    subscription: vi.fn(async () => undefined),
    failOrder: vi.fn(async () => undefined),
    finish: vi.fn(async () => true),
  };

  await applyReconciliation(
    {
      id: "notify_1",
      type: "payment.succeeded",
      created: 2000,
      action: "checkout",
      orderId: "ord_ali_1",
      userId: "user_ali_1",
      customerId: "buyer_open_id_88",
      sessionId: "ord_ali_1",
      priceId: "alipay_direct_credit-pack",
      quantity: 1,
      mode: "payment",
      amountCents: 2900,
      currency: "cny",
      status: "paid",
      subscriptionId: null,
      settlement: {
        id: "alipay_tx:trade_1",
        paymentIntentId: "trade_1",
        amountCents: 2900,
        currency: "cny",
        refundedCents: 0,
      },
    },
    "req_ali_1",
    store,
  );

  expect(promotions).toEqual(["buyer_open_id_88"]);

  // WeChat Pay / Alipay refund webhooks may omit customerId; paymentIntentId ownership resolves the order.
  await applyReconciliation(
    {
      id: "notify_refund_1",
      type: "refund.succeeded",
      created: 3000,
      action: "refund",
      paymentIntentId: "trade_1",
      customerId: "",
      amountCents: 2900,
      currency: "cny",
      refundedCents: 1450,
    },
    "req_ali_2",
    store,
  );

  expect(refunds).toEqual([1450]);
});

test("applyReconciliation accumulates consecutive incremental partial refunds, caps at payment total, and rejects invalid amounts", async () => {
  const storedOrder: OrderRecord = {
    id: "ord_inc_1",
    userId: "user_inc_1",
    requestKey: "req_inc_1",
    productCode: "credit-pack",
    productName: "100 Credit Pack",
    planId: null,
    interval: null,
    amountCents: 1000,
    currency: "cny",
    mode: "payment",
    credits: 100,
    stripePriceId: "wechat_direct_credit-pack",
    status: "paid",
    customerId: "openid_inc_1",
    checkoutSessionId: "ord_inc_1",
    checkoutUrl: "https://pay.example.test/wechat-qr",
    subscriptionId: null,
    initialSettlementKey: "wechat_tx:tx_inc_1",
    checkoutExpiresAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };

  let currentRefundedCents = 0;
  const recordedTargets: number[] = [];

  const store = {
    findOrder: vi.fn(async () => storedOrder),
    findPayment: vi.fn(async () => ({
      id: "wechat_tx:tx_inc_1",
      orderId: "ord_inc_1",
      amountCents: 1000,
      credits: 100,
      refundedCents: currentRefundedCents,
      reversedCredits: 0,
    })),
    hasCustomer: vi.fn(async () => true),
    ensureCredits: vi.fn(async () => undefined),
    checkout: vi.fn(async () => undefined),
    grant: vi.fn(async () => undefined),
    refund: vi.fn(async (_pid, _amt, _cr, targetRefundedCents: number) => {
      recordedTargets.push(targetRefundedCents);
      currentRefundedCents = targetRefundedCents;
    }),
    subscription: vi.fn(async () => undefined),
    failOrder: vi.fn(async () => undefined),
    finish: vi.fn(async () => true),
  };

  // First incremental partial refund: 600 of 1000 cents
  await applyReconciliation(
    {
      id: "evt_inc_ref_1",
      type: "refund.succeeded",
      created: 2000,
      action: "refund",
      paymentIntentId: "tx_inc_1",
      customerId: "",
      amountCents: 1000,
      currency: "cny",
      refundedCents: 600,
      incrementalRefund: true,
    },
    "req_inc_ref_1",
    store,
  );

  // Second incremental partial refund: 400 cents (<= first refund) accumulates to 1000
  await applyReconciliation(
    {
      id: "evt_inc_ref_2",
      type: "refund.succeeded",
      created: 3000,
      action: "refund",
      paymentIntentId: "tx_inc_1",
      customerId: "",
      amountCents: 1000,
      currency: "cny",
      refundedCents: 400,
      incrementalRefund: true,
    },
    "req_inc_ref_2",
    store,
  );

  // Extra incremental refund caps cleanly at payment.amountCents (1000)
  await applyReconciliation(
    {
      id: "evt_inc_ref_3",
      type: "refund.succeeded",
      created: 4000,
      action: "refund",
      paymentIntentId: "tx_inc_1",
      customerId: "",
      amountCents: 1000,
      currency: "cny",
      refundedCents: 250,
      incrementalRefund: true,
    },
    "req_inc_ref_3",
    store,
  );

  expect(recordedTargets).toEqual([600, 1000, 1000]);

  // Negative or non-integer refund amounts are rejected
  await expect(
    applyReconciliation(
      {
        id: "evt_inc_ref_bad_neg",
        type: "refund.succeeded",
        created: 5000,
        action: "refund",
        paymentIntentId: "tx_inc_1",
        customerId: "",
        amountCents: 1000,
        currency: "cny",
        refundedCents: -50,
        incrementalRefund: true,
      },
      "req_inc_ref_4",
      store,
    ),
  ).rejects.toThrow("Refund ownership or amount mismatch");

  await expect(
    applyReconciliation(
      {
        id: "evt_inc_ref_bad_float",
        type: "refund.succeeded",
        created: 6000,
        action: "refund",
        paymentIntentId: "tx_inc_1",
        customerId: "",
        amountCents: 1000,
        currency: "cny",
        refundedCents: 12.5,
        incrementalRefund: true,
      },
      "req_inc_ref_5",
      store,
    ),
  ).rejects.toThrow("Refund ownership or amount mismatch");
});
