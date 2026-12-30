import { z } from "zod";
const id = z.string().regex(/^[a-z][a-z0-9-]{0,49}$/);
const units = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const commerceProductSchema = z.strictObject({
  code: id.refine((value) => value !== "free"),
  name: z.string().min(1).max(80),
  description: z.string().max(300),
  amountCents: units.positive(),
  /** Optional explicit CNY price in fen for concurrent Alipay / WeChat Pay one-time packs. */
  cnyAmountCents: units.positive().optional(),
  // These currencies use two decimal minor units, matching the template's cents contract.
  currency: z.enum(["usd", "eur", "gbp", "cad", "aud", "nzd", "chf", "sgd", "hkd", "cny"]),
  mode: z.enum(["subscription", "payment"]),
  credits: units,
  planId: id.nullable(),
  interval: z.enum(["month", "year"]).nullable(),
  priceEnv: z.string().regex(/^STRIPE_(?:[A-Z][A-Z0-9_]*_)?PRICE_ID$/),
  active: z.boolean(),
  highlighted: z.boolean().default(false),
});
export const commerceSchema = z
  .strictObject({
    signupCredits: units,
    plans: z.record(
      id,
      z.strictObject({
        name: z.string().min(1).max(80),
        apiKeys: units,
        storageBytes: units,
        storageFiles: units,
      }),
    ),
    products: z.array(commerceProductSchema).max(50),
  })
  .superRefine((catalog, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!Object.hasOwn(catalog.plans, "free")) issue("A free fallback plan is required");
    const codes = new Set<string>(),
      envs = new Set<string>();
    for (const item of catalog.products) {
      if (codes.has(item.code) || envs.has(item.priceEnv))
        issue("Duplicate product code or price variable");
      codes.add(item.code);
      envs.add(item.priceEnv);
      if (item.mode === "subscription") {
        if (
          !item.interval ||
          !item.planId ||
          item.planId === "free" ||
          !Object.hasOwn(catalog.plans, item.planId)
        )
          issue("Subscriptions require a configured paid plan and billing interval");
      } else if (item.planId !== null || item.interval !== null || item.credits === 0)
        issue("Credit packs require a positive grant and no plan or interval");
    }
  });
export type CommerceConfig = z.infer<typeof commerceSchema>;
export type CommerceProduct = z.infer<typeof commerceProductSchema>;
export function defineCommerce(input: CommerceConfig): CommerceConfig {
  return commerceSchema.parse(input);
}
