export function presetCommerce(name) {
  if (!["free-tool", "subscription-saas"].includes(name)) return null;
  const free = {
    name: "Free",
    apiKeys: 2,
    storageBytes: name === "free-tool" ? 0 : 104857600,
    storageFiles: name === "free-tool" ? 0 : 100,
  };
  if (name === "free-tool") return { signupCredits: 0, plans: { free }, products: [] };
  return {
    signupCredits: 0,
    plans: {
      free,
      pro: { name: "Pro", apiKeys: 10, storageBytes: 10737418240, storageFiles: 1000 },
    },
    products: ["month", "year"].map((interval) => ({
      code: interval === "month" ? "pro" : "pro-yearly",
      name: `Pro ${interval === "month" ? "monthly" : "yearly"}`,
      description: `${interval === "month" ? "Monthly" : "Annual"} access to Pro`,
      amountCents: interval === "month" ? 1900 : 19000,
      currency: "usd",
      mode: "subscription",
      credits: 0,
      planId: "pro",
      interval,
      priceEnv: interval === "month" ? "STRIPE_PRICE_ID" : "STRIPE_PRO_YEARLY_PRICE_ID",
      active: true,
      highlighted: interval === "year",
    })),
  };
}
