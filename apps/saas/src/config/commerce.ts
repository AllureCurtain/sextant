import { defineCommerce } from "./commerce-schema.ts";

/** Public business policy. Provider credentials stay in Worker secrets. Keep retired plans for existing subscribers. */
export const commerce = defineCommerce({
  signupCredits: 10,
  plans: {
    free: { name: "Free", apiKeys: 2, storageBytes: 100 * 1024 * 1024, storageFiles: 100 },
    pro: { name: "Pro", apiKeys: 10, storageBytes: 10 * 1024 * 1024 * 1024, storageFiles: 1000 },
  },
  products: [
    {
      code: "pro",
      name: "Pro",
      description: "Monthly subscription",
      amountCents: 1900,
      currency: "usd",
      mode: "subscription",
      credits: 1000,
      planId: "pro",
      interval: "month",
      priceEnv: "STRIPE_PRICE_ID",
      active: true,
      highlighted: true,
    },
    {
      code: "pro-yearly",
      name: "Pro yearly",
      description: "Billed once a year",
      amountCents: 19000,
      currency: "usd",
      mode: "subscription",
      credits: 12000,
      planId: "pro",
      interval: "year",
      priceEnv: "STRIPE_PRO_YEARLY_PRICE_ID",
      active: true,
      highlighted: false,
    },
    {
      code: "credit-pack",
      name: "Credit pack",
      description: "Top up without a subscription",
      amountCents: 900,
      currency: "usd",
      mode: "payment",
      credits: 100,
      planId: null,
      interval: null,
      priceEnv: "STRIPE_CREDIT_PACK_PRICE_ID",
      active: true,
      highlighted: false,
    },
  ],
});
