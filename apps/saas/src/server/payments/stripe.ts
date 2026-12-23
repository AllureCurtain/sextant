import Stripe from "stripe";
import { assertStripeMode, stripeMode } from "./config";
import { getEnv } from "../env";
import type { PaymentProvider, Settlement, SubscriptionSnapshot } from "./types";
import { WebhookVerificationError } from "./types";

/** SDK-bundled API version is used for all canonical resource retrievals. */
export function getStripe(): Stripe {
  const env = getEnv();
  stripeMode(env);
  const options: Stripe.StripeConfig = { typescript: true, maxNetworkRetries: 2 };
  if (env.STRIPE_API_BASE_URL) {
    // stripeMode validates the same endpoint before availability is advertised.
    const url = new URL(env.STRIPE_API_BASE_URL);
    Object.assign(options, { host: url.hostname, port: Number(url.port || 80), protocol: "http" });
  }
  return new Stripe(env.STRIPE_SECRET_KEY, options);
}
const ref = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : (value?.id ?? "");
const configuredObject = (item: { livemode: boolean }) => assertStripeMode(item, getEnv());
const foreignOrigin = (metadata: Stripe.Metadata | null | undefined) =>
  Boolean(
    (metadata?.application && metadata.application !== "sextant") ||
    (metadata?.origin && metadata.origin !== getEnv().PUBLIC_SITE_URL),
  );

async function subscriptionSnapshot(id: string): Promise<SubscriptionSnapshot | null> {
  const subscription = await getStripe().subscriptions.retrieve(id);
  configuredObject(subscription);
  if (foreignOrigin(subscription.metadata)) return null;
  const item = subscription.items.data[0];
  if (item) configuredObject(item.price);
  if (subscription.items.data.length !== 1 || subscription.items.has_more)
    throw new Error("Unsupported subscription items");
  return {
    id: subscription.id,
    orderId: subscription.metadata.orderId,
    userId: subscription.metadata.userId,
    customerId: ref(subscription.customer),
    status: subscription.status,
    priceId: item?.price.id ?? "",
    quantity: item?.quantity ?? 0,
    interval: item?.price.recurring?.interval ?? null,
    intervalCount: item?.price.recurring?.interval_count ?? 0,
    // Flexible-billing portal cancellation can set cancel_at alone.
    cancelScheduled: Boolean(subscription.cancel_at_period_end || subscription.cancel_at),
  };
}

function checkoutDiscount(session: Stripe.Checkout.Session, price: Stripe.Price | null) {
  const details = session.total_details;
  const discount = details?.amount_discount ?? 0;
  if (
    !price ||
    price.currency !== session.currency ||
    price.unit_amount !== session.amount_subtotal ||
    !details ||
    details.amount_tax !== 0 ||
    (details.amount_shipping ?? 0) !== 0 ||
    session.amount_subtotal === null ||
    session.amount_subtotal - discount !== session.amount_total ||
    (discount !== 0 &&
      (!session.allow_promotion_codes || !session.discounts?.some((d) => ref(d.promotion_code))))
  )
    throw new Error("Unsupported Stripe checkout totals");
  return discount;
}

function invoiceDiscount(invoice: Stripe.Invoice, subscription: SubscriptionSnapshot) {
  const line = invoice.lines.data[0];
  const item = line?.parent?.subscription_item_details;
  if (
    invoice.lines.has_more ||
    invoice.lines.data.length !== 1 ||
    !item ||
    item.proration ||
    item.subscription !== subscription.id ||
    line.quantity !== 1 ||
    line.currency !== invoice.currency ||
    ref(line.pricing?.price_details?.price) !== subscription.priceId ||
    line.subtotal !== invoice.subtotal ||
    invoice.amount_shipping !== 0 ||
    invoice.total_taxes?.some((tax) => tax.amount !== 0) ||
    invoice.starting_balance !== 0 ||
    invoice.ending_balance !== 0 ||
    invoice.total !== invoice.amount_paid ||
    invoice.amount_due !== invoice.amount_paid
  )
    throw new Error("Unsupported Stripe invoice totals");
  let discount = 0;
  for (const entry of invoice.total_discount_amounts ?? []) {
    if (
      typeof entry.discount === "string" ||
      !ref(entry.discount.promotion_code) ||
      !Number.isSafeInteger(entry.amount) ||
      entry.amount < 0
    )
      throw new Error("Unsupported Stripe invoice discount");
    discount += entry.amount;
  }
  if (invoice.subtotal - discount !== invoice.total)
    throw new Error("Unexplained invoice adjustment");
  return discount;
}

async function settlement(
  id: string,
  paymentIntentId: string,
  amountCents: number,
  currency: string,
  discountCents: number,
  invoiceId?: string,
): Promise<Settlement> {
  if (!paymentIntentId)
    throw new Error("Settled invoice payment intent missing; retry after provider finalization");
  const intent = await getStripe().paymentIntents.retrieve(paymentIntentId, {
    expand: ["latest_charge"],
  });
  configuredObject(intent);
  if (
    intent.status !== "succeeded" ||
    intent.amount_received !== amountCents ||
    intent.currency !== currency
  )
    throw new Error("Payment is not settled for the expected amount");
  const charge = typeof intent.latest_charge === "object" ? intent.latest_charge : null;
  if (charge) configuredObject(charge);
  return {
    id,
    invoiceId,
    customerId: ref(intent.customer),
    discountCents,
    paymentIntentId,
    amountCents,
    currency,
    refundedCents: charge?.amount_refunded ?? 0,
  };
}

export const stripeProvider: PaymentProvider = {
  name: "stripe",
  async createCustomer({ userId, email, name }) {
    const customer = await getStripe().customers.create(
      {
        email,
        name,
        metadata: { userId, application: "sextant", origin: getEnv().PUBLIC_SITE_URL },
      },
      { idempotencyKey: `customer:${getEnv().PUBLIC_SITE_URL}:${userId}` },
    );
    configuredObject(customer);
    return { customerId: customer.id };
  },
  async createCheckout(params) {
    const env = getEnv();
    const stripe = getStripe();
    const price = await stripe.prices.retrieve(params.priceId);
    configuredObject(price);
    if (
      !price.active ||
      price.currency !== params.currency ||
      price.unit_amount !== params.amountCents ||
      (params.mode === "subscription"
        ? price.recurring?.interval !== (params.interval ?? "month") ||
          price.recurring.interval_count !== 1
        : price.recurring !== null)
    )
      throw new Error("Stripe price does not match the server product");
    const metadata = {
      orderId: params.orderId,
      userId: params.userId,
      application: "sextant",
      origin: env.PUBLIC_SITE_URL,
    };
    const allowPromotionCodes = env.STRIPE_ALLOW_PROMOTION_CODES === "true";
    const createOneTimeInvoice =
      params.mode === "payment" && env.STRIPE_INVOICE_CREATION === "true";
    const session = await stripe.checkout.sessions.create(
      {
        mode: params.mode,
        locale: "en",
        customer: params.customerId,
        client_reference_id: params.orderId,
        line_items: [{ price: params.priceId, quantity: 1 }],
        success_url: params.successUrl,
        cancel_url: params.cancelUrl,
        ...(params.expiresAt ? { expires_at: params.expiresAt } : {}),
        ...(allowPromotionCodes ? { allow_promotion_codes: true } : {}),
        ...(createOneTimeInvoice ? { invoice_creation: { enabled: true } } : {}),
        allowed_payment_method_types: ["card"],
        metadata,
        ...(params.mode === "subscription"
          ? { subscription_data: { metadata } }
          : { payment_intent_data: { metadata } }),
      },
      { idempotencyKey: `checkout:${params.orderId}` },
    );
    configuredObject(session);
    if (!session.url) throw new Error("Checkout URL missing");
    return { url: session.url, sessionId: session.id };
  },
  async inspectCheckout(params) {
    const stripe = getStripe();
    let session: Stripe.Checkout.Session | undefined;
    if (params.sessionId) session = await stripe.checkout.sessions.retrieve(params.sessionId);
    else {
      // Recover a lost create acknowledgement after the idempotency window.
      // Exhaust the bounded customer history before declaring a session absent.
      let after: string | undefined;
      for (let page = 0; page < 10; page++) {
        const rows = await stripe.checkout.sessions.list({
          customer: params.customerId,
          limit: 100,
          ...(after ? { starting_after: after } : {}),
        });
        session = rows.data.find((row) => row.metadata?.orderId === params.orderId);
        if (session || !rows.has_more) break;
        after = rows.data.at(-1)?.id;
        if (!after || page === 9) throw new Error("Checkout history requires reconciliation");
      }
    }
    if (!session) return null;
    configuredObject(session);
    if (
      foreignOrigin(session.metadata) ||
      session.metadata?.orderId !== params.orderId ||
      session.metadata?.userId !== params.userId ||
      ref(session.customer) !== params.customerId ||
      !session.status
    )
      throw new Error("Checkout ownership mismatch");
    if (session.status === "open" || session.status === "complete" || session.status === "expired")
      return { status: session.status as "open" | "complete" | "expired", url: session.url };
    throw new Error("Unsupported checkout status");
  },
  async createPortal({ customerId, returnUrl }) {
    const portal = await getStripe().billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
    configuredObject(portal);
    return { url: portal.url };
  },
  async handleWebhook(request) {
    const stripe = getStripe();
    const signature = request.headers.get("stripe-signature");
    if (!signature) throw new WebhookVerificationError();
    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(
        await request.text(),
        signature,
        getEnv().STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      throw new WebhookVerificationError();
    }
    try {
      configuredObject(event);
      if ("livemode" in event.data.object) configuredObject(event.data.object);
    } catch {
      throw new WebhookVerificationError();
    }
    const base = { id: event.id, type: event.type, created: event.created };
    const objectId = "id" in event.data.object ? String(event.data.object.id) : "";
    if (event.type.startsWith("checkout.session.")) {
      const session = await stripe.checkout.sessions.retrieve(objectId);
      configuredObject(session);
      if (foreignOrigin(session.metadata) || !session.metadata?.orderId)
        return { ...base, action: "ignore" };
      const items = await stripe.checkout.sessions.listLineItems(session.id, { limit: 2 });
      if (items.data.length !== 1 || items.has_more) throw new Error("Unexpected checkout items");
      if (items.data[0].price) configuredObject(items.data[0].price);
      const discountCents = checkoutDiscount(session, items.data[0].price);
      const paid = session.status === "complete" && session.payment_status === "paid";
      const paymentIntentId = ref(session.payment_intent);
      return {
        ...base,
        action: "checkout",
        orderId: session.metadata.orderId,
        userId: session.metadata.userId,
        customerId: ref(session.customer),
        sessionId: session.id,
        priceId: items.data[0].price?.id ?? "",
        quantity: items.data[0].quantity ?? 0,
        mode: session.mode,
        discountCents,
        amountCents: session.amount_total ?? 0,
        currency: session.currency ?? "",
        status: paid
          ? "paid"
          : session.status === "expired"
            ? "expired"
            : event.type === "checkout.session.async_payment_failed"
              ? "failed"
              : "pending",
        subscriptionId: ref(session.subscription) || null,
        ...(paid && session.mode === "payment"
          ? {
              settlement: await settlement(
                `pi:${paymentIntentId}`,
                paymentIntentId,
                session.amount_total ?? 0,
                session.currency ?? "",
                discountCents,
              ),
            }
          : {}),
      };
    }
    if (event.type.startsWith("customer.subscription.")) {
      const subscription = await subscriptionSnapshot(objectId);
      if (!subscription) return { ...base, action: "ignore" };
      return { ...base, action: "subscription", subscription };
    }
    if (
      ["invoice.paid", "invoice.payment_succeeded", "invoice.payment_failed"].includes(event.type)
    ) {
      const invoice = await stripe.invoices.retrieve(objectId, {
        expand: ["total_discount_amounts.discount"],
      });
      configuredObject(invoice);
      const subscriptionId = ref(invoice.parent?.subscription_details?.subscription);
      if (!subscriptionId) return { ...base, action: "ignore" };
      const subscription = await subscriptionSnapshot(subscriptionId);
      if (!subscription?.orderId) return { ...base, action: "ignore" };
      const paid =
        invoice.status === "paid" && invoice.amount_remaining === 0 && invoice.amount_paid > 0;
      const payments = paid
        ? await stripe.invoicePayments.list({ invoice: invoice.id, limit: 2 })
        : null;
      for (const payment of payments?.data ?? []) configuredObject(payment);
      if (
        payments &&
        (payments.has_more || payments.data.filter((p) => p.status === "paid").length !== 1)
      )
        throw new Error("Expected a single invoice payment");
      const paymentIntentId = ref(
        payments?.data.find((payment) => payment.status === "paid")?.payment.payment_intent,
      );
      const payment = paid
        ? await settlement(
            `invoice:${invoice.id}`,
            paymentIntentId,
            invoice.amount_paid,
            invoice.currency,
            ["subscription_create", "subscription_cycle"].includes(invoice.billing_reason ?? "")
              ? invoiceDiscount(invoice, subscription)
              : 0,
            invoice.id,
          )
        : {
            id: `invoice:${invoice.id}`,
            paymentIntentId: "",
            invoiceId: invoice.id,
            amountCents: invoice.amount_due,
            currency: invoice.currency,
            refundedCents: 0,
          };
      return {
        ...base,
        action: "invoice",
        orderId: subscription.orderId,
        userId: subscription.userId,
        customerId: ref(invoice.customer),
        subscription,
        priceId: subscription.priceId,
        quantity: subscription.quantity,
        reason: invoice.billing_reason,
        paid,
        settlement: payment,
      };
    }
    if (event.type === "charge.refunded") {
      const charge = await stripe.charges.retrieve(objectId);
      configuredObject(charge);
      if (foreignOrigin(charge.metadata)) return { ...base, action: "ignore" };
      return {
        ...base,
        action: "refund",
        paymentIntentId: ref(charge.payment_intent),
        customerId: ref(charge.customer),
        amountCents: charge.amount,
        currency: charge.currency,
        refundedCents: charge.amount_refunded,
      };
    }
    return { ...base, action: "ignore" };
  },
};
