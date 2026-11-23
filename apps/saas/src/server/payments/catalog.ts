import { PRODUCTS } from "../../config/products";
import { getStore } from "../data";
import { getEnv } from "../env";

/** Price ids are environment configuration; other catalogue fields are server policy. */
export async function getCatalog() {
  const store = getStore();
  for (const item of Object.values(PRODUCTS)) {
    await store.products.upsertPrice({ ...item, stripePriceId: getEnv()[item.priceEnv] || null });
  }
  return store.products.list();
}
