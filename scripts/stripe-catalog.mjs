import { createRequire } from "node:module";
import { resolve } from "node:path";
import { commerce } from "../apps/saas/src/config/commerce.ts";
import { rootEnv, saas } from "./local-paths.mjs";

const products = commerce.products.filter((p) => p.active);
const verify = process.argv.includes("--verify");
if (process.argv.slice(2).some((flag) => flag !== "--verify"))
  throw new Error("Use --verify or no flags");
if (!verify)
  console.log(
    JSON.stringify(
      products.map(({ code, amountCents, currency, mode, interval, priceEnv }) => ({
        code,
        amountCents,
        currency,
        mode,
        interval,
        priceEnv,
      })),
      null,
      2,
    ),
  );
else {
  const env = { ...rootEnv(), ...process.env };
  if (!/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY ?? ""))
    throw new Error("Read-only verification requires a Stripe test key");
  const selected = products.filter((p) => env[p.priceEnv]);
  if (!selected.length) throw new Error("Configure at least one active catalog price");
  if (new Set(selected.map((p) => env[p.priceEnv])).size !== selected.length)
    throw new Error("Duplicate catalog price ids");
  const Stripe = createRequire(resolve(saas, "package.json"))("stripe");
  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  for (const product of selected) {
    let price;
    try {
      price = await stripe.prices.retrieve(env[product.priceEnv]);
    } catch {
      throw new Error(`Cannot verify ${product.code}; provider details omitted`);
    }
    if (
      !price.active ||
      price.livemode ||
      price.currency !== product.currency ||
      price.unit_amount !== product.amountCents ||
      (product.mode === "subscription"
        ? price.recurring?.interval !== product.interval || price.recurring?.interval_count !== 1
        : price.recurring !== null)
    )
      throw new Error(`Configured price does not match ${product.code}`);
    console.log(`${product.code}: matching test price verified (read-only)`);
  }
}
