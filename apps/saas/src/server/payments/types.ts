export interface CheckoutParams {
  orderId: string;
  userId: string;
  priceId: string;
  mode: "subscription" | "payment";
  interval?: "month" | "year" | null;
  customerId: string;
  customerEmail?: string;
  amountCents: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
  expiresAt?: number;
  clientIp?: string;
}
export interface SubscriptionSnapshot {
  id: string;
  orderId?: string;
  userId?: string;
  customerId: string;
  status: string;
  priceId: string;
  quantity: number;
  cancelScheduled: boolean;
  interval: string | null;
  intervalCount: number;
}
export interface Settlement {
  id: string;
  paymentIntentId: string;
  invoiceId?: string;
  /** Only set after the provider verifies the promotion and full price. */
  discountCents?: number;
  customerId?: string;
  amountCents: number;
  currency: string;
  refundedCents: number;
}
interface EventBase {
  id: string;
  type: string;
  created: number;
}
export type NormalizedPaymentEvent = EventBase &
  (
    | { action: "ignore" }
    | {
        action: "checkout";
        orderId?: string;
        userId?: string;
        customerId: string;
        sessionId: string;
        priceId: string;
        quantity: number;
        mode: string;
        discountCents?: number;
        amountCents: number;
        currency: string;
        status: "pending" | "failed" | "expired" | "paid";
        subscriptionId: string | null;
        settlement?: Settlement;
      }
    | {
        action: "invoice";
        orderId?: string;
        userId?: string;
        customerId: string;
        subscription: SubscriptionSnapshot;
        priceId: string;
        quantity: number;
        reason: string | null;
        paid: boolean;
        settlement: Settlement;
      }
    | { action: "subscription"; subscription: SubscriptionSnapshot }
    | {
        action: "refund";
        paymentIntentId: string;
        customerId: string;
        amountCents: number;
        currency: string;
        refundedCents: number;
        /** When true, refundedCents represents the delta for this single refund event rather than a cumulative total. */
        incrementalRefund?: boolean;
      }
  );
export interface PaymentProvider {
  readonly name: string;
  createCustomer(params: {
    userId: string;
    email: string;
    name: string;
  }): Promise<{ customerId: string }>;
  createCheckout(
    params: CheckoutParams,
  ): Promise<{ url: string; sessionId: string; checkoutMode?: "redirect" | "qrcode" }>;
  inspectCheckout(params: {
    orderId: string;
    userId: string;
    customerId: string;
    sessionId: string | null;
  }): Promise<{ status: "open" | "complete" | "expired"; url: string | null } | null>;
  createPortal(params: { customerId: string; returnUrl: string }): Promise<{ url: string }>;
  handleWebhook(request: Request): Promise<NormalizedPaymentEvent>;
}
export class WebhookVerificationError extends Error {
  constructor() {
    super("invalid webhook signature");
    this.name = "WebhookVerificationError";
  }
}
