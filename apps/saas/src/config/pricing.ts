import { capabilities } from "@sextant/site-config";
import { commerce } from "./commerce";
import { PLAN_ENTITLEMENTS, SIGNUP_CREDITS } from "./entitlements";
export type PlanInterval = "month" | "year" | "once";
export interface Plan {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  cnyPriceCents?: number;
  currency: string;
  interval: PlanInterval;
  stripePriceId?: string;
  highlighted?: boolean;
  features: string[];
  limits: { credits: number; apiKeys: number; fileStorageMb: number };
  cta: { label: string; to: string };
}
/** Legacy creditPack remains an alias; arbitrary catalog codes are supported. */
export type PlanPrices = Record<string, string | null>;
export function buildPlans(prices: PlanPrices): Plan[] {
  const storage = (bytes: number) =>
    `${(bytes / 1024 / 1024).toLocaleString("en-US")} MiB file storage`;
  return [
    {
      id: "free",
      name: commerce.plans.free.name,
      description: "Get started",
      priceCents: 0,
      currency: commerce.products[0]?.currency ?? "usd",
      interval: "month",
      features: [
        ...(capabilities.credits ? [`${SIGNUP_CREDITS} credits on sign-up`] : []),
        ...(capabilities.apiKeys ? [`${PLAN_ENTITLEMENTS.free.apiKeys} API keys`] : []),
        ...(capabilities.files ? [storage(PLAN_ENTITLEMENTS.free.storageBytes)] : []),
      ],
      limits: {
        credits: SIGNUP_CREDITS,
        apiKeys: PLAN_ENTITLEMENTS.free.apiKeys,
        fileStorageMb: PLAN_ENTITLEMENTS.free.storageBytes / 1024 / 1024,
      },
      cta: { label: "Sign up free", to: "/signup" },
    },
    ...commerce.products
      .filter((item) => capabilities.billing && item.active)
      .map((item): Plan => {
        const limits = item.planId ? PLAN_ENTITLEMENTS[item.planId] : undefined;
        return {
          id: item.code,
          name: item.name,
          description: item.description,
          priceCents: item.amountCents,
          cnyPriceCents: item.currency === "cny" ? item.amountCents : item.cnyAmountCents,
          currency: item.currency,
          interval: item.interval ?? "once",
          highlighted: item.highlighted,
          stripePriceId:
            prices[item.code] ??
            (item.code === "credit-pack" ? prices.creditPack : undefined) ??
            undefined,
          features: limits
            ? [
                ...(capabilities.credits
                  ? [`${item.credits.toLocaleString("en-US")} credits per ${item.interval}`]
                  : []),
                ...(capabilities.apiKeys ? [`${limits.apiKeys} API keys`] : []),
                ...(capabilities.files ? [storage(limits.storageBytes)] : []),
              ]
            : [
                `+${item.credits.toLocaleString("en-US")} credits on your current plan`,
                "Stacks with any plan",
              ],
          limits: {
            credits: item.credits,
            apiKeys: limits?.apiKeys ?? 0,
            fileStorageMb: (limits?.storageBytes ?? 0) / 1024 / 1024,
          },
          cta: {
            label:
              item.mode === "subscription"
                ? item.interval === "year"
                  ? "Subscribe yearly"
                  : "Subscribe"
                : "Buy credits",
            to: "/signup",
          },
        };
      }),
  ];
}
export function formatCurrencyAmount(amountCents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: amountCents % 100 ? 2 : 0,
  }).format(amountCents / 100);
}
export function formatPlanPrice(plan: Plan): string {
  return formatCurrencyAmount(plan.priceCents, plan.currency);
}
export function intervalLabel(interval: PlanInterval): string {
  return interval === "month" ? "/mo" : interval === "year" ? "/yr" : " one-time";
}
