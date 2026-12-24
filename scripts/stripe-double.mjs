import { commerce } from "../apps/saas/src/config/commerce.ts";
import { createServer } from "node:http";
import { createHmac, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

export function testPriceId(code) {
  return (
    { pro: "price_test_pro", "credit-pack": "price_test_pack", "pro-yearly": "price_test_yearly" }[
      code
    ] ?? `price_test_${code.replaceAll("-", "_")}`
  );
}
export const TEST_WEBHOOK_SECRET = "whsec_sextant_local_test_only";
export async function startStripeDouble(webhookUrl, directory) {
  const sessions = new Map(),
    customers = new Map(),
    subscriptions = new Map(),
    invoices = new Map(),
    intents = new Map(),
    charges = new Map(),
    idempotency = new Map();
  const deliveries = [];
  let failCheckout = false;
  let apiCalls = 0;
  const identifier = (prefix) => `${prefix}_test_${randomUUID().replaceAll("-", "")}`;
  const prices = Object.fromEntries(
    commerce.products.map((item) => [
      testPriceId(item.code),
      {
        id: testPriceId(item.code),
        unit_amount: item.amountCents,
        currency: item.currency,
        active: item.active,
        livemode: false,
        recurring: item.interval ? { interval: item.interval, interval_count: 1 } : null,
      },
    ]),
  );
  function snapshot() {
    writeFileSync(
      resolve(directory, "stripe-double.json"),
      JSON.stringify(
        {
          sessions: [...sessions.values()],
          subscriptions: [...subscriptions.values()],
          deliveries,
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
  }
  async function deliver(type, objectId, options = {}) {
    const event = {
      id: options.id ?? identifier("evt"),
      type,
      created: options.created ?? Math.floor(Date.now() / 1000),
      livemode: options.livemode ?? false,
      data: { object: { id: objectId } },
    };
    const body = JSON.stringify(event),
      timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", TEST_WEBHOOK_SECRET)
      .update(`${timestamp}.${body}`)
      .digest("hex");
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Stripe-Signature": `t=${timestamp},v1=${signature}`,
      },
      body,
    });
    const receipt = { event, status: response.status, body: await response.json() };
    deliveries.push(receipt);
    snapshot();
    return receipt;
  }
  function makePayment(session, invoiceId) {
    const price = prices[session.priceId];
    const intent = {
      id: identifier("pi"),
      object: "payment_intent",
      status: "succeeded",
      livemode: false,
      currency: price.currency,
      amount_received: session.amount_total,
      customer: session.customer,
      metadata: session.metadata,
    };
    const charge = {
      id: identifier("ch"),
      object: "charge",
      livemode: false,
      amount: session.amount_total,
      amount_refunded: 0,
      currency: price.currency,
      payment_intent: intent.id,
      customer: session.customer,
    };
    intent.latest_charge = charge;
    charges.set(charge.id, charge);
    intents.set(intent.id, intent);
    if (invoiceId) {
      invoices.set(invoiceId, {
        id: invoiceId,
        object: "invoice",
        status: "paid",
        livemode: false,
        currency: price.currency,
        amount_paid: session.amount_total,
        amount_due: session.amount_total,
        total: session.amount_total,
        subtotal: price.unit_amount,
        amount_shipping: 0,
        starting_balance: 0,
        ending_balance: 0,
        total_taxes: [],
        lines: {
          has_more: false,
          data: [
            {
              subtotal: price.unit_amount,
              quantity: session.quantity,
              currency: price.currency,
              pricing: { price_details: { price: price.id } },
              parent: {
                subscription_item_details: { subscription: session.subscription, proration: false },
              },
            },
          ],
        },
        total_discount_amounts: session.discounts.map((discount) => ({
          discount,
          amount: session.total_details.amount_discount,
        })),
        amount_remaining: 0,
        billing_reason: "subscription_cycle",
        customer: session.customer,
        parent: {
          subscription_details: { subscription: session.subscription, metadata: session.metadata },
        },
        paymentIntentId: intent.id,
      });
    }
    return { paymentIntentId: intent.id, chargeId: charge.id, invoiceId };
  }
  function complete(id) {
    const session = sessions.get(id);
    if (session.payment_status === "paid") return session.payment;
    session.status = "complete";
    session.payment_status = "paid";
    if (session.mode === "subscription") {
      session.subscription = identifier("sub");
      subscriptions.set(session.subscription, {
        id: session.subscription,
        livemode: false,
        status: "active",
        customer: session.customer,
        metadata: session.metadata,
        cancel_at_period_end: false,
        cancel_at: null,
        items: { data: [{ price: prices[session.priceId], quantity: 1 }], has_more: false },
      });
      session.invoice = identifier("in");
    }
    session.payment = makePayment(session, session.invoice);
    session.payment_intent = session.mode === "payment" ? session.payment.paymentIntentId : null;
    if (session.invoice) invoices.get(session.invoice).billing_reason = "subscription_create";
    snapshot();
    return session.payment;
  }
  async function paidEvents(session) {
    if (session.subscription) {
      await deliver("invoice.paid", session.invoice);
      await deliver("customer.subscription.created", session.subscription);
    }
    return deliver("checkout.session.completed", session.id);
  }
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost:3400");
      if (url.pathname.startsWith("/v1/")) apiCalls++;
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const data = req.headers["content-type"]?.includes("application/json")
        ? JSON.parse(raw || "{}")
        : Object.fromEntries(new URLSearchParams(raw));
      const json = (value, status = 200) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(value));
      };
      const list = (data) => ({ object: "list", data, has_more: false });
      const key =
        req.headers["idempotency-key"] && `${url.pathname}:${req.headers["idempotency-key"]}`;
      if (req.method === "POST" && key && idempotency.has(key)) return json(idempotency.get(key));
      const answer = (value) => {
        if (key) idempotency.set(key, value);
        json(value);
      };
      const id = url.pathname.split("/").at(-1);
      if (url.pathname === "/v1/prices/" + id)
        return json(prices[id] ?? { error: { message: "Unknown price" } }, prices[id] ? 200 : 404);
      if (url.pathname === "/v1/customers" && req.method === "POST") {
        const item = { id: identifier("cus"), livemode: false };
        customers.set(item.id, item);
        return answer(item);
      }
      if (url.pathname === "/v1/checkout/sessions" && req.method === "POST") {
        if (failCheckout) return json({ error: { message: "Fixture checkout unavailable" } }, 503);
        const item = {
          id: identifier("cs"),
          livemode: false,
          status: "open",
          payment_status: "unpaid",
          mode: data.mode,
          customer: data.customer,
          metadata: {
            userId: data["metadata[userId]"],
            orderId: data["metadata[orderId]"],
            application: data["metadata[application]"],
            origin: data["metadata[origin]"],
          },
          priceId: data["line_items[0][price]"],
          success_url: data.success_url,
          cancel_url: data.cancel_url,
          quantity: Number(data["line_items[0][quantity]"]),
          subscription: null,
          payment_intent: null,
          currency: prices[data["line_items[0][price]"]].currency,
          expires_at: Number(data.expires_at) || Math.floor(Date.now() / 1000) + 86400,
        };
        item.url = `http://localhost:3400/checkout/${item.id}`;
        item.amount_subtotal = prices[item.priceId].unit_amount;
        item.amount_total = item.amount_subtotal;
        item.allow_promotion_codes = data.allow_promotion_codes === "true";
        item.discounts = [];
        item.total_details = { amount_shipping: 0, amount_discount: 0, amount_tax: 0 };
        sessions.set(item.id, item);
        snapshot();
        return answer(item);
      }
      if (url.pathname === "/v1/checkout/sessions" && req.method === "GET") {
        return json(
          list(
            [...sessions.values()].filter(
              (row) => row.customer === url.searchParams.get("customer"),
            ),
          ),
        );
      }
      if (url.pathname === "/__test/checkout-failure") {
        failCheckout = data.enabled;
        return json({ ok: true });
      }
      if (/^\/v1\/checkout\/sessions\/[^/]+\/line_items$/.test(url.pathname)) {
        const session = sessions.get(url.pathname.split("/").at(-2));
        return json(list([{ price: prices[session.priceId], quantity: session.quantity }]));
      }
      if (url.pathname.startsWith("/v1/checkout/sessions/")) return json(sessions.get(id));
      if (url.pathname.startsWith("/v1/subscriptions/")) return json(subscriptions.get(id));
      if (url.pathname.startsWith("/v1/invoices/")) return json(invoices.get(id));
      if (url.pathname === "/v1/invoice_payments") {
        const invoice = invoices.get(url.searchParams.get("invoice"));
        return json(
          list(
            invoice?.status === "paid"
              ? [
                  {
                    id: `ip_${invoice.id}`,
                    livemode: false,
                    status: "paid",
                    payment: { type: "payment_intent", payment_intent: invoice.paymentIntentId },
                  },
                ]
              : [],
          ),
        );
      }
      if (url.pathname.startsWith("/v1/payment_intents/")) return json(intents.get(id));
      if (url.pathname.startsWith("/v1/charges/")) return json(charges.get(id));
      if (url.pathname === "/v1/billing_portal/sessions")
        return json({ url: "http://localhost:3400/portal", livemode: false });
      if (url.pathname === "/__test/state")
        return json({
          apiCalls,
          customers: [...customers.values()],
          sessions: [...sessions.values()],
          subscriptions: [...subscriptions.values()],
          invoices: [...invoices.values()],
          deliveries,
        });
      if (url.pathname === "/__test/event")
        return json(await deliver(data.type, data.objectId, data));
      if (url.pathname.startsWith("/__test/complete/")) {
        const payment = complete(id);
        const session = sessions.get(id);
        const receipts = data.deliver === false ? [] : await paidEvents(session);
        return json({ ...payment, sessionId: id, subscriptionId: session.subscription, receipts });
      }
      if (url.pathname.startsWith("/__test/patch-session/")) {
        Object.assign(sessions.get(id), data);
        return json({ ok: true });
      }
      if (url.pathname.startsWith("/__test/subscription/")) {
        const sub = subscriptions.get(id);
        Object.assign(sub, data);
        return json({ subscription: sub });
      }
      if (url.pathname.startsWith("/__test/renew/")) {
        const session = [...sessions.values()].find((item) => item.subscription === id);
        const invoiceId = identifier("in");
        const payment = makePayment(session, invoiceId);
        if (data.fail) {
          const invoice = invoices.get(invoiceId);
          invoice.status = "open";
          invoice.amount_paid = 0;
          invoice.amount_remaining = invoice.amount_due;
          subscriptions.get(id).status = "past_due";
        }
        const receipt =
          data.deliver === false
            ? null
            : await deliver(data.fail ? "invoice.payment_failed" : "invoice.paid", invoiceId);
        return json({ ...payment, receipt });
      }
      if (url.pathname.startsWith("/__test/refund/")) {
        const charge = charges.get(id);
        charge.amount_refunded = data.amount;
        return json(await deliver("charge.refunded", id, data));
      }
      if (url.pathname.startsWith("/checkout/")) {
        const session = sessions.get(id);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(
          `<html><head><title>Controlled Stripe Checkout</title></head><body><h1>${session.mode === "payment" ? "Credit pack" : "Subscription"}</h1><p>${new Intl.NumberFormat("en-US", { style: "currency", currency: session.currency }).format(session.amount_total / 100)}</p><form method="post" action="/__test/pay/${id}"><button>Pay ${new Intl.NumberFormat("en-US", { style: "currency", currency: session.currency }).format(session.amount_total / 100)}</button></form><a href="${session.cancel_url}">Cancel checkout</a></body></html>`,
        );
      }
      if (url.pathname.startsWith("/__test/pay/")) {
        complete(id);
        const session = sessions.get(id);
        setTimeout(() => {
          void paidEvents(session);
        }, 4000);
        res.writeHead(303, { Location: session.success_url });
        return res.end();
      }
      if (url.pathname === "/portal") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end("<h1>Controlled billing portal</h1>");
      }
      json(
        { error: { message: `Unhandled test provider route ${req.method} ${url.pathname}` } },
        404,
      );
    } catch (error) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: error.message } }));
    }
  });
  await new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(3400, "127.0.0.1", done);
  });
  return server;
}
