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
